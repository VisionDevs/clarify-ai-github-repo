import { Sparkles } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api/client'
import { AiAssistantDrawer } from './components/AiAssistantDrawer'
import { DashboardView } from './components/DashboardView'
import { Header } from './components/Header'
import { NoteIngestModal } from './components/NoteIngestModal'
import { NotesHistoryView } from './components/NotesHistoryView'
import { ScheduleView } from './components/ScheduleView'
import { SettingsModal } from './components/SettingsModal'
import { type NavTab, Sidebar } from './components/Sidebar'
import type {
  DailyScheduleResponse,
  NoteSummary,
  Project,
  Task,
  TaskStatus,
} from './types'

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('home')
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [projects, setProjects] = useState<Project[]>([])
  const [notes, setNotes] = useState<NoteSummary[]>([])
  const [schedule, setSchedule] = useState<DailyScheduleResponse | null>(null)
  const [aiMode, setAiMode] = useState<'gemini' | 'local_fallback'>('local_fallback')
  const [hasCustomKey, setHasCustomKey] = useState(
    () => Boolean(localStorage.getItem('clarify_gemini_api_key'))
  )

  const [ingestOpen, setIngestOpen] = useState(false)
  const [assistantOpen, setAssistantOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [loadingSchedule, setLoadingSchedule] = useState(false)
  const [overdueOnlyNav, setOverdueOnlyNav] = useState(false)

  const refreshAll = useCallback(async () => {
    const [health, tList, pList, nList] = await Promise.all([
      api.health().catch(() => ({ status: 'ok', ai_mode: 'local_fallback' as const, model: 'gemini-2.5-flash' })),
      api.listTasks(),
      api.listProjects(),
      api.listNotes(),
    ])
    setAiMode(health.ai_mode)
    setTasks(tList)
    setProjects(pList)
    setNotes(nList)
  }, [])

  const refreshSchedule = useCallback(async () => {
    setLoadingSchedule(true)
    try {
      const s = await api.generateSchedule()
      setSchedule(s)
    } finally {
      setLoadingSchedule(false)
    }
  }, [])

  useEffect(() => {
    refreshAll().then(() => refreshSchedule())
  }, [refreshAll, refreshSchedule])

  const handleToggleTaskStatus = async (task: Task) => {
    const next: TaskStatus = task.status === 'completed' ? 'todo' : 'completed'
    await api.updateTask(task.id, { status: next })
    await refreshAll()
  }

  const handleUpdateTaskStatus = async (task: Task, status: TaskStatus) => {
    await api.updateTask(task.id, { status })
    await refreshAll()
  }

  const handleQuickCreateTask = async (title: string) => {
    await api.createTask({ title, owner: 'Vision', priority: 'medium', status: 'todo' })
    await refreshAll()
  }

  const handleDeleteTask = async (taskId: number) => {
    await api.deleteTask(taskId)
    await refreshAll()
  }

  const handleCreateProject = async (name: string, color: string) => {
    await api.createProject({ name, color })
    await refreshAll()
  }

  const handleDeleteNote = async (noteId: number) => {
    await api.deleteNote(noteId)
    await refreshAll()
  }

  const overdueCount = tasks.filter((t) => t.is_overdue).length

  return (
    <div className="min-h-screen flex bg-[#F5F6FB]">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setOverdueOnlyNav(false)
          setActiveTab(tab)
        }}
        projects={projects}
        selectedProjectId={selectedProjectId}
        onSelectProject={setSelectedProjectId}
        onCreateProject={handleCreateProject}
        onOpenIngest={() => setIngestOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
        overdueCount={overdueCount}
      />

      <main className="flex-1 min-w-0 overflow-y-auto">
        <Header
          aiMode={aiMode}
          hasCustomKey={hasCustomKey}
          overdueCount={overdueCount}
          onOpenIngest={() => setIngestOpen(true)}
          onOpenSchedule={() => {
            setActiveTab('schedule')
            refreshSchedule()
          }}
          onFilterOverdue={() => {
            setSelectedProjectId(null)
            setOverdueOnlyNav(true)
            setActiveTab('tasks')
          }}
          onOpenAssistant={() => setAssistantOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />

        {activeTab === 'home' && (
          <DashboardView
            tasks={tasks}
            projects={projects}
            schedule={schedule}
            loadingSchedule={loadingSchedule}
            onToggleTaskStatus={handleToggleTaskStatus}
            onQuickCreateTask={handleQuickCreateTask}
            onOpenIngest={() => setIngestOpen(true)}
            onGenerateSchedule={refreshSchedule}
            onSelectProject={(pid) => {
              setSelectedProjectId(pid)
              setActiveTab('tasks')
            }}
          />
        )}

        {activeTab === 'tasks' && (
          <TasksBoardView
            tasks={tasks}
            projects={projects}
            selectedProjectId={selectedProjectId}
            initialOverdueOnly={overdueOnlyNav}
            onUpdateStatus={handleUpdateTaskStatus}
            onDeleteTask={handleDeleteTask}
          />
        )}

        {activeTab === 'notes' && (
          <NotesHistoryView notes={notes} onDeleteNote={handleDeleteNote} />
        )}

        {activeTab === 'schedule' && (
          <ScheduleView
            schedule={schedule}
            loading={loadingSchedule}
            onRefresh={refreshSchedule}
          />
        )}
      </main>

      {/* Floating AI Sparkle Button (bottom-right, matching Prodify UI) */}
      <button
        onClick={() => setAssistantOpen(true)}
        title="Ask Notes AI"
        className="fixed bottom-6 right-6 z-40 w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500 text-white shadow-lg hover:scale-105 transition flex items-center justify-center"
      >
        <Sparkles className="w-5 h-5" />
      </button>

      <NoteIngestModal
        isOpen={ingestOpen}
        onClose={() => setIngestOpen(false)}
        onTasksCommitted={async () => {
          await refreshAll()
          await refreshSchedule()
        }}
      />

      <AiAssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
      />

      <SettingsModal
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={() => setHasCustomKey(Boolean(localStorage.getItem('clarify_gemini_api_key')))}
      />
    </div>
  )
}
