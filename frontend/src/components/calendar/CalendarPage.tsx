import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Calendar, Clock, ExternalLink, Loader2, MapPin, Plus, Trash2, Users, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { calendarApi } from '@/services'
import type { CalendarEvent, CalendarEventCreate } from '@/types'

function EventCard({ event, onDelete }: { event: CalendarEvent; onDelete: () => void }) {
  const start = parseISO(event.start)
  const end = parseISO(event.end)
  return (
    <div className="card p-4 hover:border-brand-300 dark:hover:border-brand-700 transition-colors group">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-sm text-gray-900 dark:text-white truncate">{event.summary}</h3>
          <div className="flex items-center gap-1.5 mt-1.5 text-xs text-gray-500">
            <Clock className="w-3 h-3 shrink-0" />
            <span>{format(start, 'EEE, MMM d · h:mm a')} — {format(end, 'h:mm a')}</span>
          </div>
          {event.location && (
            <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-500">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">{event.location}</span>
            </div>
          )}
          {event.attendees.length > 0 && (
            <div className="flex items-center gap-1.5 mt-1 text-xs text-gray-500">
              <Users className="w-3 h-3 shrink-0" />
              <span className="truncate">{event.attendees.slice(0, 3).join(', ')}{event.attendees.length > 3 && ` +${event.attendees.length - 3}`}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {event.html_link && (
            <a href={event.html_link} target="_blank" rel="noopener noreferrer"
              className="p-1 text-gray-300 hover:text-brand-500 transition-colors">
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button onClick={onDelete} className="p-1 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  )
}

function CreateEventModal({ onClose, onCreate }: { onClose: () => void; onCreate: (d: CalendarEventCreate) => void }) {
  const [form, setForm] = useState({
    summary: '', description: '', start: '', end: '',
    location: '', attendees: '', reminder_minutes: '',
  })

  function set(k: string, v: string) { setForm((f) => ({ ...f, [k]: v })) }

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const attendees = form.attendees ? form.attendees.split(',').map((a) => a.trim()).filter(Boolean) : []
    onCreate({
      summary: form.summary,
      description: form.description || undefined,
      start: new Date(form.start).toISOString(),
      end:   new Date(form.end).toISOString(),
      location: form.location || undefined,
      attendees,
      reminder_minutes: form.reminder_minutes ? parseInt(form.reminder_minutes) : undefined,
    })
    onClose()
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="card p-6 w-full max-w-md animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900 dark:text-white">New event</h2>
          <button onClick={onClose} className="btn-ghost p-1"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <label className="label">Title</label>
            <input className="input" value={form.summary} onChange={(e) => set('summary', e.target.value)} required autoFocus placeholder="Meeting title" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Start</label>
              <input className="input" type="datetime-local" value={form.start} onChange={(e) => set('start', e.target.value)} required />
            </div>
            <div>
              <label className="label">End</label>
              <input className="input" type="datetime-local" value={form.end} onChange={(e) => set('end', e.target.value)} required />
            </div>
          </div>
          <div>
            <label className="label">Location</label>
            <input className="input" value={form.location} onChange={(e) => set('location', e.target.value)} placeholder="Room / URL" />
          </div>
          <div>
            <label className="label">Attendees (comma-separated emails)</label>
            <input className="input" value={form.attendees} onChange={(e) => set('attendees', e.target.value)} placeholder="alice@example.com, bob@example.com" />
          </div>
          <div>
            <label className="label">Reminder (minutes before)</label>
            <input className="input" type="number" value={form.reminder_minutes} onChange={(e) => set('reminder_minutes', e.target.value)} placeholder="30" />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create event</button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function CalendarPage() {
  const qc = useQueryClient()
  const [showCreate, setShowCreate] = useState(false)

  const { data: events = [], isLoading, error } = useQuery({
    queryKey: ['calendar-events'],
    queryFn: () => calendarApi.events(),
    retry: false,
  })

  const createMutation = useMutation({
    mutationFn: calendarApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['calendar-events'] }); toast.success('Event created') },
    onError: () => toast.error('Failed to create event'),
  })

  const deleteMutation = useMutation({
    mutationFn: calendarApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['calendar-events'] }); toast.success('Event deleted') },
    onError: () => toast.error('Failed to delete event'),
  })

  const notConnected = (error as any)?.response?.status === 403

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="page-header">
        <h1 className="page-title">Calendar</h1>
        <button onClick={() => setShowCreate(true)} className="btn-primary" disabled={notConnected}>
          <Plus className="w-4 h-4" /> New event
        </button>
      </div>

      {notConnected && (
        <div className="card p-5 mb-6 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-200">Google Calendar not connected</p>
          <p className="text-sm text-amber-700 dark:text-amber-300 mt-1">Connect your Google account to see and manage calendar events.</p>
          <a href="/api/auth/google" className="btn-primary mt-3 inline-flex text-sm">Connect Google</a>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      ) : events.length === 0 && !notConnected ? (
        <div className="text-center py-16 text-gray-400">
          <Calendar className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No upcoming events</p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onDelete={() => deleteMutation.mutate(event.id)} />
          ))}
        </div>
      )}

      {showCreate && (
        <CreateEventModal
          onClose={() => setShowCreate(false)}
          onCreate={(d) => createMutation.mutate(d)}
        />
      )}
    </div>
  )
}