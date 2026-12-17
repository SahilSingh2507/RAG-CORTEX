import hashlib
import math
import re
from abc import ABC, abstractmethod
from typing import Sequence

import numpy as np

from app.config import settings

EMBEDDING_CATALOG: list[dict] = [
    {
        "provider": "local",
        "model_name": "BAAI/bge-small-en-v1.5",
        "label": "BGE Small EN v1.5 (Open-Source)",
        "dimension": 384,
        "notes": "Fast general & scientific English retrieval encoder via ONNX.",
    },
    {
        "provider": "local",
        "model_name": "BAAI/bge-base-en-v1.5",
        "label": "BGE Base EN v1.5 (Open-Source)",
        "dimension": 768,
        "notes": "Higher-capacity BGE dense retriever for technical literature.",
    },
    {
        "provider": "local",
        "model_name": "intfloat/e5-small-v2",
        "label": "E5 Small v2 (Open-Source)",
        "dimension": 384,
        "notes": "Compact E5 passage/query embedding model.",
    },
    {
        "provider": "openai",
        "model_name": "text-embedding-3-small",
        "label": "OpenAI text-embedding-3-small",
        "dimension": 1536,
        "notes": "Requires OPENAI_API_KEY in backend environment.",
    },
    {
        "provider": "openai",
        "model_name": "text-embedding-3-large",
        "label": "OpenAI text-embedding-3-large",
        "dimension": 3072,
        "notes": "High-dimensional OpenAI encoder; requires OPENAI_API_KEY.",
    },
]


