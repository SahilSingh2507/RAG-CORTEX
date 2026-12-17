import io
from pathlib import Path

import pymupdf
import pytest
from docx import Document as DocxDocument
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.services.chunker import chunk_document, estimate_tokens
from app.services.cleaner import clean_scientific_text
from app.services.embeddings import DeterministicHashLocalProvider, embedding_manager
from app.services.parser import parse_document
from app.services.validation import validate_upload


def _build_pdf_with_pymupdf(pages_text: list[str]) -> bytes:
    doc = pymupdf.open()
    doc.set_metadata({"title": "Li-ion Thermal Runaway Study", "author": "Cortex Lab"})
    for text in pages_text:
        page = doc.new_page()
        page.insert_text((72, 72), text, fontsize=11)
    return doc.tobytes()


def _build_image_only_pdf() -> bytes:
    doc = pymupdf.open()
    doc.new_page()  # Blank/no text stream simulates scanned page without OCR text layer
    return doc.tobytes()


def _build_docx(paragraphs: list[str]) -> bytes:
    doc = DocxDocument()
    doc.core_properties.title = "Separator Failure Analysis"
    doc.core_properties.author = "Battery QA"
    for p in paragraphs:
        doc.add_paragraph(p)
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(settings, "data_dir", tmp_path / "data")
    monkeypatch.setattr(settings, "upload_dir", tmp_path / "data" / "uploads")
    monkeypatch.setattr(settings, "vector_db_dir", tmp_path / "data" / "vectordb")
    monkeypatch.setattr(settings, "openai_api_key", None)
    embedding_manager.set_custom_local_provider(DeterministicHashLocalProvider(384))
    return tmp_path


def test_validation_and_scientific_cleaning():
    validated = validate_upload("/tmp/thermal_paper.PDF", b"content")
    assert validated.filename == "thermal_paper.PDF"
    assert validated.file_type == "pdf"
    assert len(validated.sha256) == 64

    with pytest.raises(ValueError, match="Unsupported"):
        validate_upload("archive.zip", b"123")

    raw = "Electro-\nchemical impedance\x00   spectroscopy\r\n\r\n\r\nmonitors SEI growth."
    cleaned = clean_scientific_text(raw)
    assert "Electrochemical impedance spectroscopy" in cleaned
    assert "\x00" not in cleaned


def test_pymupdf_pdf_scanned_detection_and_docx_parsing():
    pdf_bytes = _build_pdf_with_pymupdf(
        [
            "Page 1: Early gas venting precedes lithium-ion thermal runaway.",
            "Page 2: RGB and infrared thermal image fusion improves hotspot localization.",
        ]
    )
    parsed = parse_document(pdf_bytes, "runaway_study.pdf")
    assert parsed.file_type == "pdf"
    assert parsed.page_count == 2
    assert parsed.title == "Li-ion Thermal Runaway Study"
    assert parsed.author == "Cortex Lab"
    assert parsed.is_scanned_suspected is False

    scanned_bytes = _build_image_only_pdf()
    with pytest.raises(ValueError, match="scanned or image-only PDF"):
        parse_document(scanned_bytes, "scanned_scan.pdf")

    docx_bytes = _build_docx(["Internal short circuit triggers exothermic cathode decomposition."])
    parsed_docx = parse_document(docx_bytes, "separator.docx")
    assert parsed_docx.file_type == "docx"
    assert parsed_docx.title == "Separator Failure Analysis"


def test_all_three_chunking_strategies():
    long_text = (
        "Thermal runaway begins with SEI layer decomposition at 80 to 120 Celsius. "
        "Anode reaction with electrolyte generates hydrocarbon gas venting. "
        "Separator meltdown causes internal short circuiting across electrodes. "
        "Cathode oxygen release accelerates exothermic runaway above 200 Celsius. "
        "RGB and infrared thermal fusion cameras capture surface temperature gradients."
    )
    parsed = parse_document(long_text.encode("utf-8"), "mechanisms.txt")

    for strategy in ("fixed", "recursive", "semantic"):
        chunks = chunk_document(parsed, strategy=strategy, chunk_size=160, chunk_overlap=30)
        assert len(chunks) >= 2
        assert all(c.chunk_strategy == strategy for c in chunks)
        assert all(c.token_estimate > 0 for c in chunks)
    assert estimate_tokens("lithium-ion battery") >= 2


