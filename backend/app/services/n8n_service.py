"""
n8n integration service.

Responsibilities:
- Trigger n8n workflows by ID via the n8n REST API
- List workflows available in n8n
- Fetch execution history
- Validate incoming webhook calls from n8n (shared secret)
"""

import hashlib
import hmac
from typing import Any, Dict, List, Optional

import httpx

from app.core.config import settings


class N8NService:
    """Client for the n8n REST API (v1)."""

    def __init__(self):
        self.base_url = settings.N8N_BASE_URL.rstrip("/")
        self.api_key = settings.N8N_API_KEY
        self._headers: Dict[str, str] = {"Content-Type": "application/json"}
        if self.api_key:
            self._headers["X-N8N-API-KEY"] = self.api_key

    # ── Workflows ─────────────────────────────────────────────────────────────

    async def list_workflows(self) -> List[Dict[str, Any]]:
        """Return all workflows defined in n8n."""
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(f"{self.base_url}/api/v1/workflows", headers=self._headers)
            r.raise_for_status()
            return r.json().get("data", [])

    async def get_workflow(self, workflow_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{self.base_url}/api/v1/workflows/{workflow_id}", headers=self._headers
            )
            r.raise_for_status()
            return r.json()

    async def activate_workflow(self, workflow_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.patch(
                f"{self.base_url}/api/v1/workflows/{workflow_id}/activate",
                headers=self._headers,
            )
            r.raise_for_status()
            return r.json()

    async def deactivate_workflow(self, workflow_id: str) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.patch(
                f"{self.base_url}/api/v1/workflows/{workflow_id}/deactivate",
                headers=self._headers,
            )
            r.raise_for_status()
            return r.json()

    # ── Executions ────────────────────────────────────────────────────────────

    async def list_executions(
        self,
        workflow_id: Optional[str] = None,
        limit: int = 20,
        status: Optional[str] = None,  # "success" | "error" | "waiting"
    ) -> List[Dict[str, Any]]:
        params: Dict[str, Any] = {"limit": limit, "includeData": False}
        if workflow_id:
            params["workflowId"] = workflow_id
        if status:
            params["status"] = status
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{self.base_url}/api/v1/executions",
                headers=self._headers,
                params=params,
            )
            r.raise_for_status()
            return r.json().get("data", [])

    async def get_execution(self, execution_id: int) -> Dict[str, Any]:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get(
                f"{self.base_url}/api/v1/executions/{execution_id}",
                headers=self._headers,
            )
            r.raise_for_status()
            return r.json()

    # ── Webhook trigger ───────────────────────────────────────────────────────

    async def trigger_webhook(
        self,
        webhook_path: str,
        payload: Dict[str, Any],
        method: str = "POST",
    ) -> Dict[str, Any]:
        """
        Call an n8n webhook node directly.
        webhook_path — the path configured in the Webhook node, e.g. "task-created"
        """
        url = f"{self.base_url}/webhook/{webhook_path}"
        async with httpx.AsyncClient(timeout=30.0) as client:
            if method.upper() == "GET":
                r = await client.get(url, params=payload, headers=self._headers)
            else:
                r = await client.post(url, json=payload, headers=self._headers)
            r.raise_for_status()
            try:
                return r.json()
            except Exception:
                return {"raw": r.text}

    # ── Webhook validation (incoming) ─────────────────────────────────────────

    @staticmethod
    def verify_webhook_secret(received_secret: str) -> bool:
        """Constant-time comparison of the shared webhook secret."""
        expected = settings.N8N_WEBHOOK_SECRET.encode()
        received = received_secret.encode()
        return hmac.compare_digest(expected, received)

    # ── Health ────────────────────────────────────────────────────────────────

    async def health(self) -> Dict[str, Any]:
        """Check if n8n is reachable."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                r = await client.get(f"{self.base_url}/healthz")
                return {"status": "ok", "code": r.status_code}
        except Exception as e:
            return {"status": "unreachable", "error": str(e)}
