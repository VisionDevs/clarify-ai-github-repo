import {
  AlertTriangle,
  Check,
  Mic,
  MicOff,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { api } from '../api/client'
import type { ExtractedTaskDraft, NoteIngestResponse, NoteSourceType } from '../types'

interface NoteIngestModalProps {
  isOpen: boolean
  onClose: () => void
  onTasksCommitted: () => Promise<void>
}

const SAMPLE_NOTES: { label: string; type: NoteSourceType; title: string; text: string }[] = [
  {
    label: 'Messy Standup Transcript',
    type: 'voice_transcript',
    title: 'Engineering & Client Standup',
    text:
      'Thabo: The webhook retry queue is dropping events. I will patch the backoff logic and add unit tests tomorrow.\n' +
      'Sarah: Client Acme Corp needs the updated security deck before Friday. Also we agreed to freeze schema changes until Monday.\n' +
      'Vision: I will deploy the staging build today and share credentials with QA.',
  },
  {
    label: 'AI Edge-Case (Vague & Rhetorical)',
    type: 'brain_dump',
    title: 'Product Brainstorm & Edge Cases',
    text:
      'Imagine if we rewrote the entire backend in Assembly haha.\n' +
      '- Need to benchmark Gemini JSON extraction latency ASAP\n' +
      '- Prepare onboarding checklist for new developer by next Monday\n' +
      'Should we maybe buy an espresso machine someday?',
  },
]

export function NoteIngestModal({ isOpen, onClose, onTasksCommitted }: NoteIngestModalProps) {
  const [title, setTitle] = useState('')
  const [rawText, setRawText] = useState('')
  const [sourceType, setSourceType] = useState<NoteSourceType>('meeting')
  const [loading, setLoading] = useState(false)
  const [committing, setCommitting] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<NoteIngestResponse | null>(null)
  const [drafts, setDrafts] = useState<ExtractedTaskDraft[]>([])
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<unknown>(null)

  if (!isOpen) return null

  const handleVoiceToggle = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition

    if (!SpeechRec) {
      setError('Voice dictation is not supported in this browser. Please paste your transcript.')
      return
    }

    if (listening && recognitionRef.current) {
      ;(recognitionRef.current as { stop: () => void }).stop()
      setListening(false)
      return
    }

    const rec = new SpeechRec() as {
      continuous: boolean
      interimResults: boolean
      lang: string
      onresult: (e: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void
      onerror: () => void
      onend: () => void
      start: () => void
    }
    rec.continuous = true
    rec.interimResults = false
    rec.lang = 'en-ZA'
    rec.onresult = (event) => {
      let chunk = ''
      for (let i = 0; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          chunk += event.results[i][0].transcript + ' '
        }
      }
      if (chunk.trim()) {
        setRawText((prev) => (prev ? `${prev}\n${chunk.trim()}` : chunk.trim()))
      }
    }
    rec.onerror = () => setListening(false)
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    rec.start()
    setListening(true)
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const text = await file.text()
    setRawText(text)
    if (!title) setTitle(file.name.replace(/\.[^/.]+$/, ''))
  }

  const handleAnalyze = async () => {
    if (rawText.trim().length < 5) {
      setError('Please enter or dictate at least a few words of notes.')
      return
    }
    setError('')
    setLoading(true)
    try {
      const res = await api.ingestNote({
        title: title.trim() || undefined,
        raw_text: rawText,
        source_type: sourceType,
        auto_save_tasks: false,
      })
      setResult(res)
      setDrafts(res.extracted_tasks.map((t) => ({ ...t, selected: true })))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to parse notes')
    } finally {
      setLoading(false)
    }
  }

  const handleCommit = async () => {
    if (!result) return
    const selected = drafts.filter((d) => d.selected !== false)
    setCommitting(true)
    try {
      if (selected.length > 0) {
        await api.batchCommitTasks(result.note_id, selected)
      }
      await onTasksCommitted()
      setResult(null)
      setDrafts([])
      setTitle('')
      setRawText('')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to commit tasks')
    } finally {
      setCommitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                AI Note & Transcript Organiser
              </h2>
              <p className="text-xs text-slate-400">
                Paste messy notes, upload a `.txt`/`.md` file, or dictate via microphone
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {!result ? (
            <>
              {/* Sample pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-400">Try a sample:</span>
                {SAMPLE_NOTES.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setTitle(s.title)
                      setSourceType(s.type)
                      setRawText(s.text)
                    }}
                    className="text-xs px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-medium"
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Note title (optional — AI can infer)"
                  className="sm:col-span-2 text-sm px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
                />
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as NoteSourceType)}
                  className="text-sm px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
                >
                  <option value="meeting">Meeting Notes</option>
                  <option value="voice_transcript">Voice Transcript</option>
                  <option value="brain_dump">Brain Dump</option>
                </select>
              </div>

              <div className="relative">
                <textarea
                  rows={8}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="Paste unstructured meeting notes, WhatsApp/Slack threads, or voice transcripts here..."
                  className="w-full text-sm p-4 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400 resize-y"
                />
                <div className="flex items-center justify-between mt-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleVoiceToggle}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border transition ${
                        listening
                          ? 'bg-rose-50 text-rose-600 border-rose-200 animate-pulse'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                      {listening ? 'Stop Dictation' : 'Dictate Voice Note'}
                    </button>

                    <label className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg border bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload .txt/.md
                      <input
                        type="file"
                        accept=".txt,.md"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                  <span className="text-[11px] text-slate-400">{rawText.length} chars</span>
                </div>
              </div>
            </>
          ) : (
            /* Staging Review View */
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-indigo-50/60 border border-indigo-100">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-sm font-semibold text-slate-900">{result.title}</h3>
                  <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white text-indigo-600 border border-indigo-200">
                    {result.ai_provider === 'gemini' ? 'Gemini 2.5 Flash' : 'Smart Local NLP'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">{result.summary}</p>
                {result.decisions.length > 0 && (
                  <div className="mt-2 pt-2 border-t border-indigo-100">
                    <p className="text-[11px] font-semibold text-indigo-700 mb-1">
                      Key Decisions:
                    </p>
                    <ul className="list-disc list-inside text-xs text-slate-600 space-y-0.5">
                      {result.decisions.map((d, i) => (
                        <li key={i}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {result.validation_warnings.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                  <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    AI Validation Guardrails Triggered
                  </p>
                  {result.validation_warnings.map((w, i) => (
                    <p key={i} className="text-[11px] text-amber-700">
                      • {w}
                    </p>
                  ))}
                </div>
              )}

              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Review Extracted Action Items ({drafts.filter((d) => d.selected).length}/
                  {drafts.length} selected)
                </h4>
                <div className="space-y-2">
                  {drafts.map((t, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl border transition ${
                        t.selected
                          ? 'bg-white border-slate-200'
                          : 'bg-slate-50 border-slate-100 opacity-60'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <input
                          type="checkbox"
                          checked={t.selected !== false}
                          onChange={(e) =>
                            setDrafts((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, selected: e.target.checked } : item
                              )
                            )
                          }
                          className="mt-1 w-4 h-4 rounded border-slate-300 text-indigo-600"
                        />
                        <div className="flex-1 space-y-2">
                          <input
                            type="text"
                            value={t.title}
                            onChange={(e) =>
                              setDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, title: e.target.value } : item
                                )
                              )
                            }
                            className="w-full text-sm font-medium text-slate-800 bg-transparent border-b border-transparent focus:border-indigo-300 focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <input
                              type="text"
                              value={t.owner}
                              onChange={(e) =>
                                setDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, owner: e.target.value } : item
                                  )
                                )
                              }
                              className="w-28 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                              placeholder="Owner"
                            />
                            <input
                              type="date"
                              value={t.due_date || ''}
                              onChange={(e) =>
                                setDrafts((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? { ...item, due_date: e.target.value || null }
                                      : item
                                  )
                                )
                              }
                              className="px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                            />
                            {t.original_date_phrase && (
                              <span className="text-[11px] text-slate-400">
                                from "{t.original_date_phrase}" ({t.due_date_confidence})
                              </span>
                            )}
                            <span className="ml-auto text-[11px] font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600">
                              {t.project_suggestion} · Score {t.priority_score}
                            </span>
                          </div>
                          {t.source_quote && (
                            <p className="text-[11px] text-slate-400 italic">
                              Source: "{t.source_quote}"
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          {!result ? (
            <>
              <button
                onClick={onClose}
                className="text-sm text-slate-500 hover:text-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleAnalyze}
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-sm font-semibold shadow-sm hover:opacity-95 disabled:opacity-50"
              >
                <Sparkles className="w-4 h-4" />
                {loading ? 'Extracting Actions...' : 'Extract Summary & Tasks'}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setResult(null)}
                className="text-sm text-slate-500 hover:text-slate-700 font-medium"
              >
                ← Edit Raw Note
              </button>
              <button
                onClick={handleCommit}
                disabled={committing}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                <Check className="w-4 h-4" />
                {committing ? 'Saving...' : 'Commit Selected Tasks'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
