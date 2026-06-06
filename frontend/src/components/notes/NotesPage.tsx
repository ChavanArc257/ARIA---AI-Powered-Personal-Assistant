import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { FileText, Loader2, Plus, Search, Sparkles, Tag, Trash2, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { notesApi } from '@/services'
import type { Note, NoteCreate, NoteSearchResult } from '@/types'
import clsx from 'clsx'

function NoteEditor({
  note,
  onSave,
  onCancel,
}: {
  note?: Note
  onSave: (d: NoteCreate) => void
  onCancel: () => void
}) {
  const [title, setTitle] = useState(note?.title ?? '')
  const [content, setContent] = useState(note?.content ?? '')
  const [tagInput, setTagInput] = useState('')
  const [tags, setTags] = useState<string[]>(note?.tags ?? [])

  function addTag(e: React.KeyboardEvent) {
    if (e.key === 'Enter' && tagInput.trim()) {
      e.preventDefault()
      if (!tags.includes(tagInput.trim())) setTags([...tags, tagInput.trim()])
      setTagInput('')
    }
  }

  return (
    <div className="flex flex-col gap-4 h-full">
      <input
        className="input text-lg font-medium"
        placeholder="Note title…"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        autoFocus
      />
      <textarea
        className="input flex-1 resize-none font-mono text-sm leading-relaxed"
        placeholder="Write your note here… (Markdown supported)"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        style={{ minHeight: 200 }}
      />
      {/* Tags */}
      <div>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {tags.map((t) => (
            <span key={t} className="badge-blue flex items-center gap-1">
              <Tag className="w-2.5 h-2.5" />
              {t}
              <button onClick={() => setTags(tags.filter((x) => x !== t))} className="ml-0.5 hover:text-red-500">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
        <input
          className="input text-sm"
          placeholder="Add tag… (press Enter)"
          value={tagInput}
          onChange={(e) => setTagInput(e.target.value)}
          onKeyDown={addTag}
        />
      </div>
      <div className="flex justify-end gap-2">
        <button onClick={onCancel} className="btn-secondary">Cancel</button>
        <button
          onClick={() => { if (title && content) onSave({ title, content, tags }) }}
          className="btn-primary"
          disabled={!title || !content}
        >
          Save note
        </button>
      </div>
    </div>
  )
}

function NoteCard({ note, onSelect, onDelete }: { note: Note; onSelect: () => void; onDelete: () => void }) {
  return (
    <div
      onClick={onSelect}
      className="card p-4 cursor-pointer hover:border-brand-300 dark:hover:border-brand-700 transition-colors group"
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="font-medium text-sm text-gray-900 dark:text-white truncate">{note.title}</h3>
        <button
          onClick={(e) => { e.stopPropagation(); onDelete() }}
          className="shrink-0 opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
      <p className="text-xs text-gray-500 mt-1 line-clamp-2">{note.content}</p>
      <div className="flex items-center justify-between mt-3">
        <div className="flex flex-wrap gap-1">
          {note.tags.slice(0, 3).map((t) => <span key={t} className="badge-gray text-xs">{t}</span>)}
        </div>
        <span className="text-xs text-gray-400">{format(new Date(note.updated_at), 'MMM d')}</span>
      </div>
    </div>
  )
}

export default function NotesPage() {
  const qc = useQueryClient()
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list')
  const [editingNote, setEditingNote] = useState<Note | undefined>()
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<NoteSearchResult[] | null>(null)
  const [searching, setSearching] = useState(false)

  const { data: notes = [], isLoading } = useQuery({
    queryKey: ['notes'],
    queryFn: notesApi.list,
  })

  const createMutation = useMutation({
    mutationFn: notesApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notes'] }); toast.success('Note saved'); setMode('list') },
    onError: () => toast.error('Failed to save note'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => notesApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notes'] }); toast.success('Note updated'); setMode('list') },
    onError: () => toast.error('Failed to update note'),
  })

  const deleteMutation = useMutation({
    mutationFn: notesApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['notes'] }); toast.success('Note deleted') },
    onError: () => toast.error('Failed to delete note'),
  })

  async function handleSearch() {
    if (!searchQuery.trim()) { setSearchResults(null); return }
    setSearching(true)
    try {
      const results = await notesApi.search(searchQuery)
      setSearchResults(results)
    } catch {
      toast.error('Search failed')
    } finally {
      setSearching(false)
    }
  }

  const displayNotes = searchResults ? searchResults.map((r) => r.note) : notes

  if (mode === 'create' || mode === 'edit') {
    return (
      <div className="p-6 max-w-2xl mx-auto h-screen flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h1 className="page-title">{mode === 'create' ? 'New note' : 'Edit note'}</h1>
        </div>
        <div className="flex-1">
          <NoteEditor
            note={editingNote}
            onSave={(d) =>
              mode === 'create'
                ? createMutation.mutate(d)
                : updateMutation.mutate({ id: editingNote!.id, data: d })
            }
            onCancel={() => { setMode('list'); setEditingNote(undefined) }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="page-header">
        <h1 className="page-title">Notes</h1>
        <button onClick={() => setMode('create')} className="btn-primary">
          <Plus className="w-4 h-4" /> New note
        </button>
      </div>

      {/* Semantic search */}
      <div className="flex gap-2 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="input pl-9"
            placeholder="Search notes semantically… (AI-powered)"
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); if (!e.target.value) setSearchResults(null) }}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
          />
        </div>
        <button onClick={handleSearch} disabled={searching} className="btn-secondary">
          {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Sparkles className="w-4 h-4" /> Search</>}
        </button>
      </div>

      {searchResults && (
        <div className="flex items-center gap-2 mb-3 text-sm text-gray-500">
          <Sparkles className="w-4 h-4 text-brand-500" />
          {searchResults.length} semantic matches for "{searchQuery}"
          <button onClick={() => { setSearchResults(null); setSearchQuery('') }} className="ml-auto text-xs hover:underline">Clear</button>
        </div>
      )}

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
      ) : displayNotes.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>{searchResults ? 'No matching notes found' : 'No notes yet. Create your first one!'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayNotes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onSelect={() => { setEditingNote(note); setMode('edit') }}
              onDelete={() => deleteMutation.mutate(note.id)}
            />
          ))}
        </div>
      )}
    </div>
  )
}
