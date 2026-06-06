from typing import List

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.schemas import NoteCreate, NoteOut, NoteSearchResult, NoteUpdate
from app.services.note_service import NoteService
from app.services.vector_service import VectorService

router = APIRouter(prefix="/api/notes", tags=["notes"])


def get_note_service(db: AsyncSession = Depends(get_db)) -> NoteService:
    return NoteService(db, VectorService())


@router.get("/", response_model=List[NoteOut])
async def list_notes(
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    return await note_service.get_all(current_user.id)


@router.post("/", response_model=NoteOut, status_code=status.HTTP_201_CREATED)
async def create_note(
    data: NoteCreate,
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    return await note_service.create(current_user.id, data)


@router.get("/search", response_model=List[NoteSearchResult])
async def search_notes(
    q: str = Query(min_length=1),
    limit: int = Query(default=5, le=20),
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    return await note_service.semantic_search(current_user.id, q, limit)


@router.get("/{note_id}", response_model=NoteOut)
async def get_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    note = await note_service.get_by_id(note_id, current_user.id)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


@router.patch("/{note_id}", response_model=NoteOut)
async def update_note(
    note_id: int,
    data: NoteUpdate,
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    note = await note_service.update(note_id, current_user.id, data)
    if not note:
        raise HTTPException(status_code=404, detail="Note not found")
    return note


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    note_service: NoteService = Depends(get_note_service),
):
    deleted = await note_service.delete(note_id, current_user.id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Note not found")
