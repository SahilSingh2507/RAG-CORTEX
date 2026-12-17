import re
import uuid
from abc import ABC, abstractmethod
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np


def sanitize_collection_name(model_name: str, dimension: int) -> str:
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", model_name).strip("_").lower()
    return f"cortex_{slug}_{dimension}d"


@dataclass(slots=True)
class VectorPoint:
    chunk_id: str
    vector: np.ndarray
    payload: dict[str, Any]


@dataclass(slots=True)
class VectorSearchHit:
    chunk_id: str
    score: float
    payload: dict[str, Any]


class VectorStoreInterface(ABC):
    """Extensible vector storage abstraction decoupled from metadata storage."""

    backend_name: str

    @abstractmethod
    def upsert_points(
        self,
        collection_name: str,
        dimension: int,
        points: list[VectorPoint],
    ) -> None:
        """Insert or update vectors in a model-specific collection."""

    @abstractmethod
    def delete_document_vectors(self, collection_name: str, doc_id: str) -> None:
        """Remove all vectors associated with a document ID."""

    @abstractmethod
    def search(
        self,
        collection_name: str,
        dimension: int,
        query_vector: np.ndarray,
        top_k: int,
        file_type: str | None = None,
        doc_id: str | None = None,
        min_score: float | None = None,
    ) -> list[VectorSearchHit]:
        """Search cosine similarity within a consistent vector space."""

    @abstractmethod
    def collection_stats(self, collection_name: str, dimension: int) -> dict[str, Any]:
        """Return vector count, dimension, and status for diagnostics."""


class QdrantLocalBackend(VectorStoreInterface):
    """Local disk-persisted Qdrant vector database adapter (cosine metric)."""

    backend_name = "qdrant-local"

    def __init__(self, storage_dir: Path) -> None:
        from qdrant_client import QdrantClient

        storage_dir.mkdir(parents=True, exist_ok=True)
        self._client = QdrantClient(path=str(storage_dir))

    @staticmethod
    def _point_uuid(chunk_id: str) -> str:
        return str(uuid.uuid5(uuid.NAMESPACE_DNS, f"cortex:{chunk_id}"))

    def _ensure_collection(self, collection_name: str, dimension: int) -> None:
        from qdrant_client.models import Distance, VectorParams

        if not self._client.collection_exists(collection_name=collection_name):
            self._client.create_collection(
                collection_name=collection_name,
                vectors_config=VectorParams(size=dimension, distance=Distance.COSINE),
            )

    def upsert_points(
        self,
        collection_name: str,
        dimension: int,
        points: list[VectorPoint],
    ) -> None:
        from qdrant_client.models import PointStruct

        if not points:
            return
        self._ensure_collection(collection_name, dimension)
        structs = [
            PointStruct(
                id=self._point_uuid(pt.chunk_id),
                vector=np.asarray(pt.vector, dtype=np.float32).tolist(),
                payload={**pt.payload, "chunk_id": pt.chunk_id},
            )
            for pt in points
        ]
        self._client.upsert(collection_name=collection_name, points=structs)

    def delete_document_vectors(self, collection_name: str, doc_id: str) -> None:
        from qdrant_client.models import FieldCondition, Filter, FilterSelector, MatchValue

        if not self._client.collection_exists(collection_name=collection_name):
            return
        self._client.delete(
            collection_name=collection_name,
            points_selector=FilterSelector(
                filter=Filter(
                    must=[FieldCondition(key="doc_id", match=MatchValue(value=doc_id))]
                )
            ),
        )

    def search(
        self,
        collection_name: str,
        dimension: int,
        query_vector: np.ndarray,
        top_k: int,
        file_type: str | None = None,
        doc_id: str | None = None,
        min_score: float | None = None,
    ) -> list[VectorSearchHit]:
        from qdrant_client.models import FieldCondition, Filter, MatchValue

        if not self._client.collection_exists(collection_name=collection_name):
            return []

        conditions = []
        if file_type:
            conditions.append(
                FieldCondition(key="file_type", match=MatchValue(value=file_type.lower()))
            )
        if doc_id:
            conditions.append(FieldCondition(key="doc_id", match=MatchValue(value=doc_id)))

        query_filter = Filter(must=conditions) if conditions else None
        resp = self._client.query_points(
            collection_name=collection_name,
            query=np.asarray(query_vector, dtype=np.float32).tolist(),
            query_filter=query_filter,
            limit=top_k,
            score_threshold=min_score,
            with_payload=True,
        )

        hits: list[VectorSearchHit] = []
        for point in resp.points:
            payload = dict(point.payload or {})
            cid = str(payload.get("chunk_id") or point.id)
            hits.append(
                VectorSearchHit(
                    chunk_id=cid,
                    score=round(max(-1.0, min(1.0, float(point.score))), 4),
                    payload=payload,
                )
            )
        return hits

    def collection_stats(self, collection_name: str, dimension: int) -> dict[str, Any]:
        exists = self._client.collection_exists(collection_name=collection_name)
        count = 0
        if exists:
            info = self._client.get_collection(collection_name=collection_name)
            count = int(info.points_count or 0)
        return {
            "backend": self.backend_name,
            "collection_name": collection_name,
            "vector_count": count,
            "dimension": dimension,
            "metric": "cosine",
            "status": "ready" if exists else "empty",
        }


class SQLiteNumPyBackend(VectorStoreInterface):
    """Lightweight fallback local NumPy cosine index backed by SQLite BLOBs."""

    backend_name = "sqlite-numpy-cosine"

    def __init__(self, store_ref: Any) -> None:
        self._store = store_ref

    def upsert_points(
        self,
        collection_name: str,
        dimension: int,
        points: list[VectorPoint],
    ) -> None:
        # Vectors are persisted directly in SQLite chunks table
        return None

    def delete_document_vectors(self, collection_name: str, doc_id: str) -> None:
        # Handled via SQLite ON DELETE CASCADE
        return None

    def search(
        self,
        collection_name: str,
        dimension: int,
        query_vector: np.ndarray,
        top_k: int,
        file_type: str | None = None,
        doc_id: str | None = None,
        min_score: float | None = None,
    ) -> list[VectorSearchHit]:
        hits = self._store._sqlite_cosine_search(
            query_vector=query_vector,
            top_k=top_k,
            file_type=file_type,
            doc_id=doc_id,
            min_score=min_score,
        )
        return [
            VectorSearchHit(
                chunk_id=h.chunk_id,
                score=h.score,
                payload=h.metadata,
            )
            for h in hits
        ]

    def collection_stats(self, collection_name: str, dimension: int) -> dict[str, Any]:
        stats = self._store.get_stats()
        return {
            "backend": self.backend_name,
            "collection_name": collection_name,
            "vector_count": int(stats["total_chunks"]),
            "dimension": dimension,
            "metric": "cosine",
            "status": "ready" if int(stats["total_chunks"]) > 0 else "empty",
        }
