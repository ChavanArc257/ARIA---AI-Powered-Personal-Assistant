"""
/api/n8n  — routes for n8n workflow automation integration.

Incoming webhooks (n8n → PAI backend):
  POST /api/n8n/webhook/{event}        n8n calls this to push automation results back

Outgoing (PAI backend → n8n):
  GET  /api/n8n/workflows              list all n8n workflows
  POST /api/n8n/workflows/{id}/trigger trigger a workflow webhook
  GET  /api/n8n/executions             recent execution history
  GET  /api/n8n/executions/{id}        single execution detail
  GET  /api/n8n/health                 n8n reachability check
  POST /api/n8n/workflows/{id}/activate
  POST /api/n8n/workflows/{id}/deactivate
"""

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.models import User
from app.services.n8n_service import N8NService
from app.services.task_service import TaskService
from app.services.note_service import NoteService
from app.services.vector_service import VectorService
from app.schemas.schemas import NoteCreate, TaskCreate, TaskPriority

router = APIRouter(prefix="/api/n8n", tags=["n8n"])


def get_n8n() -> N8NService:
    return N8NService()


# ── Outgoing: workflow management ─────────────────────────────────────────────

@router.get("/health")
async def n8n_health(
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    """Check if n8n is reachable from the backend."""
    return await n8n.health()


@router.get("/workflows", response_model=List[Dict[str, Any]])
async def list_workflows(
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    """List all workflows in n8n."""
    try:
        return await n8n.list_workflows()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"n8n unreachable: {e}")


@router.post("/workflows/{workflow_id}/trigger")
async def trigger_workflow(
    workflow_id: str = Path(...),
    payload: Dict[str, Any] = Body(default={}),
    webhook_path: str = Query(..., description="The webhook path configured in the n8n Webhook node"),
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    """
    Trigger an n8n workflow by calling its Webhook node.
    The workflow_id is informational; the actual trigger is via webhook_path.
    """
    enriched = {**payload, "triggered_by": current_user.email, "workflow_id": workflow_id}
    try:
        return await n8n.trigger_webhook(webhook_path, enriched)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Trigger failed: {e}")


@router.post("/workflows/{workflow_id}/activate")
async def activate_workflow(
    workflow_id: str = Path(...),
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    try:
        return await n8n.activate_workflow(workflow_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.post("/workflows/{workflow_id}/deactivate")
async def deactivate_workflow(
    workflow_id: str = Path(...),
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    try:
        return await n8n.deactivate_workflow(workflow_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/executions", response_model=List[Dict[str, Any]])
async def list_executions(
    workflow_id: Optional[str] = Query(None),
    limit: int = Query(default=20, le=100),
    exec_status: Optional[str] = Query(None, alias="status"),
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    """List recent workflow executions."""
    try:
        return await n8n.list_executions(workflow_id=workflow_id, limit=limit, status=exec_status)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


@router.get("/executions/{execution_id}")
async def get_execution(
    execution_id: int = Path(...),
    current_user: User = Depends(get_current_user),
    n8n: N8NService = Depends(get_n8n),
):
    try:
        return await n8n.get_execution(execution_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))


# ── Incoming: n8n → PAI backend webhooks ─────────────────────────────────────

def _verify_secret(x_pai_secret: Optional[str] = Header(None)):
    """n8n workflows must send X-PAI-Secret header matching N8N_WEBHOOK_SECRET."""
    if not x_pai_secret or not N8NService.verify_webhook_secret(x_pai_secret):
        raise HTTPException(status_code=401, detail="Invalid webhook secret")
    return x_pai_secret


@router.post("/webhook/task-created", status_code=status.HTTP_201_CREATED)
async def webhook_task_created(
    payload: Dict[str, Any] = Body(...),
    db: AsyncSession = Depends(get_db),
    _secret: str = Depends(_verify_secret),
):
    """
    n8n automation creates a task in PAI.
    Expected payload: { user_id, title, priority?, due_date?, description?, tags? }
    """
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=422, detail="user_id required")

    svc = TaskService(db)
    task = await svc.create(
        user_id=int(user_id),
        data=TaskCreate(
            title=payload.get("title", "Automated task"),
            description=payload.get("description"),
            priority=TaskPriority(payload.get("priority", "medium")),
            due_date=payload.get("due_date"),
            tags=payload.get("tags", []),
        ),
    )
    return {"created": True, "task_id": task.id, "title": task.title}


@router.post("/webhook/note-created", status_code=status.HTTP_201_CREATED)
async def webhook_note_created(
    payload: Dict[str, Any] = Body(...),
    db: AsyncSession = Depends(get_db),
    _secret: str = Depends(_verify_secret),
):
    """
    n8n automation creates a note in PAI (e.g. saving a web-scraped article).
    Expected payload: { user_id, title, content, tags? }
    """
    user_id = payload.get("user_id")
    if not user_id:
        raise HTTPException(status_code=422, detail="user_id required")

    vs = VectorService()
    svc = NoteService(db, vs)
    note = await svc.create(
        user_id=int(user_id),
        data=NoteCreate(
            title=payload.get("title", "Automated note"),
            content=payload.get("content", ""),
            tags=payload.get("tags", []),
        ),
    )
    return {"created": True, "note_id": note.id, "title": note.title}


@router.post("/webhook/notify")
async def webhook_notify(
    payload: Dict[str, Any] = Body(...),
    _secret: str = Depends(_verify_secret),
):
    """
    Generic event notification from n8n (e.g. Slack alert received, email sent).
    Payload is logged and returned; extend this handler to push via WebSocket, etc.
    """
    import structlog
    log = structlog.get_logger()
    log.info("n8n notification received", event=payload.get("event"), data=payload)
    return {"received": True, "event": payload.get("event")}