def test_end_to_end_pipeline_inspection_search_and_file_view(isolated_env):
    client = TestClient(app)

    pdf_bytes = _build_pdf_with_pymupdf(
        [
            "Early warning indicators of thermal runaway include voltage drop, gas venting, and rapid temperature rise.",
            "RGB and thermal image fusion detects localized cell overheating earlier than single-point thermistors.",
        ]
    )
    upload_resp = client.post(
        "/api/documents/upload",
        files={"file": ("battery_safety.pdf", pdf_bytes, "application/pdf")},
        data={"chunk_strategy": "semantic", "chunk_size": "400", "chunk_overlap": "50"},
    )
    assert upload_resp.status_code == 200
    payload = upload_resp.json()
    doc_id = payload["document"]["doc_id"]
    assert payload["document"]["chunk_strategy"] == "semantic"
    assert len(payload["stages"]) == 7

    # Inspect 7-stage pipeline, pages, and chunks
    inspect_resp = client.get(f"/api/documents/{doc_id}/inspect")
    assert inspect_resp.status_code == 200
    inspect_data = inspect_resp.json()
    assert len(inspect_data["stages"]) == 7
    assert len(inspect_data["pages"]) == 2
    assert len(inspect_data["chunks"]) >= 2

    # View original stored PDF
    file_resp = client.get(f"/api/documents/{doc_id}/file")
    assert file_resp.status_code == 200
    assert file_resp.headers["content-type"].startswith("application/pdf")

    # Search and verify history persistence
    search_resp = client.post(
        "/api/search",
        json={"query": "RGB and thermal image fusion", "top_k": 3},
    )
    assert search_resp.status_code == 200
    assert search_resp.json()["results"][0]["page_number"] == 2

    hist_resp = client.get("/api/search/history")
    assert hist_resp.status_code == 200
    assert len(hist_resp.json()["history"]) == 1

    # Verify Phase 3 Embedding Laboratory & Qdrant Vector Diagnostics
    catalog = client.get("/api/embeddings/models").json()
    assert len(catalog["models"]) >= 4

    probe = client.post(
        "/api/embeddings/probe",
        json={"text": "Thermal runaway electrolyte venting"},
    )
    assert probe.status_code == 200
    assert probe.json()["dimension"] == 384
    assert len(probe.json()["vector_preview"]) == 16

    exp = client.post(
        "/api/embeddings/experiment",
        json={
            "query": "thermal image fusion",
            "passages": [
                "RGB and thermal image fusion improves hotspot detection.",
                "Stock market volatility increased yesterday.",
            ],
        },
    )
    assert exp.status_code == 200
    assert "thermal image fusion" in exp.json()["ranked_passages"][0]["text"]

    diag = client.get("/api/vectors/diagnostics").json()
    assert diag["active_backend"] == "qdrant-local"
    assert diag["vector_count"] >= 2

    # Switch vector backend to sqlite-numpy-cosine and verify search parity
    sw = client.post("/api/config/vector-backend", json={"backend": "sqlite-numpy-cosine"})
    assert sw.status_code == 200
    assert sw.json()["active_backend"] == "sqlite-numpy-cosine"

    search_sqlite = client.post(
        "/api/search",
        json={"query": "RGB and thermal image fusion", "top_k": 3},
    )
    assert search_sqlite.status_code == 200
    assert search_sqlite.json()["results"][0]["page_number"] == 2

    # Switch back to qdrant-local
    client.post("/api/config/vector-backend", json={"backend": "qdrant-local"})

    # Delete and verify cleanup
    del_resp = client.delete(f"/api/documents/{doc_id}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/documents/{doc_id}/inspect").status_code == 404
