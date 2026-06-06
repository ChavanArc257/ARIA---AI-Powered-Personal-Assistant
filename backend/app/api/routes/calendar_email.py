from typing import List

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.schemas.schemas import (
    CalendarEventCreate, CalendarEventOut, CalendarEventUpdate,
    EmailDraftOut, EmailDraftRequest, EmailSummary,
)
from app.services.ai_service import AIService
from app.services.calendar_service import CalendarService
from app.services.email_service import EmailService

calendar_router = APIRouter(prefix="/api/calendar", tags=["calendar"])
email_router = APIRouter(prefix="/api/email", tags=["email"])


def require_google(current_user: User = Depends(get_current_user)):
    if not current_user.google_access_token:
        raise HTTPException(
            status_code=403,
            detail="Google account not connected. Visit /api/auth/google to connect.",
        )
    return current_user


# ── Calendar ──────────────────────────────────────────────────────────────────

@calendar_router.get("/events", response_model=List[CalendarEventOut])
async def get_events(
    max_results: int = 20,
    current_user: User = Depends(require_google),
):
    cal = CalendarService(current_user)
    return await cal.get_upcoming_events(max_results)


@calendar_router.post("/events", response_model=CalendarEventOut)
async def create_event(
    data: CalendarEventCreate,
    current_user: User = Depends(require_google),
):
    cal = CalendarService(current_user)
    return await cal.create_event(data)


@calendar_router.patch("/events/{event_id}", response_model=CalendarEventOut)
async def update_event(
    event_id: str,
    data: CalendarEventUpdate,
    current_user: User = Depends(require_google),
):
    cal = CalendarService(current_user)
    return await cal.update_event(event_id, data)


@calendar_router.delete("/events/{event_id}")
async def delete_event(
    event_id: str,
    current_user: User = Depends(require_google),
):
    cal = CalendarService(current_user)
    await cal.delete_event(event_id)
    return {"deleted": True}


# ── Email ─────────────────────────────────────────────────────────────────────

@email_router.post("/draft", response_model=EmailDraftOut)
async def draft_email(
    request: EmailDraftRequest,
    current_user: User = Depends(require_google),
):
    ai = AIService()
    svc = EmailService(current_user, ai)
    return await svc.draft_email(request)


@email_router.get("/inbox", response_model=List[EmailSummary])
async def get_inbox(
    max_emails: int = 20,
    current_user: User = Depends(require_google),
):
    ai = AIService()
    svc = EmailService(current_user, ai)
    return await svc.get_inbox_summary(max_emails)
