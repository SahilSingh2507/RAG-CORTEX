import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np

from app.models.schemas import (
    ChunkInspectionInfo,
    DocumentInspectionResponse,
    DocumentMetadata,
    EvidenceChunk,
    PageInspectionInfo,
    ProcessingStageInfo,
)
from app.services.chunker import TextChunk
from app.services.parser import ParsedPage
from app.services.vector_backends import (
    QdrantLocalBackend,
    SQLiteNumPyBackend,
    VectorPoint,
    VectorStoreInterface,
    sanitize_collection_name,
)

# Cache QdrantClient instances per storage path to prevent local file-lock conflicts
_QDRANT_INSTANCES: dict[str, QdrantLocalBackend] = {}
_ACTIVE_BACKEND_NAME: str = "qdrant-local"


def get_active_vector_backend_name() -> str:
    return _ACTIVE_BACKEND_NAME


def set_active_vector_backend_name(name: str) -> None:
    global _ACTIVE_BACKEND_NAME
    if name not in {"qdrant-local", "sqlite-numpy-cosine"}:
        raise ValueError(f"Unsupported vector backend '{name}'.")
    _ACTIVE_BACKEND_NAME = name


class VectorStore:
    """
    Persistent SQLite metadata repository paired with an extensible
    VectorStoreInterface backend (`qdrant-local` default, `sqlite-numpy-cosine` fallback).
    """

    def __init__(self, db_path: Path) -> None:
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_schema()

    def get_vector_backend(self, backend_name: str | None = None) -> VectorStoreInterface:
        selected = backend_name or _ACTIVE_BACKEND_NAME
        if selected == "qdrant-local":
            qdrant_dir = (self.db_path.parent / "qdrant").resolve()
            key = str(qdrant_dir)
            if key not in _QDRANT_INSTANCES:
                _QDRANT_INSTANCES[key] = QdrantLocalBackend(qdrant_dir)
            return _QDRANT_INSTANCES[key]
        return SQLiteNumPyBackend(self)

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON;")
        return conn

    def _init_schema(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    doc_id TEXT PRIMARY KEY,
                    filename TEXT NOT NULL,
                    file_type TEXT NOT NULL,
                    file_size_bytes INTEGER NOT NULL,
                    sha256 TEXT NOT NULL DEFAULT '',
                    storage_path TEXT NOT NULL DEFAULT '',
                    page_count INTEGER NOT NULL,
                    chunk_count INTEGER NOT NULL,
                    char_count INTEGER NOT NULL,
                    token_estimate INTEGER NOT NULL DEFAULT 0,
                    is_scanned_suspected INTEGER NOT NULL DEFAULT 0,
                    ocr_status TEXT NOT NULL DEFAULT 'not_needed',
                    chunk_strategy TEXT NOT NULL DEFAULT 'recursive',
                    chunk_size INTEGER NOT NULL DEFAULT 800,
                    chunk_overlap INTEGER NOT NULL DEFAULT 150,
                    title TEXT NOT NULL,
                    author TEXT,
                    created_at TEXT NOT NULL,
                    embedding_provider TEXT NOT NULL,
                    embedding_model TEXT NOT NULL,
                    embedding_dim INTEGER NOT NULL DEFAULT 384,
                    status TEXT NOT NULL DEFAULT 'indexed',
                    error_message TEXT
                );

                CREATE TABLE IF NOT EXISTS document_pages (
                    id TEXT PRIMARY KEY,
                    doc_id TEXT NOT NULL,
                    page_number INTEGER NOT NULL,
                    raw_char_count INTEGER NOT NULL,
                    cleaned_char_count INTEGER NOT NULL,
                    is_low_text_page INTEGER NOT NULL DEFAULT 0,
                    cleaned_text TEXT NOT NULL,
                    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS processing_stages (
                    id TEXT PRIMARY KEY,
                    doc_id TEXT NOT NULL,
                    stage_order INTEGER NOT NULL,
                    stage_name TEXT NOT NULL,
                    status TEXT NOT NULL,
                    duration_ms REAL NOT NULL,
                    summary_json TEXT NOT NULL,
                    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS chunks (
                    chunk_id TEXT PRIMARY KEY,
                    doc_id TEXT NOT NULL,
                    chunk_index INTEGER NOT NULL,
                    page_number INTEGER,
                    char_start INTEGER NOT NULL,
                    char_end INTEGER NOT NULL,
                    token_estimate INTEGER NOT NULL DEFAULT 0,
                    chunk_strategy TEXT NOT NULL DEFAULT 'recursive',
                    text TEXT NOT NULL,
                    metadata_json TEXT NOT NULL,
                    embedding BLOB NOT NULL,
                    embedding_dim INTEGER NOT NULL,
                    embedding_model TEXT NOT NULL,
                    FOREIGN KEY (doc_id) REFERENCES documents(doc_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS search_history (
                    search_id TEXT PRIMARY KEY,
                    query_text TEXT NOT NULL,
                    top_k INTEGER NOT NULL,
                    filters_json TEXT NOT NULL,
                    embedding_model TEXT NOT NULL,
                    result_count INTEGER NOT NULL,
                    latency_ms REAL NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_chunks_doc_id ON chunks(doc_id);
                CREATE INDEX IF NOT EXISTS idx_pages_doc_id ON document_pages(doc_id);
                CREATE INDEX IF NOT EXISTS idx_stages_doc_id ON processing_stages(doc_id);
                """
            )

    @staticmethod
    def _row_to_doc_meta(row: sqlite3.Row) -> DocumentMetadata:
        data = dict(row)
        data.pop("storage_path", None)
        data["is_scanned_suspected"] = bool(data.get("is_scanned_suspected", 0))
        return DocumentMetadata(**data)

    def index_document(
        self,
        doc_id: str,
        filename: str,
        file_type: str,
        file_size_bytes: int,
        sha256: str,
        storage_path: str,
        page_count: int,
        is_scanned_suspected: bool,
        ocr_status: str,
        chunk_strategy: str,
        chunk_size: int,
        chunk_overlap: int,
        title: str,
        author: str | None,
        pages: list[ParsedPage],
        chunks: list[TextChunk],
        embeddings: np.ndarray,
        stages: list[ProcessingStageInfo],
        embedding_provider: str,
        embedding_model: str,
    ) -> DocumentMetadata:
        if len(chunks) != len(embeddings):
            raise ValueError("Chunk count and embedding row count must match.")

        created_at = datetime.now(timezone.utc).isoformat()
        total_chars = sum(len(c.text) for c in chunks)
        total_tokens = sum(c.token_estimate for c in chunks)
        dim = int(embeddings.shape[1]) if len(embeddings) > 0 else 0

        vector_points: list[VectorPoint] = []
        rows = []
        for chunk, vec in zip(chunks, embeddings):
            chunk_id = f"{doc_id}:c{chunk.chunk_index}"
            meta = {
                "doc_id": doc_id,
                "filename": filename,
                "title": title,
                "author": author,
                "file_type": file_type.lower(),
                "page_number": chunk.page_number,
                "chunk_index": chunk.chunk_index,
                "chunk_strategy": chunk.chunk_strategy,
                "token_estimate": chunk.token_estimate,
            }
            vector_points.append(
                VectorPoint(
                    chunk_id=chunk_id,
                    vector=np.asarray(vec, dtype=np.float32),
                    payload=meta,
                )
            )
            rows.append(
                (
                    chunk_id,
                    doc_id,
                    chunk.chunk_index,
                    chunk.page_number,
                    chunk.char_start,
                    chunk.char_end,
                    chunk.token_estimate,
                    chunk.chunk_strategy,
                    chunk.text,
                    json.dumps(meta),
                    np.asarray(vec, dtype=np.float32).tobytes(),
                    dim,
                    embedding_model,
                )
            )

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO documents (
                    doc_id, filename, file_type, file_size_bytes, sha256, storage_path,
                    page_count, chunk_count, char_count, token_estimate,
                    is_scanned_suspected, ocr_status, chunk_strategy, chunk_size, chunk_overlap,
                    title, author, created_at, embedding_provider, embedding_model,
                    embedding_dim, status, error_message
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'indexed', NULL)
                """,
                (
                    doc_id,
                    filename,
                    file_type,
                    file_size_bytes,
                    sha256,
                    storage_path,
                    page_count,
                    len(chunks),
                    total_chars,
                    total_tokens,
                    int(is_scanned_suspected),
                    ocr_status,
                    chunk_strategy,
                    chunk_size,
                    chunk_overlap,
                    title,
                    author,
                    created_at,
                    embedding_provider,
                    embedding_model,
                    dim,
                ),
            )

            conn.executemany(
                """
                INSERT INTO document_pages (
                    id, doc_id, page_number, raw_char_count, cleaned_char_count,
                    is_low_text_page, cleaned_text
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        f"{doc_id}:p{p.page_number}",
                        doc_id,
                        p.page_number,
                        p.raw_char_count,
                        p.cleaned_char_count,
                        int(p.is_low_text_page),
                        p.cleaned_text,
                    )
                    for p in pages
                ],
            )

            conn.executemany(
                """
                INSERT INTO processing_stages (
                    id, doc_id, stage_order, stage_name, status, duration_ms, summary_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    (
                        f"{doc_id}:s{st.stage_order}",
                        doc_id,
                        st.stage_order,
                        st.stage_name,
                        st.status,
                        st.duration_ms,
                        json.dumps(st.summary),
                    )
                    for st in stages
                ],
            )

            conn.executemany(
                """
                INSERT INTO chunks (
                    chunk_id, doc_id, chunk_index, page_number, char_start,
                    char_end, token_estimate, chunk_strategy, text, metadata_json,
                    embedding, embedding_dim, embedding_model
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                rows,
            )

        backend = self.get_vector_backend()
        collection = sanitize_collection_name(embedding_model, dim)
        backend.upsert_points(collection, dim, vector_points)

        return DocumentMetadata(
            doc_id=doc_id,
            filename=filename,
            file_type=file_type,
            file_size_bytes=file_size_bytes,
            sha256=sha256,
            page_count=page_count,
            chunk_count=len(chunks),
            char_count=total_chars,
            token_estimate=total_tokens,
            is_scanned_suspected=is_scanned_suspected,
            ocr_status=ocr_status,
            chunk_strategy=chunk_strategy,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            title=title,
            author=author,
            created_at=created_at,
            embedding_provider=embedding_provider,
            embedding_model=embedding_model,
            embedding_dim=dim,
            status="indexed",
            error_message=None,
        )

    def sync_all_to_backend(self, target_backend_name: str, model_name: str, dimension: int) -> None:
        """Synchronize stored chunk vectors from SQLite into the target vector backend."""
        backend = self.get_vector_backend(target_backend_name)
        if backend.backend_name == "sqlite-numpy-cosine":
            return

        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT chunk_id, doc_id, chunk_index, page_number, embedding, embedding_dim, metadata_json
                FROM chunks
                WHERE embedding_dim = ? AND embedding_model = ?
                """,
                (dimension, model_name),
            ).fetchall()

        if not rows:
            return

        points = [
            VectorPoint(
                chunk_id=r["chunk_id"],
                vector=np.frombuffer(r["embedding"], dtype=np.float32),
                payload=json.loads(r["metadata_json"]) if r["metadata_json"] else {"doc_id": r["doc_id"]},
            )
            for r in rows
        ]
        collection = sanitize_collection_name(model_name, dimension)
        backend.upsert_points(collection, dimension, points)

    def list_documents(self) -> list[DocumentMetadata]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM documents ORDER BY created_at DESC").fetchall()
        return [self._row_to_doc_meta(row) for row in rows]

    def get_document_storage_info(self, doc_id: str) -> tuple[str, str, str] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT filename, file_type, storage_path FROM documents WHERE doc_id = ?",
                (doc_id,),
            ).fetchone()
        if not row:
            return None
        return (row["filename"], row["file_type"], row["storage_path"])

    def get_document_inspection(self, doc_id: str) -> DocumentInspectionResponse | None:
        with self._connect() as conn:
            doc_row = conn.execute(
                "SELECT * FROM documents WHERE doc_id = ?", (doc_id,)
            ).fetchone()
            if not doc_row:
                return None

            stage_rows = conn.execute(
                "SELECT * FROM processing_stages WHERE doc_id = ? ORDER BY stage_order ASC",
                (doc_id,),
            ).fetchall()
            page_rows = conn.execute(
                "SELECT * FROM document_pages WHERE doc_id = ? ORDER BY page_number ASC",
                (doc_id,),
            ).fetchall()
            chunk_rows = conn.execute(
                "SELECT * FROM chunks WHERE doc_id = ? ORDER BY chunk_index ASC",
                (doc_id,),
            ).fetchall()

        stages = [
            ProcessingStageInfo(
                stage_order=r["stage_order"],
                stage_name=r["stage_name"],
                status=r["status"],
                duration_ms=r["duration_ms"],
                summary=json.loads(r["summary_json"]) if r["summary_json"] else {},
            )
            for r in stage_rows
        ]
        pages = [
            PageInspectionInfo(
                page_number=r["page_number"],
                raw_char_count=r["raw_char_count"],
                cleaned_char_count=r["cleaned_char_count"],
                is_low_text_page=bool(r["is_low_text_page"]),
                cleaned_text=r["cleaned_text"],
            )
            for r in page_rows
        ]
        chunks = [
            ChunkInspectionInfo(
                chunk_id=r["chunk_id"],
                chunk_index=r["chunk_index"],
                page_number=r["page_number"],
                char_start=r["char_start"],
                char_end=r["char_end"],
                token_estimate=r["token_estimate"],
                chunk_strategy=r["chunk_strategy"],
                text=r["text"],
                metadata=json.loads(r["metadata_json"]) if r["metadata_json"] else {},
            )
            for r in chunk_rows
        ]

        return DocumentInspectionResponse(
            document=self._row_to_doc_meta(doc_row),
            stages=stages,
            pages=pages,
            chunks=chunks,
        )

    def delete_document(self, doc_id: str) -> bool:
        with self._connect() as conn:
            doc_row = conn.execute(
                "SELECT embedding_model, embedding_dim FROM documents WHERE doc_id = ?",
                (doc_id,),
            ).fetchone()
            cur = conn.execute("DELETE FROM documents WHERE doc_id = ?", (doc_id,))
            deleted = cur.rowcount > 0

        if deleted and doc_row:
            collection = sanitize_collection_name(
                doc_row["embedding_model"], int(doc_row["embedding_dim"])
            )
            self.get_vector_backend().delete_document_vectors(collection, doc_id)

        return deleted

    def get_stats(self) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT
                    COUNT(*) AS total_documents,
                    COALESCE(SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END), 0) AS processed_documents,
                    COALESCE(SUM(chunk_count), 0) AS total_chunks,
                    COALESCE(SUM(char_count), 0) AS total_characters,
                    COALESCE(SUM(token_estimate), 0) AS total_tokens_estimated,
                    MAX(created_at) AS last_indexed_at
                FROM documents
                """
            ).fetchone()
        return (
            dict(row)
            if row
            else {
                "total_documents": 0,
                "processed_documents": 0,
                "total_chunks": 0,
                "total_characters": 0,
                "total_tokens_estimated": 0,
                "last_indexed_at": None,
            }
        )

    def get_all_chunk_texts_by_doc(self) -> dict[str, list[dict[str, Any]]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT chunk_id, doc_id, text, metadata_json
                FROM chunks
                ORDER BY doc_id, chunk_index
                """
            ).fetchall()
        grouped: dict[str, list[dict[str, Any]]] = {}
        for row in rows:
            grouped.setdefault(row["doc_id"], []).append(
                {
                    "chunk_id": row["chunk_id"],
                    "text": row["text"],
                    "metadata": json.loads(row["metadata_json"]) if row["metadata_json"] else {},
                }
            )
        return grouped

    def update_chunk_embeddings(
        self,
        doc_id: str,
        chunk_vectors: list[tuple[str, np.ndarray, dict[str, Any]]],
        embedding_provider: str,
        embedding_model: str,
    ) -> None:
        if not chunk_vectors:
            return
        dim = int(chunk_vectors[0][1].shape[0])
        with self._connect() as conn:
            conn.executemany(
                """
                UPDATE chunks
                SET embedding = ?, embedding_dim = ?, embedding_model = ?
                WHERE chunk_id = ?
                """,
                [
                    (
                        np.asarray(vec, dtype=np.float32).tobytes(),
                        dim,
                        embedding_model,
                        chunk_id,
                    )
                    for chunk_id, vec, _ in chunk_vectors
                ],
            )
            conn.execute(
                """
                UPDATE documents
                SET embedding_provider = ?, embedding_model = ?, embedding_dim = ?
                WHERE doc_id = ?
                """,
                (embedding_provider, embedding_model, dim, doc_id),
            )

        backend = self.get_vector_backend()
        collection = sanitize_collection_name(embedding_model, dim)
        backend.upsert_points(
            collection,
            dim,
            [
                VectorPoint(chunk_id=cid, vector=vec, payload=meta)
                for cid, vec, meta in chunk_vectors
            ],
        )

    def record_search(
        self,
        query_text: str,
        top_k: int,
        filters: dict[str, Any],
        embedding_model: str,
        result_count: int,
        latency_ms: float,
    ) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO search_history (
                    search_id, query_text, top_k, filters_json, embedding_model,
                    result_count, latency_ms, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    uuid.uuid4().hex[:12],
                    query_text,
                    top_k,
                    json.dumps(filters),
                    embedding_model,
                    result_count,
                    latency_ms,
                    datetime.now(timezone.utc).isoformat(),
                ),
            )

    def list_search_history(self, limit: int = 12) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM search_history ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [
            {
                "search_id": r["search_id"],
                "query_text": r["query_text"],
                "top_k": r["top_k"],
                "filters": json.loads(r["filters_json"]) if r["filters_json"] else {},
                "embedding_model": r["embedding_model"],
                "result_count": r["result_count"],
                "latency_ms": r["latency_ms"],
                "created_at": r["created_at"],
            }
            for r in rows
        ]

    def _sqlite_cosine_search(
        self,
        query_vector: np.ndarray,
        top_k: int = 5,
        file_type: str | None = None,
        doc_id: str | None = None,
        min_score: float | None = None,
    ) -> list[EvidenceChunk]:
        query_vec = np.asarray(query_vector, dtype=np.float32)
        q_dim = int(query_vec.shape[0])

        sql = """
            SELECT
                c.chunk_id, c.doc_id, c.chunk_index, c.page_number, c.char_start,
                c.char_end, c.text, c.metadata_json, c.embedding,
                d.filename, d.title, d.file_type
            FROM chunks c
            JOIN documents d ON c.doc_id = d.doc_id
            WHERE c.embedding_dim = ?
        """
        params: list[Any] = [q_dim]

        if file_type:
            sql += " AND LOWER(d.file_type) = LOWER(?)"
            params.append(file_type)
        if doc_id:
            sql += " AND c.doc_id = ?"
            params.append(doc_id)

        with self._connect() as conn:
            rows = conn.execute(sql, params).fetchall()

        if not rows:
            return []

        matrix = np.vstack(
            [np.frombuffer(row["embedding"], dtype=np.float32) for row in rows]
        )
        scores = matrix @ query_vec
        ranked_indices = np.argsort(scores)[::-1]
        results: list[EvidenceChunk] = []

        for idx in ranked_indices:
            score = float(scores[idx])
            if min_score is not None and score < min_score:
                continue
            row = rows[int(idx)]
            meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
            results.append(
                EvidenceChunk(
                    chunk_id=row["chunk_id"],
                    doc_id=row["doc_id"],
                    filename=row["filename"],
                    title=row["title"],
                    file_type=row["file_type"],
                    page_number=row["page_number"],
                    chunk_index=row["chunk_index"],
                    score=round(max(-1.0, min(1.0, score)), 4),
                    text=row["text"],
                    char_start=row["char_start"],
                    char_end=row["char_end"],
                    metadata=meta,
                )
            )
            if len(results) >= top_k:
                break

        return results

    def search(
        self,
        query_vector: np.ndarray,
        model_name: str,
        top_k: int = 5,
        file_type: str | None = None,
        doc_id: str | None = None,
        min_score: float | None = None,
    ) -> list[EvidenceChunk]:
        dim = int(query_vector.shape[0])
        backend = self.get_vector_backend()
        if backend.backend_name == "sqlite-numpy-cosine":
            return self._sqlite_cosine_search(
                query_vector=query_vector,
                top_k=top_k,
                file_type=file_type,
                doc_id=doc_id,
                min_score=min_score,
            )

        collection = sanitize_collection_name(model_name, dim)
        vector_hits = backend.search(
            collection_name=collection,
            dimension=dim,
            query_vector=query_vector,
            top_k=top_k,
            file_type=file_type,
            doc_id=doc_id,
            min_score=min_score,
        )
        if not vector_hits:
            return []

        chunk_ids = [h.chunk_id for h in vector_hits]
        placeholders = ",".join("?" for _ in chunk_ids)
        with self._connect() as conn:
            rows = conn.execute(
                f"""
                SELECT
                    c.chunk_id, c.doc_id, c.chunk_index, c.page_number, c.char_start,
                    c.char_end, c.text, c.metadata_json,
                    d.filename, d.title, d.file_type
                FROM chunks c
                JOIN documents d ON c.doc_id = d.doc_id
                WHERE c.chunk_id IN ({placeholders})
                """,
                chunk_ids,
            ).fetchall()

        row_map = {r["chunk_id"]: r for r in rows}
        evidence: list[EvidenceChunk] = []
        for hit in vector_hits:
            row = row_map.get(hit.chunk_id)
            if not row:
                continue
            meta = json.loads(row["metadata_json"]) if row["metadata_json"] else {}
            evidence.append(
                EvidenceChunk(
                    chunk_id=row["chunk_id"],
                    doc_id=row["doc_id"],
                    filename=row["filename"],
                    title=row["title"],
                    file_type=row["file_type"],
                    page_number=row["page_number"],
                    chunk_index=row["chunk_index"],
                    score=hit.score,
                    text=row["text"],
                    char_start=row["char_start"],
                    char_end=row["char_end"],
                    metadata=meta,
                )
            )
        return evidence
