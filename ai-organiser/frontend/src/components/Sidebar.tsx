import {
  CalendarClock,
  CheckSquare,
  FileText,
  Home,
  Plus,
  Settings,
  Sparkles,
} from 'lucide-react'
import { useState } from 'react'
import type { Project } from '../types'

export type NavTab = 'home' | 'tasks' | 'notes' | 'schedule'

interface SidebarProps {
  activeTab: NavTab
  onSelectTab: (tab: NavTab) => void
  projects: Project[]
  selectedProjectId: number | null
  onSelectProject: (projectId: number | null) => void
  onCreateProject: (name: string, color: string) => Promise<void>
  onOpenIngest: () => void
  onOpenSettings: () => void
  overdueCount: number
}

const PRESET_COLORS = ['#8B5CF6', '#06B6D4', '#3B82F6', '#10B981', '#F59E0B', '#EC4899']

export function Sidebar({
  activeTab,
  onSelectTab,
  projects,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
  onOpenIngest,
  onOpenSettings,
  overdueCount,
}: SidebarProps) {
  const [addingProject, setAddingProject] = useState(false)
  const [newName, setNewName] = useState('')
  const [newColor, setNewColor] = useState(PRESET_COLORS[0])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    await onCreateProject(newName.trim(), newColor)
    setNewName('')
    setAddingProject(false)
  }

  const navItems: { id: NavTab; label: string; icon: typeof Home; badge?: number }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'tasks', label: 'My Tasks', icon: CheckSquare, badge: overdueCount || undefined },
    { id: 'notes', label: 'Notes History', icon: FileText },
    { id: 'schedule', label: 'Daily Schedule', icon: CalendarClock },
  ]

  return (
    <aside className="w-64 shrink-0 bg-white/90 backdrop-blur border-r border-slate-200/70 flex flex-col justify-between p-4 select-none">
      <div>
        {/* Brand & User */}
        <div className="flex items-center gap-3 px-2 py-2 mb-5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center text-white font-bold shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">Clarify AI</p>
            <p className="text-[11px] text-slate-400 truncate">VisionDevs Workspace</p>
          </div>
        </div>

        {/* Primary CTA */}
        <button
          onClick={onOpenIngest}
          className="w-full mb-5 flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-sm font-medium shadow-sm hover:opacity-95 transition"
        >
          <Sparkles className="w-4 h-4" />
          Parse Messy Notes
        </button>

        {/* Nav */}
        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon
            const isActive = activeTab === item.id && selectedProjectId === null
            return (
              <button
                key={item.id}
                onClick={() => {
                  onSelectProject(null)
                  onSelectTab(item.id)
                }}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-600'
                    : 'text-slate-600 hover:bg-slate-100/70 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4" />
                  {item.label}
                </span>
                {item.badge !== undefined && (
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-600">
                    {item.badge}
                  </span>
                )}
              </button>
            )
          })}
        </nav>

        {/* Projects */}
        <div className="mt-7">
          <div className="flex items-center justify-between px-3 mb-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              My Projects
            </span>
            <button
              onClick={() => setAddingProject((v) => !v)}
              className="text-xs text-indigo-500 hover:text-indigo-700 flex items-center gap-0.5 font-medium"
            >
              <Plus className="w-3.5 h-3.5" /> Add
            </button>
          </div>

          {addingProject && (
            <form onSubmit={handleCreate} className="px-2 mb-3 space-y-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Project name..."
                autoFocus
                className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  {PRESET_COLORS.map((c) => (
                    <button
                      type="button"
                      key={c}
                      onClick={() => setNewColor(c)}
                      className={`w-4 h-4 rounded-full transition ${
                        newColor === c ? 'ring-2 ring-offset-1 ring-slate-400 scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="text-[11px] font-medium px-2 py-1 rounded-md bg-indigo-500 text-white"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1 max-h-56 overflow-y-auto">
            {projects.map((p) => {
              const active = selectedProjectId === p.id
              return (
                <button
                  key={p.id}
                  onClick={() => {
                    onSelectProject(active ? null : p.id)
                    onSelectTab('tasks')
                  }}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-sm transition ${
                    active
                      ? 'bg-indigo-50 text-indigo-700 font-medium'
                      : 'text-slate-600 hover:bg-slate-100/70'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: p.color }}
                    />
                    <span className="truncate">{p.name}</span>
                  </span>
                  <span className="text-[11px] text-slate-400">{p.total_tasks}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-4 border-t border-slate-100 space-y-2">
        <button
          onClick={onOpenSettings}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm text-slate-600 hover:bg-slate-100/70 transition"
        >
          <Settings className="w-4 h-4" />
          AI & API Settings
        </button>
      </div>
    </aside>
  )
}
