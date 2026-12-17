import { FileText, Send, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { api } from '../api/client'
import type { NoteCitation } from '../types'

interface AiAssistantDrawerProps {
  isOpen: boolean
  onClose: () => void
}

interface ChatTurn {
  role: 'user' | 'assistant'
  text: string
  citations?: NoteCitation[]
}

const SUGGESTED_QUESTIONS = [
  'What is Thabo working on?',
  'Which tasks are overdue right now?',
  'What did we decide about UI changes?',
]

export function AiAssistantDrawer({ isOpen, onClose }: AiAssistantDrawerProps) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Ask me anything about your past meeting notes, decisions, owners, or overdue tasks.',
    },
  ])

  if (!isOpen) return null

  const ask = async (q: string) => {
    if (!q.trim() || loading) return
    const question = q.trim()
    setInput('')
    setTurns((prev) => [...prev, { role: 'user', text: question }])
    setLoading(true)
    try {
      const res = await api.askNotes(question)
      setTurns((prev) => [
        ...prev,
        { role: 'assistant', text: res.answer, citations: res.citations },
      ])
    } catch {
      setTurns((prev) => [
        ...prev,
        { role: 'assistant', text: 'Sorry, I could not query your notes right now.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full max-w-md bg-white shadow-2xl border-l border-slate-200 flex flex-col">
      <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 text-white flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Ask Notes AI</h3>
            <p className="text-[11px] text-slate-400">Grounded Q&A across all notes & tasks</p>
          </div>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              onClick={() => ask(q)}
              className="text-[11px] px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-medium"
            >
              {q}
            </button>
          ))}
        </div>

        {turns.map((t, i) => (
          <div
            key={i}
            className={`p-3 rounded-2xl text-xs leading-relaxed ${
              t.role === 'user'
                ? 'bg-indigo-500 text-white ml-8'
                : 'bg-slate-50 text-slate-700 border border-slate-100 mr-4'
            }`}
          >
            <p className="whitespace-pre-wrap">{t.text}</p>
            {t.citations && t.citations.length > 0 && (
              <div className="mt-2 pt-2 border-t border-slate-200/70 space-y-1">
                <p className="text-[10px] font-semibold uppercase text-slate-400">Sources</p>
                {t.citations.map((c) => (
                  <div key={c.note_id} className="flex items-center gap-1.5 text-[11px] text-indigo-600">
                    <FileText className="w-3 h-3 shrink-0" />
                    <span className="truncate font-medium">{c.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
        {loading && <p className="text-xs text-slate-400 px-2">Searching notes & tasks...</p>}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          ask(input)
        }}
        className="p-4 border-t border-slate-100 flex items-center gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about a meeting, owner, or deadline..."
          className="flex-1 text-xs px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
        />
        <button
          type="submit"
          disabled={loading}
          className="p-2.5 rounded-xl bg-indigo-500 text-white hover:bg-indigo-600 disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}
