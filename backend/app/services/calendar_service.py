from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build

from app.models.models import User
from app.schemas.schemas import CalendarEventCreate, CalendarEventOut, CalendarEventUpdate


class CalendarService:
    def __init__(self, user: User):
        self.creds = Credentials(
            token=user.google_access_token,
            refresh_token=user.google_refresh_token,
            token_uri="https://oauth2.googleapis.com/token",
        )
        self.service = build("calendar", "v3", credentials=self.creds, cache_discovery=False)

    async def get_upcoming_events(self, max_results: int = 20) -> List[CalendarEventOut]:
        now = datetime.now(timezone.utc).isoformat()
        events_result = (
            self.service.events()
            .list(
                calendarId="primary",
                timeMin=now,
                maxResults=max_results,
                singleEvents=True,
                orderBy="startTime",
            )
            .execute()
        )
        return [self._parse_event(e) for e in events_result.get("items", [])]

    async def create_event(self, data: CalendarEventCreate) -> CalendarEventOut:
        event_body: Dict[str, Any] = {
            "summary": data.summary,
            "description": data.description,
            "start": {"dateTime": data.start, "timeZone": "UTC"},
            "end": {"dateTime": data.end, "timeZone": "UTC"},
        }
        if data.location:
            event_body["location"] = data.location
        if data.attendees:
            event_body["attendees"] = [{"email": e} for e in data.attendees]
        if data.reminder_minutes is not None:
            event_body["reminders"] = {
                "useDefault": False,
                "overrides": [{"method": "popup", "minutes": data.reminder_minutes}],
            }

        created = self.service.events().insert(calendarId="primary", body=event_body).execute()
        return self._parse_event(created)

    async def update_event(self, event_id: str, data: CalendarEventUpdate) -> CalendarEventOut:
        existing = self.service.events().get(calendarId="primary", eventId=event_id).execute()
        updates = data.model_dump(exclude_none=True)
        for key, value in updates.items():
            if key in ("start", "end"):
                existing[key] = {"dateTime": value, "timeZone": "UTC"}
            else:
                existing[key] = value
        updated = self.service.events().update(calendarId="primary", eventId=event_id, body=existing).execute()
        return self._parse_event(updated)

    async def delete_event(self, event_id: str) -> bool:
        self.service.events().delete(calendarId="primary", eventId=event_id).execute()
        return True

    def _parse_event(self, event: Dict[str, Any]) -> CalendarEventOut:
        start = event.get("start", {})
        end = event.get("end", {})
        return CalendarEventOut(
            id=event.get("id", ""),
            summary=event.get("summary", ""),
            description=event.get("description"),
            start=start.get("dateTime", start.get("date", "")),
            end=end.get("dateTime", end.get("date", "")),
            location=event.get("location"),
            attendees=[a["email"] for a in event.get("attendees", [])],
            html_link=event.get("htmlLink"),
        )
