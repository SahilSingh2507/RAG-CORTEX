# CORTEX — Architecture Notes

## System Design Decisions

1. **Apple-Inspired Dual-Theme Frontend (`frontend/src/styles/tokens.css`, `theme.ts`)**:
   - All components consume semantic CSS variables (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--text-primary`, `--accent-primary`) so Light and Dark modes share identical contrast hierarchy and smooth `280ms` transitions.
   - `HorizontalCarousel.tsx` supports touch swipe, mouse wheel scroll, chevron buttons, and `ArrowLeft`/`ArrowRight` keyboard navigation.

2. **7-Stage Ingestion & Inspection (`backend/app/services/pipeline.py`)**:
   - `PyMuPDF` extracts text in reading order (`sort=True`) and flags pages with low text density as `is_scanned_suspected` (`ocr_status = "ocr_recommended"`) so OCR can be added cleanly later.
   - `chunker.py` implements `fixed`, `recursive`, and `semantic` strategies with token estimates and character offsets stored in SQLite (`cortex.sqlite3`).

3. **Vector Space Isolation & Extensible Storage (`backend/app/services/vector_backends.py`)**:
   - `VectorStoreInterface` decouples vector search from relational metadata.
   - `QdrantLocalBackend` isolates each `(embedding_model, dimension)` into its own collection (`cortex_<model>_<dim>d`) using cosine distance, ensuring incompatible vector spaces are never compared directly.
