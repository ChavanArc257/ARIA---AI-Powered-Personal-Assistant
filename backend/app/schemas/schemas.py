from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, EmailStr, Field

from app.models.models import EmailCategory, TaskPriority, TaskStatus


# ── Auth ──────────────────────────────────────────────────────────────────────

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class TokenRefresh(BaseModel):
    refresh_token: str


class UserOut(BaseModel):
    id: int
    email: str
    full_name: Optional[str]
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


# ── Task ──────────────────────────────────────────────────────────────────────

class TaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    description: Optional[str] = None
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: Optional[datetime] = None
    tags: List[str] = []


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    priority: Optional[TaskPriority] = None
    status: Optional[TaskStatus] = None
    due_date: Optional[datetime] = None
    tags: Optional[List[str]] = None


class TaskOut(BaseModel):
    id: int
    user_id: int
    title: str
    description: Optional[str]
    priority: TaskPriority
    status: TaskStatus
    due_date: Optional[datetime]
    completed_at: Optional[datetime]
    tags: List[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DailySummary(BaseModel):
    date: str
    total_tasks: int
    completed: int
    in_progress: int
    overdue: int
    urgent: List[TaskOut]
    upcoming: List[TaskOut]


# ── Note ──────────────────────────────────────────────────────────────────────

class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=500)
    content: str = Field(min_length=1)
    tags: List[str] = []


class NoteUpdate(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    tags: Optional[List[str]] = None


class NoteOut(BaseModel):
    id: int
    user_id: int
    title: str
    content: str
    tags: List[str]
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class NoteSearchResult(BaseModel):
    note: NoteOut
    score: float
    excerpt: str


# ── Calendar ──────────────────────────────────────────────────────────────────

class CalendarEventCreate(BaseModel):
    summary: str
    description: Optional[str] = None
    start: str  # ISO 8601
    end: str    # ISO 8601
    location: Optional[str] = None
    attendees: List[str] = []
    reminder_minutes: Optional[int] = None


class CalendarEventUpdate(BaseModel):
    summary: Optional[str] = None
    description: Optional[str] = None
    start: Optional[str] = None
    end: Optional[str] = None
    location: Optional[str] = None


class CalendarEventOut(BaseModel):
    id: str
    summary: str
    description: Optional[str]
    start: str
    end: str
    location: Optional[str]
    attendees: List[str]
    html_link: Optional[str]


# ── Email ─────────────────────────────────────────────────────────────────────

class EmailDraftRequest(BaseModel):
    to: List[str]
    instruction: str
    subject: Optional[str] = None
    context: Optional[str] = None
    tone: str = "professional"


class EmailDraftOut(BaseModel):
    to: List[str]
    subject: str
    body: str
    draft_id: Optional[str] = None


class EmailSummary(BaseModel):
    id: str
    subject: str
    from_email: str
    date: str
    summary: str
    category: EmailCategory
    priority: str
    snippet: str


# ── Chat / Agent ──────────────────────────────────────────────────────────────

class ChatMessage(BaseModel):
    role: str  # user | assistant
    content: str


class ChatRequest(BaseModel):
    message: str
    conversation_id: Optional[int] = None


class ChatResponse(BaseModel):
    reply: str
    conversation_id: int
    tool_calls_made: List[str] = []
    sources: List[Dict[str, Any]] = []


# ── Search ────────────────────────────────────────────────────────────────────

class SearchRequest(BaseModel):
    query: str
    max_results: int = Field(default=5, le=20)


class SearchResult(BaseModel):
    title: str
    url: str
    snippet: str
    published_date: Optional[str] = None


class SearchResponse(BaseModel):
    query: str
    summary: str
    results: List[SearchResult]
