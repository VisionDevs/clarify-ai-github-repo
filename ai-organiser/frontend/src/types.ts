export type PriorityLevel = 'urgent' | 'high' | 'medium' | 'low'
export type TaskStatus = 'todo' | 'in_progress' | 'completed'
export type NoteSourceType = 'meeting' | 'voice_transcript' | 'brain_dump'
export type ConfidenceLevel = 'high' | 'medium' | 'low'

export interface Project {
  id: number
  name: string
  color: string
  description: string
  total_tasks: number
  completed_tasks: number
  overdue_tasks: number
  created_at: string
}

export interface Task {
  id: number
  note_id: number | null
  note_title: string | null
  project_id: number | null
  project_name: string | null
  project_color: string | null
  title: string
  description: string
  owner: string
  due_date: string | null
  original_date_phrase: string | null
  due_date_confidence: string
  priority: PriorityLevel
  priority_score: number
  status: TaskStatus
  estimated_minutes: number
  source_quote: string
  is_overdue: boolean
  created_at: string
  updated_at: string
}

export interface ExtractedTaskDraft {
  title: string
  description: string
  owner: string
  due_date: string | null
  original_date_phrase: string | null
  due_date_confidence: ConfidenceLevel
  priority: PriorityLevel
  priority_score: number
  estimated_minutes: number
  project_suggestion: string
  source_quote: string
  selected?: boolean
}

export interface NoteIngestResponse {
  note_id: number
  title: string
  summary: string
  decisions: string[]
  extracted_tasks: ExtractedTaskDraft[]
  ai_provider: 'gemini' | 'local_fallback'
  validation_warnings: string[]
  reference_date: string
  tasks_committed: boolean
}

export interface NoteSummary {
  id: number
  title: string
  source_type: NoteSourceType
  summary: string
  decisions: string[]
  ai_provider: string
  validation_warnings: string[]
  reference_date: string
  created_at: string
  task_count: number
  completed_count: number
}

export interface NoteDetail extends NoteSummary {
  raw_text: string
  tasks: Task[]
}

export interface ScheduleBlock {
  start_time: string
  end_time: string
  task_id: number | null
  title: string
  priority: string
  category: 'deep_work' | 'follow_up' | 'quick_win' | 'break'
  rationale: string
}

export interface DailyScheduleResponse {
  target_date: string
  strategy_summary: string
  blocks: ScheduleBlock[]
  ai_provider: 'gemini' | 'local_fallback'
}

export interface NoteCitation {
  note_id: number
  title: string
  relevance_snippet: string
}

export interface AskNotesResponse {
  answer: string
  citations: NoteCitation[]
  ai_provider: 'gemini' | 'local_fallback'
}

export interface HealthStatus {
  status: string
  ai_mode: 'gemini' | 'local_fallback'
  model: string
}
