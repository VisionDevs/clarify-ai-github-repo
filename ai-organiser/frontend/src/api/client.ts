import type {
  AskNotesResponse,
  DailyScheduleResponse,
  ExtractedTaskDraft,
  HealthStatus,
  NoteDetail,
  NoteIngestResponse,
  NoteSourceType,
  NoteSummary,
  PriorityLevel,
  Project,
  Task,
  TaskStatus,
} from '../types'

const BASE_URL = import.meta.env.VITE_API_URL || ''

function getStoredApiKey(): string | undefined {
  const k = localStorage.getItem('clarify_gemini_api_key')
  return k && k.trim() ? k.trim() : undefined
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(detail || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export const api = {
  health: () => request<HealthStatus>('/api/health'),

  listProjects: () => request<Project[]>('/api/projects'),
  createProject: (data: { name: string; color: string; description?: string }) =>
    request<Project>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  listTasks: (params?: {
    status?: string
    priority?: string
    project_id?: number
    overdue?: boolean
    q?: string
  }) => {
    const qs = new URLSearchParams()
    if (params?.status) qs.set('status', params.status)
    if (params?.priority) qs.set('priority', params.priority)
    if (params?.project_id !== undefined) qs.set('project_id', String(params.project_id))
    if (params?.overdue) qs.set('overdue', 'true')
    if (params?.q) qs.set('q', params.q)
    const suffix = qs.toString() ? `?${qs.toString()}` : ''
    return request<Task[]>(`/api/tasks${suffix}`)
  },

  createTask: (data: {
    title: string
    description?: string
    owner?: string
    due_date?: string | null
    priority?: PriorityLevel
    priority_score?: number
    status?: TaskStatus
    project_id?: number | null
    project_name?: string | null
    estimated_minutes?: number
  }) =>
    request<Task>('/api/tasks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  batchCommitTasks: (noteId: number, tasks: ExtractedTaskDraft[]) =>
    request<Task[]>('/api/tasks/batch', {
      method: 'POST',
      body: JSON.stringify({
        note_id: noteId,
        tasks: tasks.map((t) => ({
          title: t.title,
          description: t.description,
          owner: t.owner || 'Unassigned',
          due_date: t.due_date,
          original_date_phrase: t.original_date_phrase,
          due_date_confidence: t.due_date_confidence,
          priority: t.priority,
          priority_score: t.priority_score,
          status: 'todo',
          estimated_minutes: t.estimated_minutes,
          project_name: t.project_suggestion,
          source_quote: t.source_quote,
        })),
      }),
    }),

  updateTask: (
    taskId: number,
    data: Partial<{
      title: string
      description: string
      owner: string
      due_date: string | null
      priority: PriorityLevel
      priority_score: number
      status: TaskStatus
      project_id: number | null
    }>
  ) =>
    request<Task>(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  deleteTask: (taskId: number) =>
    request<{ deleted: boolean }>(`/api/tasks/${taskId}`, { method: 'DELETE' }),

  listNotes: (q?: string) => {
    const suffix = q ? `?q=${encodeURIComponent(q)}` : ''
    return request<NoteSummary[]>(`/api/notes${suffix}`)
  },

  getNote: (noteId: number) => request<NoteDetail>(`/api/notes/${noteId}`),

  deleteNote: (noteId: number) =>
    request<{ deleted: boolean }>(`/api/notes/${noteId}`, { method: 'DELETE' }),

  ingestNote: (data: {
    title?: string
    raw_text: string
    source_type: NoteSourceType
    reference_date?: string
    auto_save_tasks?: boolean
  }) =>
    request<NoteIngestResponse>('/api/notes/ingest', {
      method: 'POST',
      body: JSON.stringify({
        ...data,
        api_key_override: getStoredApiKey(),
      }),
    }),

  generateSchedule: (targetDate?: string) =>
    request<DailyScheduleResponse>('/api/ai/daily-schedule', {
      method: 'POST',
      body: JSON.stringify({
        target_date: targetDate,
        api_key_override: getStoredApiKey(),
      }),
    }),

  askNotes: (question: string) =>
    request<AskNotesResponse>('/api/ai/ask', {
      method: 'POST',
      body: JSON.stringify({
        question,
        api_key_override: getStoredApiKey(),
      }),
    }),
}
