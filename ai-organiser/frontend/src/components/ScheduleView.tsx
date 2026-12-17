import { CalendarClock, RefreshCw, Sparkles } from 'lucide-react'
import type { DailyScheduleResponse } from '../types'

interface ScheduleViewProps {
  schedule: DailyScheduleResponse | null
  loading: boolean
  onRefresh: () => Promise<void>
}

const CAT_STYLES: Record<string, string> = {
  deep_work: 'bg-indigo-50 border-indigo-200 text-indigo-700',
  follow_up: 'bg-cyan-50 border-cyan-200 text-cyan-700',
  quick_win: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  break: 'bg-slate-50 border-slate-200 text-slate-600',
}

export function ScheduleView({ schedule, loading, onRefresh }: ScheduleViewProps) {
  return (
    <div className="px-7 pb-10 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
            <CalendarClock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">AI Daily Schedule Planner</h2>
            <p className="text-xs text-slate-400">
              Time-blocked plan prioritised by urgency, due dates, and estimated effort
            </p>
          </div>
        </div>

        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-xs font-semibold shadow-sm hover:opacity-95 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          {loading ? 'Generating...' : 'Regenerate Schedule'}
        </button>
      </div>

      {schedule && (
        <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-700 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              {schedule.strategy_summary}
            </p>
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {schedule.target_date}
            </span>
          </div>

          <div className="space-y-2.5">
            {schedule.blocks.map((block, i) => (
              <div
                key={i}
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                  CAT_STYLES[block.category] || CAT_STYLES.deep_work
                }`}
              >
                <div className="flex items-center gap-4">
                  <span className="text-xs font-bold tracking-tight w-24 shrink-0">
                    {block.start_time} – {block.end_time}
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{block.title}</p>
                    <p className="text-xs opacity-80">{block.rationale}</p>
                  </div>
                </div>
                <span className="text-[11px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/80">
                  {block.category.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