def _normalize_matrix(arr: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(arr, axis=1, keepdims=True)
    norms = np.where(norms == 0.0, 1.0, norms)
    return (arr / norms).astype(np.float32)


class EmbeddingProvider(ABC):
    provider_name: str
    model_name: str
    dimension: int

    @abstractmethod
    def embed_texts(self, texts: Sequence[str]) -> np.ndarray:
        """Return L2-normalized float32 embeddings of shape (N, D)."""

    def embed_query(self, query: str) -> np.ndarray:
        """Return L2-normalized float32 embedding vector of shape (D,)."""
        return self.embed_texts([query])[0]


class FastEmbedLocalProvider(EmbeddingProvider):
    """Open-source ONNX embedding engine powered by fastembed (BGE / E5)."""

    def __init__(self, model_name: str) -> None:
        from fastembed import TextEmbedding

        self.provider_name = "local"
        self.model_name = model_name
        self._model = TextEmbedding(model_name=model_name)
        probe = np.asarray(list(self._model.embed(["dimension probe"])), dtype=np.float32)
        self.dimension = int(probe.shape[1])

    def embed_texts(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        vectors = list(self._model.embed(list(texts)))
        arr = np.asarray(vectors, dtype=np.float32)
        return _normalize_matrix(arr)


class DeterministicHashLocalProvider(EmbeddingProvider):
    """
    Zero-network deterministic local embedding fallback using signed token &
    character n-gram feature hashing. Used only when ONNX model download is
    unavailable offline or injected for deterministic testing.
    """

    def __init__(self, dimension: int = 384, model_label: str | None = None) -> None:
        self.provider_name = "local"
        self.model_name = model_label or f"local-ngram-hash-{dimension}d"
        self.dimension = dimension

    def _encode_single(self, text: str) -> np.ndarray:
        vec = np.zeros(self.dimension, dtype=np.float32)
        tokens = re.findall(r"[a-z0-9]{2,}", text.lower())
        if not tokens:
            return vec

        features: list[tuple[str, float]] = []
        for tok in tokens:
            features.append((f"w:{tok}", 1.5))
            if len(tok) >= 3:
                for i in range(len(tok) - 2):
                    features.append((f"g:{tok[i:i+3]}", 0.6))

        for i in range(len(tokens) - 1):
            features.append((f"b:{tokens[i]}_{tokens[i+1]}", 1.1))

        for feat, weight in features:
            digest = hashlib.blake2b(feat.encode("utf-8"), digest_size=8).digest()
            val = int.from_bytes(digest, "little")
            idx = val % self.dimension
            sign = 1.0 if ((val >> 17) & 1) == 0 else -1.0
            vec[idx] += sign * weight

        norm = float(math.sqrt(float(np.dot(vec, vec))))
        if norm > 0.0:
            vec /= norm
        return vec

    def embed_texts(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        rows = [self._encode_single(t) for t in texts]
        return np.vstack(rows).astype(np.float32)


class OpenAIEmbeddingProvider(EmbeddingProvider):
    """OpenAI Embeddings API provider configured via OPENAI_API_KEY."""

    def __init__(self, api_key: str, model_name: str) -> None:
        from openai import OpenAI

        if not api_key:
            raise ValueError("OPENAI_API_KEY is not configured.")
        self.provider_name = "openai"
        self.model_name = model_name
        self._client = OpenAI(api_key=api_key)
        self.dimension = 3072 if "large" in model_name else 1536

    def embed_texts(self, texts: Sequence[str]) -> np.ndarray:
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        resp = self._client.embeddings.create(model=self.model_name, input=list(texts))
        ordered = sorted(resp.data, key=lambda item: item.index)
        arr = np.asarray([item.embedding for item in ordered], dtype=np.float32)
        self.dimension = int(arr.shape[1])
        return _normalize_matrix(arr)


class EmbeddingManager:
    """Manages active embedding provider/model selection and lazy initialization."""

    def __init__(self) -> None:
        self._provider_mode: str = (
            "openai"
            if settings.embedding_provider == "openai" and settings.openai_api_key
            else "local"
        )
        self._local_model_name: str = settings.local_embedding_model
        self._openai_model_name: str = settings.openai_embedding_model
        self._local_cache: dict[str, EmbeddingProvider] = {}
        self._openai_cache: dict[str, EmbeddingProvider] = {}
        self._custom_override: EmbeddingProvider | None = None

    @property
    def openai_configured(self) -> bool:
        return bool(settings.openai_api_key and settings.openai_api_key.strip())

    def get_catalog(self) -> list[dict]:
        return [
            {
                **entry,
                "available": entry["provider"] == "local" or self.openai_configured,
            }
            for entry in EMBEDDING_CATALOG
        ]

    def get_active_provider(self, allow_fallback: bool = True) -> EmbeddingProvider:
        if self._custom_override is not None and self._provider_mode == "local":
            return self._custom_override

        if self._provider_mode == "openai":
            if not self.openai_configured:
                raise ValueError("OPENAI_API_KEY is required for OpenAI embeddings.")
            if self._openai_model_name not in self._openai_cache:
                self._openai_cache[self._openai_model_name] = OpenAIEmbeddingProvider(
                    api_key=settings.openai_api_key or "",
                    model_name=self._openai_model_name,
                )
            return self._openai_cache[self._openai_model_name]

        if self._local_model_name not in self._local_cache:
            try:
                self._local_cache[self._local_model_name] = FastEmbedLocalProvider(
                    self._local_model_name
                )
            except Exception:
                if not allow_fallback:
                    raise
                dim = 768 if "base" in self._local_model_name else 384
                self._local_cache[self._local_model_name] = DeterministicHashLocalProvider(
                    dimension=dim
                )
        return self._local_cache[self._local_model_name]

    def switch_provider(self, provider: str, model_name: str | None = None) -> EmbeddingProvider:
        if provider not in {"local", "openai"}:
            raise ValueError(f"Unsupported embedding provider '{provider}'.")

        if provider == "openai":
            if not self.openai_configured:
                raise ValueError(
                    "Cannot switch to OpenAI embeddings: OPENAI_API_KEY is not set in environment."
                )
            if model_name:
                self._openai_model_name = model_name
            self._provider_mode = "openai"
        else:
            if model_name:
                self._local_model_name = model_name
                self._custom_override = None
            self._provider_mode = "local"

        return self.get_active_provider()

    def set_custom_local_provider(self, provider: EmbeddingProvider) -> None:
        """Allows deterministic test injection without downloading models."""
        self._provider_mode = "local"
        self._custom_override = provider


embedding_manager = EmbeddingManager()
