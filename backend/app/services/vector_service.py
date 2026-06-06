from typing import Any, Dict, List, Optional, Tuple

import httpx
from qdrant_client import AsyncQdrantClient
from qdrant_client.models import (
    Distance, FieldCondition, Filter, MatchValue,
    PointStruct, VectorParams,
)

from app.core.config import settings


class VectorService:
    _client: Optional[AsyncQdrantClient] = None
    VECTOR_SIZE = 768  # nomic-embed-text output size

    @classmethod
    async def get_client(cls) -> AsyncQdrantClient:
        if cls._client is None:
            cls._client = AsyncQdrantClient(host=settings.QDRANT_HOST, port=settings.QDRANT_PORT)
            await cls._ensure_collections()
        return cls._client

    @classmethod
    async def _ensure_collections(cls):
        client = cls._client
        for collection in [settings.QDRANT_COLLECTION_NOTES, settings.QDRANT_COLLECTION_MEMORY]:
            existing = await client.get_collections()
            names = [c.name for c in existing.collections]
            if collection not in names:
                await client.create_collection(
                    collection_name=collection,
                    vectors_config=VectorParams(size=cls.VECTOR_SIZE, distance=Distance.COSINE),
                )

    async def embed(self, text: str) -> List[float]:
        """Get embeddings from Ollama."""
        async with httpx.AsyncClient(timeout=30.0) as client:
            response = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/embeddings",
                json={"model": settings.OLLAMA_EMBEDDING_MODEL, "prompt": text},
            )
            response.raise_for_status()
            return response.json()["embedding"]

    async def upsert_note(self, vector_id: str, text: str, metadata: Dict[str, Any]) -> None:
        client = await self.get_client()
        vector = await self.embed(text)
        await client.upsert(
            collection_name=settings.QDRANT_COLLECTION_NOTES,
            points=[PointStruct(id=vector_id, vector=vector, payload=metadata)],
        )

    async def delete_note(self, vector_id: str) -> None:
        client = await self.get_client()
        await client.delete(
            collection_name=settings.QDRANT_COLLECTION_NOTES,
            points_selector=[vector_id],
        )

    async def search_notes(
        self, query: str, user_id: int, limit: int = 5
    ) -> List[Tuple[str, float]]:
        client = await self.get_client()
        query_vector = await self.embed(query)
        results = await client.search(
            collection_name=settings.QDRANT_COLLECTION_NOTES,
            query_vector=query_vector,
            query_filter=Filter(
                must=[FieldCondition(key="user_id", match=MatchValue(value=user_id))]
            ),
            limit=limit,
            score_threshold=0.5,
        )
        return [(str(r.id), r.score) for r in results]

    async def upsert_memory(self, memory_id: str, text: str, metadata: Dict[str, Any]) -> None:
        client = await self.get_client()
        vector = await self.embed(text)
        await client.upsert(
            collection_name=settings.QDRANT_COLLECTION_MEMORY,
            points=[PointStruct(id=memory_id, vector=vector, payload=metadata)],
        )

    async def search_memory(
        self, query: str, user_id: int, limit: int = 5
    ) -> List[Dict[str, Any]]:
        client = await self.get_client()
        query_vector = await self.embed(query)
        results = await client.search(
            collection_name=settings.QDRANT_COLLECTION_MEMORY,
            query_vector=query_vector,
            query_filter=Filter(
                must=[FieldCondition(key="user_id", match=MatchValue(value=user_id))]
            ),
            limit=limit,
            score_threshold=0.6,
        )
        return [{"id": str(r.id), "score": r.score, **r.payload} for r in results]
