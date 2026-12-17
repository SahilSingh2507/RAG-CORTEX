# CORTEX — Battery Safety Intelligence & Evidence Retrieval Platform

A research-grade AI application focused on **lithium-ion battery safety research**—combining an Apple-inspired Light/Dark frontend with a modular FastAPI document ingestion, embedding laboratory, and Qdrant/SQLite vector retrieval backend.

---

## Key Features

- **Apple-Inspired Dual-Theme Frontend**:
  - Seamless **Light** & **Dark** theme toggle persisted in `localStorage` (`cortex_theme_mode`).
  - Editorial **Dashboard** with horizontal swipeable carousels (`HorizontalCarousel`), expandable evidence-integrity accordion, and live corpus metrics.
  - **Opening Sequence & Original Audio**: Custom hexagonal battery-lattice emblem reveal with `"Intelligence for Battery Safety Research."` and synthesized 2.85s stereo WAV sonic identity (`cortex-startup.wav`) with autoplay-safe fallback and mute persistence.
  - **Interactive Source Preview Modal**: Inspect PDF/TXT sources inline with page anchors directly from **Research Library** or **Evidence Search**.
- **7-Stage Document Intelligence Pipeline**:
  - `Validation (SHA-256) → PyMuPDF/DOCX/TXT Extraction (+ Scanned PDF Detection) → Scientific Text Cleaning → Fixed / Recursive / Semantic Chunking → Metadata Extraction → Embedding Generation → Vector Indexing`.
- **Embedding Laboratory**:
  - Switch between open-source **BGE** (`BAAI/bge-small-en-v1.5`, `BAAI/bge-base-en-v1.5`), **E5** (`intfloat/e5-small-v2`), and **OpenAI** (`text-embedding-3-small`, `text-embedding-3-large`) encoders with strict vector-space isolation.
  - Live **Text-to-Embedding Inspector** and **Isolated Cosine Similarity Experiment**.
- **Extensible Vector Intelligence**:
  - Unified `VectorStoreInterface` supporting **Qdrant Local** (`qdrant-local` disk-persisted collections) and **SQLite + NumPy** (`sqlite-numpy-cosine`) with metadata filtering (`doc_id`, `file_type`, `min_score`).

---

## Quick Start

### 1. Environment Configuration

```bash
cp .env.example .env
```

Optional: set `OPENAI_API_KEY` in `.env` to unlock OpenAI embedding models in the **Embedding Laboratory**.

### 2. Backend Setup (Python 3.13+ / FastAPI)

```bash
cd backend
python3.13 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Frontend Setup (Node 20+ / Vite)

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

---

## Verification

```bash
# Backend tests (PyMuPDF, cleaning, 3 chunking strategies, Qdrant + SQLite parity, Embedding Lab)
cd backend && .venv/bin/pytest -v

# Frontend TypeScript check, production build & Vitest interaction suite
cd frontend && npm run build && npm test
```
