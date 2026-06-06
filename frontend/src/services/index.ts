import api from './api'
import type {
  CalendarEvent, CalendarEventCreate,
  ChatResponse,
  DailySummary, EmailDraftOut, EmailDraftRequest, EmailSummary,
  Note, NoteCreate, NoteSearchResult, NoteUpdate,
  SearchResponse,
  Task, TaskCreate, TaskUpdate,
} from '@/types'

// ── Tasks ─────────────────────────────────────────────────────────────────────
export const tasksApi = {
  list: (params?: { status?: string; priority?: string }) =>
    api.get<Task[]>('/tasks/', { params }).then((r) => r.data),

  create: (data: TaskCreate) =>
    api.post<Task>('/tasks/', data).then((r) => r.data),

  get: (id: number) =>
    api.get<Task>(`/tasks/${id}`).then((r) => r.data),

  update: (id: number, data: TaskUpdate) =>
    api.patch<Task>(`/tasks/${id}`, data).then((r) => r.data),

  delete: (id: number) =>
    api.delete(`/tasks/${id}`),

  summary: () =>
    api.get<DailySummary>('/tasks/summary').then((r) => r.data),
}

// ── Notes ─────────────────────────────────────────────────────────────────────
export const notesApi = {
  list: () =>
    api.get<Note[]>('/notes/').then((r) => r.data),

  create: (data: NoteCreate) =>
    api.post<Note>('/notes/', data).then((r) => r.data),

  get: (id: number) =>
    api.get<Note>(`/notes/${id}`).then((r) => r.data),

  update: (id: number, data: NoteUpdate) =>
    api.patch<Note>(`/notes/${id}`, data).then((r) => r.data),

  delete: (id: number) =>
    api.delete(`/notes/${id}`),

  search: (q: string, limit = 5) =>
    api.get<NoteSearchResult[]>('/notes/search', { params: { q, limit } }).then((r) => r.data),
}

// ── Calendar ──────────────────────────────────────────────────────────────────
export const calendarApi = {
  events: (max_results = 20) =>
    api.get<CalendarEvent[]>('/calendar/events', { params: { max_results } }).then((r) => r.data),

  create: (data: CalendarEventCreate) =>
    api.post<CalendarEvent>('/calendar/events', data).then((r) => r.data),

  update: (id: string, data: Partial<CalendarEventCreate>) =>
    api.patch<CalendarEvent>(`/calendar/events/${id}`, data).then((r) => r.data),

  delete: (id: string) =>
    api.delete(`/calendar/events/${id}`),
}

// ── Email ─────────────────────────────────────────────────────────────────────
export const emailApi = {
  inbox: (max_emails = 20) =>
    api.get<EmailSummary[]>('/email/inbox', { params: { max_emails } }).then((r) => r.data),

  draft: (data: EmailDraftRequest) =>
    api.post<EmailDraftOut>('/email/draft', data).then((r) => r.data),
}

// ── Chat ──────────────────────────────────────────────────────────────────────
export const chatApi = {
  send: (message: string, conversation_id?: number) =>
    api.post<ChatResponse>('/chat/', { message, conversation_id }).then((r) => r.data),
}

// ── Search ────────────────────────────────────────────────────────────────────
export const searchApi = {
  search: (query: string, max_results = 5) =>
    api.post<SearchResponse>('/search/', { query, max_results }).then((r) => r.data),
}

// ── n8n Automations ───────────────────────────────────────────────────────────
export const n8nApi = {
  health: () =>
    api.get<import('@/types').N8NHealth>('/n8n/health').then((r) => r.data),

  listWorkflows: () =>
    api.get<import('@/types').N8NWorkflow[]>('/n8n/workflows').then((r) => r.data),

  triggerWorkflow: (workflowId: string, webhookPath: string, payload: Record<string, unknown> = {}) =>
    api.post(`/n8n/workflows/${workflowId}/trigger`, payload, {
      params: { webhook_path: webhookPath },
    }).then((r) => r.data),

  activateWorkflow: (id: string) =>
    api.post(`/n8n/workflows/${id}/activate`).then((r) => r.data),

  deactivateWorkflow: (id: string) =>
    api.post(`/n8n/workflows/${id}/deactivate`).then((r) => r.data),

  listExecutions: (workflowId?: string, limit = 20) =>
    api.get<import('@/types').N8NExecution[]>('/n8n/executions', {
      params: { workflow_id: workflowId, limit },
    }).then((r) => r.data),
}
