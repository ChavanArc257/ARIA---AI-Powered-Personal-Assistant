import { useState } from 'react'
import { ExternalLink, Loader2, Search, Sparkles } from 'lucide-react'
import toast from 'react-hot-toast'
import { searchApi } from '@/services'
import type { SearchResponse } from '@/types'
import ReactMarkdown from 'react-markdown'

export default function SearchPage() {
  const [query, setQuery] = useState('')
  const [result, setResult] = useState<SearchResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [history, setHistory] = useState<string[]>([])

  async function doSearch(q?: string) {
    const searchQ = q ?? query
    if (!searchQ.trim()) return
    setLoading(true)
    setResult(null)
    try {
      const res = await searchApi.search(searchQ)
      setResult(res)
      setHistory((h) => [searchQ, ...h.filter((x) => x !== searchQ)].slice(0, 6))
    } catch {
      toast.error('Search failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="page-title mb-4">Web Search</h1>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              className="input pl-9 text-base"
              placeholder="Search the web…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && doSearch()}
              autoFocus
            />
          </div>
          <button onClick={() => doSearch()} disabled={loading || !query.trim()} className="btn-primary">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Search
          </button>
        </div>

        {/* Search history */}
        {history.length > 0 && !result && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {history.map((h) => (
              <button
                key={h}
                onClick={() => { setQuery(h); doSearch(h) }}
                className="badge-gray cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors text-sm px-2.5 py-1"
              >
                {h}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-3 text-gray-500 py-8">
          <Loader2 className="w-5 h-5 animate-spin" />
          <span>Searching and summarizing…</span>
        </div>
      )}

      {result && (
        <div className="space-y-6 animate-fade-in">
          {/* AI Summary */}
          <div className="card p-5">
            <p className="text-xs font-medium text-brand-600 dark:text-brand-400 flex items-center gap-1.5 mb-3">
              <Sparkles className="w-3.5 h-3.5" /> AI Summary
            </p>
            <ReactMarkdown className="prose prose-sm dark:prose-invert max-w-none">
              {result.summary}
            </ReactMarkdown>
          </div>

          {/* Source results */}
          <div>
            <h2 className="text-sm font-medium text-gray-500 dark:text-gray-400 mb-3 uppercase tracking-wider">Sources</h2>
            <div className="space-y-3">
              {result.results.map((r, i) => (
                <a
                  key={i}
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="card p-4 flex gap-3 hover:border-brand-300 dark:hover:border-brand-700 transition-colors group block"
                >
                  <span className="shrink-0 w-5 h-5 rounded-full bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 text-xs font-medium flex items-center justify-center">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-brand-600 dark:text-brand-400 group-hover:underline truncate flex items-center gap-1">
                      {r.title}
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-0 group-hover:opacity-100" />
                    </p>
                    <p className="text-xs text-gray-400 truncate mt-0.5">{r.url}</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400 mt-1 line-clamp-2">{r.snippet}</p>
                    {r.published_date && (
                      <p className="text-xs text-gray-400 mt-1">{r.published_date}</p>
                    )}
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* Follow-up */}
          <div className="card p-4">
            <p className="text-xs text-gray-500 mb-2">Ask a follow-up</p>
            <div className="flex gap-2">
              <input
                className="input flex-1 text-sm"
                placeholder={`Follow up on "${result.query}"…`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setQuery(e.currentTarget.value)
                    doSearch(e.currentTarget.value)
                    e.currentTarget.value = ''
                  }
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
