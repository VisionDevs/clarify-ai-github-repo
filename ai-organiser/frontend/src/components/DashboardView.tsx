import {
  AlertCircle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderPlus,
  Plus,
  Sparkles,
  User,
} from 'lucide-react'
import { useState } from 'react'
import type { DailyScheduleResponse, Project, Task, TaskStatus } from '../types'

interface DashboardViewProps {
  tasks: Task[]
  projects: Project[]
  schedule: DailyScheduleResponse | null
  loadingSchedule: boolean
  onToggleTaskStatus: (task: Task) => Promise<void>
  onQuickCreateTask: (title: string) => Promise<void>
  onOpenIngest: () => void
  onGenerateSchedule: () => Promise<void>
  onSelectProject: (projectId: number) => void
}

const PRIORITY_BADGE: Record<string, string> = {
  urgent: 'bg-rose-50 text-rose-600 border-rose-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  medium: 'bg-indigo-50 text-indigo-600 border-indigo-200',
  low: 'bg-slate-100 text-slate-600 border-slate-200',
}

export function DashboardView({
  tasks,
  projects,
  schedule,
  loadingSchedule,
  onToggleTaskStatus,
  onQuickCreateTask,
  onOpenIngest,
  onGenerateSchedule,
  onSelectProject,
}: DashboardViewProps) {
  const [openGroups, setOpenGroups] = useState<Record<TaskStatus, boolean>>({
    in_progress: true,
    todo: true,
    completed: false,
  })
  const [quickTitle, setQuickTitle] = useState('')

  const grouped: Record<TaskStatus, Task[]> = {
    in_progress: tasks.filter((t) => t.status === 'in_progress'),
    todo: tasks.filter((t) => t.status === 'todo'),
    completed: tasks.filter((t) => t.status === 'completed'),
  }

  const overdueTasks = tasks.filter((t) => t.is_overdue)

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!quickTitle.trim()) return
    await onQuickCreateTask(quickTitle.trim())
    setQuickTitle('')
  }

  const formatDue = (task: Task) => {
    if (!task.due_date) return 'No date'
    const today = new Date().toISOString().slice(0, 10)
    if (task.due_date === today) return 'Today'
    if (task.is_overdue) return `Overdue (${task.due_date})`
    return task.due_date
  }

  return (
    <div className="px-7 pb-10 grid grid-cols-1 xl:grid-cols-12 gap-5">
      {/* Left 7 cols: My Tasks + My Goals */}
      <div className="xl:col-span-7 space-y-5">
        {/* My Tasks Bento Card */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-indigo-500" />
              <h2 className="text-base font-semibold text-slate-900">My Tasks</h2>
              <span className="text-xs text-slate-400 font-medium">
                ({tasks.filter((t) => t.status !== 'completed').length} open)
              </span>
            </div>
            <button
              onClick={onOpenIngest}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-700 flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" /> Extract from Notes
            </button>
          </div>

          <div className="space-y-3">
            {(
              [
                { key: 'in_progress', label: 'IN PROGRESS', pill: 'bg-cyan-100 text-cyan-700' },
                { key: 'todo', label: 'TO DO', pill: 'bg-indigo-100 text-indigo-700' },
                { key: 'completed', label: 'COMPLETED', pill: 'bg-emerald-100 text-emerald-700' },
              ] as const
            ).map((grp) => {
              const items = grouped[grp.key]
              const isOpen = openGroups[grp.key]
              return (
                <div key={grp.key} className="border border-slate-100 rounded-xl overflow-hidden">
                  <button
                    onClick={() =>
                      setOpenGroups((prev) => ({ ...prev, [grp.key]: !prev[grp.key] }))
                    }
                    className="w-full flex items-center justify-between px-3.5 py-2 bg-slate-50/80 hover:bg-slate-100/70 transition"
                  >
                    <div className="flex items-center gap-2">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      )}
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${grp.pill}`}
                      >
                        {grp.label}
                      </span>
                      <span className="text-xs text-slate-400">{items.length} tasks</span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="divide-y divide-slate-100">
                      {items.length === 0 ? (
                        <p className="text-xs text-slate-400 px-4 py-3">
                          No tasks in this section.
                        </p>
                      ) : (
                        items.slice(0, 6).map((task) => (
                          <div
                            key={task.id}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-slate-50/70 transition"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={task.status === 'completed'}
                                onChange={() => onToggleTaskStatus(task)}
                                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <p
                                  className={`text-sm font-medium truncate ${
                                    task.status === 'completed'
                                      ? 'line-through text-slate-400'
                                      : 'text-slate-800'
                                  }`}
                                >
                                  {task.title}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                                  <span className="inline-flex items-center gap-1">
                                    <User className="w-3 h-3" /> {task.owner}
                                  </span>
                                  {task.project_name && (
                                    <span className="inline-flex items-center gap-1">
                                      <span
                                        className="w-1.5 h-1.5 rounded-full"
                                        style={{ backgroundColor: task.project_color || '#6366F1' }}
                                      />
                                      {task.project_name}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-[11px] font-medium px-2 py-0.5 rounded-full border capitalize ${
                                  PRIORITY_BADGE[task.priority]
                                }`}
                              >
                                {task.priority}
                              </span>
                              <span
                                className={`text-[11px] font-medium ${
                                  task.is_overdue ? 'text-rose-600 font-semibold' : 'text-slate-500'
                                }`}
                              >
                                {formatDue(task)}
                              </span>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>

          {/* Inline quick add */}
          <form onSubmit={handleQuickAdd} className="mt-3 flex items-center gap-2">
            <Plus className="w-4 h-4 text-slate-400 ml-1" />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Add a quick task..."
              className="flex-1 text-sm py-1.5 px-2 rounded-lg focus:outline-none focus:bg-slate-50 text-slate-700 placeholder:text-slate-400"
            />
            {quickTitle.trim() && (
              <button
                type="submit"
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-indigo-500 text-white"
              >
                Add
              </button>
            )}
          </form>
        </section>

        {/* Project Progress / Goals Card */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Project Progress</h2>
          <div className="space-y-3">
            {projects.slice(0, 4).map((p) => {
              const pct =
                p.total_tasks > 0 ? Math.round((p.completed_tasks / p.total_tasks) * 100) : 0
              return (
                <div key={p.id} className="flex items-center gap-4">
                  <div className="w-44 shrink-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {p.completed_tasks}/{p.total_tasks} completed
                    </p>
                  </div>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{ width: `${pct}%`, backgroundColor: p.color }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-slate-600 w-10 text-right">
                    {pct}%
                  </span>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      {/* Right 5 cols: Projects + AI Daily Schedule + Overdue Reminders */}
      <div className="xl:col-span-5 space-y-5">
        {/* Projects Grid Card */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-base font-semibold text-slate-900">Projects</h2>
            <span className="text-xs text-slate-400">{projects.length} active</span>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {projects.slice(0, 4).map((p) => (
              <button
                key={p.id}
                onClick={() => onSelectProject(p.id)}
                className="text-left p-3 rounded-xl border border-slate-100 hover:border-indigo-200 hover:bg-indigo-50/30 transition"
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-3 h-3 rounded-md shrink-0"
                    style={{ backgroundColor: p.color }}
                  />
                  <span className="text-sm font-semibold text-slate-800 truncate">{p.name}</span>
                </div>
                <p className="text-[11px] text-slate-400">
                  {p.total_tasks} tasks · {p.overdue_tasks} overdue
                </p>
              </button>
            ))}
            {projects.length === 0 && (
              <div className="col-span-2 text-xs text-slate-400 flex items-center gap-2 py-4">
                <FolderPlus className="w-4 h-4" /> Create a project in the sidebar.
              </div>
            )}
          </div>
        </section>

        {/* AI Daily Schedule Preview Card */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-indigo-500" />
              <h2 className="text-base font-semibold text-slate-900">AI Daily Schedule</h2>
            </div>
            <button
              onClick={onGenerateSchedule}
              disabled={loadingSchedule}
              className="text-xs font-medium px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 transition disabled:opacity-50"
            >
              {loadingSchedule ? 'Planning...' : 'Refresh Plan'}
            </button>
          </div>

          {schedule ? (
            <div className="space-y-2">
              <p className="text-xs text-slate-500 mb-2">{schedule.strategy_summary}</p>
              {schedule.blocks.slice(0, 4).map((b, i) => (
                <div
                  key={i}
                  className={`flex items-start gap-3 p-2.5 rounded-xl border ${
                    b.category === 'break'
                      ? 'bg-slate-50 border-slate-100'
                      : 'bg-indigo-50/40 border-indigo-100'
                  }`}
                >
                  <span className="text-[11px] font-semibold text-indigo-600 whitespace-nowrap mt-0.5">
                    {b.start_time}–{b.end_time}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">{b.title}</p>
                    <p className="text-[11px] text-slate-400 truncate">{b.rationale}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Click "Refresh Plan" to generate an AI time-blocked schedule from your open tasks.
            </p>
          )}
        </section>

        {/* Overdue & Reminders Card */}
        <section className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-5">
          <div className="flex items-center gap-2 mb-3">
            <AlertCircle className="w-4 h-4 text-rose-500" />
            <h2 className="text-base font-semibold text-slate-900">Overdue & Attention</h2>
          </div>
          {overdueTasks.length === 0 ? (
            <p className="text-xs text-emerald-600 font-medium">
              All caught up — zero overdue tasks!
            </p>
          ) : (
            <div className="space-y-2">
              {overdueTasks.slice(0, 4).map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between p-2.5 rounded-xl bg-rose-50/60 border border-rose-100"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 truncate">{t.title}</p>
                    <p className="text-[11px] text-rose-600 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> Due {t.due_date} · {t.owner}
                    </p>
                  </div>
                  <button
                    onClick={() => onToggleTaskStatus(t)}
                    className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
                  >
                    Done
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
