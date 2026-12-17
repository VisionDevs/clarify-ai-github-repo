import { AlertTriangle, Calendar, Cpu, MessageSquare, Sparkles } from 'lucide-react'

interface HeaderProps {
  aiMode: 'gemini' | 'local_fallback'
  hasCustomKey: boolean
  overdueCount: number
  onOpenIngest: () => void
  onOpenSchedule: () => void
  onFilterOverdue: () => void
  onOpenAssistant: () => void
  onOpenSettings: () => void
}

export function Header({
  aiMode,
  hasCustomKey,
  overdueCount,
  onOpenIngest,
  onOpenSchedule,
  onFilterOverdue,
  onOpenAssistant,
  onOpenSettings,
}: HeaderProps) {
  const todayLabel = new Date().toLocaleDateString('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const usingGemini = aiMode === 'gemini' || hasCustomKey

  return (
    <header className="px-7 pt-6 pb-4 flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-400">{todayLabel}</p>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight mt-0.5">
            Hello, Vision
          </h1>
        </div>

        <button
          onClick={onOpenSettings}
          className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium border transition ${
            usingGemini
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-indigo-50 text-indigo-700 border-indigo-200'
          }`}
          title="Click to configure Gemini API key"
        >
          <Cpu className="w-3.5 h-3.5" />
          {usingGemini ? 'Gemini 2.5 Flash Active' : 'Smart Local NLP (Demo Mode)'}
        </button>
      </div>

      {/* Quick AI Action Pills (Prodify style) */}
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="text-lg font-medium bg-gradient-to-r from-indigo-500 to-violet-500 bg-clip-text text-transparent mr-1">
          How can I help you today?
        </span>

        <button
          onClick={onOpenIngest}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold text-white bg-gradient-to-r from-indigo-500 to-violet-500 shadow-sm hover:opacity-95 transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          Parse Notes
        </button>

        <button
          onClick={onOpenSchedule}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/80 shadow-xs hover:bg-slate-50 transition"
        >
          <Calendar className="w-3.5 h-3.5 text-indigo-500" />
          Plan My Day
        </button>

        <button
          onClick={onFilterOverdue}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/80 shadow-xs hover:bg-slate-50 transition"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-rose-500" />
          Overdue Triage {overdueCount > 0 ? `(${overdueCount})` : ''}
        </button>

        <button
          onClick={onOpenAssistant}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium text-slate-700 bg-white border border-slate-200/80 shadow-xs hover:bg-slate-50 transition"
        >
          <MessageSquare className="w-3.5 h-3.5 text-violet-500" />
          Ask Notes AI
        </button>
      </div>
    </header>
  )
}
