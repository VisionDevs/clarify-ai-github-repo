import { ChevronDown, ChevronUp, FileText, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import type { NoteDetail, NoteSummary } from '../types'

interface NotesHistoryViewProps {
  notes: NoteSummary[]
  onDeleteNote: (noteId: number) => Promise<void>
}

export function NotesHistoryView({ notes, onDeleteNote }: NotesHistoryViewProps) {
  const [query, setQuery] = useState('')
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<NoteDetail | null>(null)

  const filtered = notes.filter((n) => {
    if (!query.trim()) return true
    const q = query.toLowerCase()
    return n.title.toLowerCase().includes(q) || n.summary.toLowerCase().includes(q)
  })

  const toggleExpand = async (id: number) => {
    if (expandedId === id) {
      setExpandedId(null)
      setDetail(null)
      return
    }
    setExpandedId(id)
    const d = await api.getNote(id)
    setDetail(d)
  }

  return (
    <div className="px-7 pb-10 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Notes & Transcripts History</h2>
          <p className="text-xs text-slate-400">
            Searchable archive of parsed notes, AI summaries, and extracted action items
          </p>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes..."
            className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
          />
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((note) => {
          const isOpen = expandedId === note.id
          return (
            <div
              key={note.id}
              className="bg-white rounded-2xl border border-slate-200/70 shadow-sm overflow-hidden"
            >
              <div className="p-4 flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
                    <h3 className="text-sm font-semibold text-slate-900">{note.title}</h3>
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 capitalize">
                      {note.source_type.replace('_', ' ')}
                    </span>
                    <span className="text-[11px] text-slate-400">{note.reference_date}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{note.summary}</p>
                  <p className="text-[11px] text-indigo-600 font-medium mt-2">
                    {note.completed_count}/{note.task_count} tasks completed · Parsed via{' '}
                    {note.ai_provider === 'gemini' ? 'Gemini 2.5 Flash' : 'Smart Local NLP'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => toggleExpand(note.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700"
                  >
                    {isOpen ? (
                      <>
                        Hide <ChevronUp className="w-3.5 h-3.5" />
                      </>
                    ) : (
                      <>
                        Inspect <ChevronDown className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                  <button
                    onClick={() => onDeleteNote(note.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {isOpen && detail && detail.id === note.id && (
                <div className="px-4 pb-4 pt-2 border-t border-slate-100 bg-slate-50/50 space-y-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Original Raw Text
                    </p>
                    <pre className="text-xs text-slate-700 whitespace-pre-wrap font-sans bg-white p-3 rounded-xl border border-slate-200/70">
                      {detail.raw_text}
                    </pre>
                  </div>
                  {detail.tasks.length > 0 && (
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                        Linked Tasks ({detail.tasks.length})
                      </p>
                      <div className="space-y-1">
                        {detail.tasks.map((t) => (
                          <div
                            key={t.id}
                            className="text-xs flex items-center justify-between bg-white px-3 py-2 rounded-lg border border-slate-100"
                          >
                            <span className="font-medium text-slate-800">{t.title}</span>
                            <span className="text-slate-400">
                              {t.owner} · {t.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
