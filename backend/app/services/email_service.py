import base64
import email as email_lib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import List

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

from app.models.models import EmailCategory, User
from app.schemas.schemas import EmailDraftOut, EmailDraftRequest, EmailSummary
from app.services.ai_service import AIService


class EmailService:
    def __init__(self, user: User, ai_service: AIService):
        self.creds = Credentials(
            token=user.google_access_token,
            refresh_token=user.google_refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
        )
        self.service = build("gmail", "v1", credentials=self.creds, cache_discovery=False)
        self.ai = ai_service

    async def draft_email(self, request: EmailDraftRequest) -> EmailDraftOut:
        """Use AI to draft a professional email from instructions."""
        prompt = (
            f"Draft a {request.tone} email.\n"
            f"Instruction: {request.instruction}\n"
            f"Recipients: {', '.join(request.to)}\n"
        )
        if request.context:
            prompt += f"Additional context: {request.context}\n"
        prompt += (
            "\nRespond with ONLY a JSON object with keys 'subject' and 'body'. "
            "No markdown, no extra text."
        )

        import json
        response = await self.ai.complete(prompt, json_mode=True)
        try:
            parsed = json.loads(response)
            subject = parsed.get("subject", request.subject or "")
            body = parsed.get("body", "")
        except Exception:
            subject = request.subject or "Draft"
            body = response

        # Save as Gmail draft
        draft_id = await self._save_draft(request.to, subject, body)

        return EmailDraftOut(to=request.to, subject=subject, body=body, draft_id=draft_id)

    async def _save_draft(self, to: List[str], subject: str, body: str) -> str:
        msg = MIMEMultipart()
        msg["to"] = ", ".join(to)
        msg["subject"] = subject
        msg.attach(MIMEText(body, "plain"))
        raw = base64.urlsafe_b64encode(msg.as_bytes()).decode()
        draft = self.service.users().drafts().create(
            userId="me", body={"message": {"raw": raw}}
        ).execute()
        return draft.get("id", "")

    async def get_inbox_summary(self, max_emails: int = 20) -> List[EmailSummary]:
        messages_result = self.service.users().messages().list(
            userId="me", labelIds=["INBOX"], maxResults=max_emails
        ).execute()

        summaries = []
        for msg_ref in messages_result.get("messages", []):
            msg = self.service.users().messages().get(
                userId="me", messageId=msg_ref["id"], format="full"
            ).execute()

            headers = {h["name"]: h["value"] for h in msg.get("payload", {}).get("headers", [])}
            snippet = msg.get("snippet", "")
            subject = headers.get("Subject", "(no subject)")
            from_email = headers.get("From", "")
            date = headers.get("Date", "")

            # AI categorize and summarize
            summary_text = await self.ai.complete(
                f"Summarize this email in one sentence and categorize it.\n"
                f"Subject: {subject}\nFrom: {from_email}\nSnippet: {snippet}\n"
                f"Categories: inbox, important, work, personal, spam\n"
                f"Respond with JSON: {{\"summary\": \"...\", \"category\": \"...\", \"priority\": \"high|medium|low\"}}",
                json_mode=True,
            )

            import json
            try:
                parsed = json.loads(summary_text)
                summary = parsed.get("summary", snippet[:100])
                category = EmailCategory(parsed.get("category", "inbox"))
                priority = parsed.get("priority", "medium")
            except Exception:
                summary = snippet[:100]
                category = EmailCategory.INBOX
                priority = "medium"

            summaries.append(
                EmailSummary(
                    id=msg_ref["id"],
                    subject=subject,
                    from_email=from_email,
                    date=date,
                    summary=summary,
                    category=category,
                    priority=priority,
                    snippet=snippet[:200],
                )
            )
        return summaries
