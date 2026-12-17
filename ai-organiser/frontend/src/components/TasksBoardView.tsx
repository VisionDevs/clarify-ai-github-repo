import { Search, Trash2, User } from 'lucide-react'
import { useState } from 'react'
import type { Project, Task, TaskStatus } from '../types'

interface TasksBoardViewProps {
  tasks: Task[]
  projects: Project[]
  selectedProjectId: number | null
  initialOverdueOnly?: boolean
  onUpdateStatus: (task: Task, status: TaskStatus) => Promise<void>
  onDeleteTask: (taskId: number) => Promise<void>
}

export function TasksBoardView({
  tasks,
  projects,
  selectedProjectId,
  initialOverdueOnly = false,
  onUpdateStatus,
  onDeleteTask,
}: TasksBoardViewProps) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [overdueOnly, setOverdueOnly] = useState(initialOverdueOnly)

  const filtered = tasks.filter((t) => {
    if (selectedProjectId !== null && t.project_id !== selectedProjectId) return false
    if (statusFilter !== 'all' && t.status !== statusFilter) return false
    if (overdueOnly && !t.is_overdue) return false
    if (search.trim()) {
      const q = search.toLowerCase()
      const hay = `${t.title} ${t.description} ${t.owner} ${t.project_name || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const activeProject = projects.find((p) => p.id === selectedProjectId)

  return (
    <div className="px-7 pb-10 space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {activeProject ? `${activeProject.name} — Tasks` : 'All Extracted Tasks'}
          </h2>
          <p className="text-xs text-slate-400">{filtered.length} task(s) shown</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks or owners..."
              className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs px-3 py-1.5 rounded-xl border border-slate-200 bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <button
            onClick={() => setOverdueOnly((v) => !v)}
            className={`text-xs px-3 py-1.5 rounded-xl border font-medium transition ${
              overdueOnly
                ? 'bg-rose-50 text-rose-600 border-rose-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            Overdue Only
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200/70 shadow-sm overflow-hidden">
        <div className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-10">
              No tasks match your current filters.
            </p>
          ) : (
            filtered.map((task) => (
              <div
                key={task.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 hover:bg-slate-50/60 transition"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p
                      className={`text-sm font-semibold ${
                        task.status === 'completed'
                          ? 'line-through text-slate-400'
                          : 'text-slate-800'
                      }`}
                    >
                      {task.title}
                    </p>
                    {task.is_overdue && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-600">
                        OVERDUE
                      </span>
                    )}
                  </div>
                  {task.description && (
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {task.description}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <User className="w-3 h-3" /> {task.owner}
                    </span>
                    {task.project_name && (
                      <span className="inline-flex items-center gap-1">
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: task.project_color || '#6366F1' }}
                        />
                        {task.project_name}
                      </span>
                    )}
                    {task.due_date && <span>Due: {task.due_date}</span>}
                    <span>Score: {task.priority_score}/100</span>
                    {task.note_title && <span className="italic">From: {task.note_title}</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <select
                    value={task.status}
                    onChange={(e) => onUpdateStatus(task, e.target.value as TaskStatus)}
                    className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700"
                  >
                    <option value="todo">To Do</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                  <button
                    onClick={() => onDeleteTask(task.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition"
                    title="Delete task"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
