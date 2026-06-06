import uuid
from typing import List, Optional

from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.models import Note
from app.schemas.schemas import NoteCreate, NoteSearchResult, NoteOut, NoteUpdate
from app.services.vector_service import VectorService


class NoteService:
    def __init__(self, db: AsyncSession, vector_service: VectorService):
        self.db = db
        self.vector_service = vector_service

    async def create(self, user_id: int, data: NoteCreate) -> Note:
        vector_id = str(uuid.uuid4())

        # Embed and store in Qdrant
        text = f"{data.title}\n\n{data.content}"
        await self.vector_service.upsert_note(
            vector_id=vector_id,
            text=text,
            metadata={"user_id": user_id, "title": data.title, "tags": data.tags},
        )

        note = Note(
            user_id=user_id,
            title=data.title,
            content=data.content,
            tags=data.tags,
            vector_id=vector_id,
        )
        self.db.add(note)
        await self.db.flush()
        await self.db.refresh(note)
        return note

    async def get_all(self, user_id: int) -> List[Note]:
        result = await self.db.execute(
            select(Note).where(Note.user_id == user_id).order_by(Note.updated_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_id(self, note_id: int, user_id: int) -> Optional[Note]:
        result = await self.db.execute(
            select(Note).where(and_(Note.id == note_id, Note.user_id == user_id))
        )
        return result.scalar_one_or_none()

    async def update(self, note_id: int, user_id: int, data: NoteUpdate) -> Optional[Note]:
        note = await self.get_by_id(note_id, user_id)
        if not note:
            return None

        for field, value in data.model_dump(exclude_none=True).items():
            setattr(note, field, value)

        # Re-embed updated content
        if data.content or data.title:
            text = f"{note.title}\n\n{note.content}"
            await self.vector_service.upsert_note(
                vector_id=note.vector_id,
                text=text,
                metadata={"user_id": user_id, "title": note.title, "tags": note.tags or []},
            )

        await self.db.flush()
        await self.db.refresh(note)
        return note

    async def delete(self, note_id: int, user_id: int) -> bool:
        note = await self.get_by_id(note_id, user_id)
        if not note:
            return False
        if note.vector_id:
            await self.vector_service.delete_note(note.vector_id)
        await self.db.delete(note)
        return True

    async def semantic_search(
        self, user_id: int, query: str, limit: int = 5
    ) -> List[NoteSearchResult]:
        results = await self.vector_service.search_notes(
            query=query,
            user_id=user_id,
            limit=limit,
        )
        search_results = []
        for point_id, score in results:
            # Fetch the actual note from DB
            result = await self.db.execute(
                select(Note).where(and_(Note.vector_id == point_id, Note.user_id == user_id))
            )
            note = result.scalar_one_or_none()
            if note:
                excerpt = note.content[:200] + "..." if len(note.content) > 200 else note.content
                search_results.append(
                    NoteSearchResult(
                        note=NoteOut.model_validate(note),
                        score=score,
                        excerpt=excerpt,
                    )
                )
        return search_results
