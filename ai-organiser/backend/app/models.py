from typing import Literal, Optional
from pydantic import BaseModel, Field


PriorityLevel = Literal["urgent", "high", "medium", "low"]
TaskStatus = Literal["todo", "in_progress", "completed"]
NoteSourceType = Literal["meeting", "voice_transcript", "brain_dump"]
ConfidenceLevel = Literal["high", "medium", "low"]


class ExtractedTaskDraft(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    owner: str = "Unassigned"
    due_date: Optional[str] = None
    original_date_phrase: Optional[str] = None
    due_date_confidence: ConfidenceLevel = "medium"
    priority: PriorityLevel = "medium"
    priority_score: int = Field(default=55, ge=0, le=100)
    estimated_minutes: int = Field(default=30, ge=5, le=480)
    project_suggestion: str = "General"
    source_quote: str = ""


class NoteIngestRequest(BaseModel):
    title: Optional[str] = None
    raw_text: str = Field(..., min_length=5)
    source_type: NoteSourceType = "meeting"
    reference_date: Optional[str] = None
    auto_save_tasks: bool = False
    api_key_override: Optional[str] = None


class NoteIngestResponse(BaseModel):
    note_id: int
    title: str
    summary: str
    decisions: list[str]
    extracted_tasks: list[ExtractedTaskDraft]
    ai_provider: Literal["gemini", "local_fallback"]
    validation_warnings: list[str]
    reference_date: str
    tasks_committed: bool = False


class NoteSummaryItem(BaseModel):
    id: int
    title: str
    source_type: NoteSourceType
    summary: str
    decisions: list[str]
    ai_provider: str
    validation_warnings: list[str]
    reference_date: str
    created_at: str
    task_count: int = 0
    completed_count: int = 0


class NoteDetailResponse(NoteSummaryItem):
    raw_text: str
    tasks: list["TaskResponse"]


class TaskCreateRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = ""
    owner: str = "Unassigned"
    due_date: Optional[str] = None
    original_date_phrase: Optional[str] = None
    due_date_confidence: ConfidenceLevel = "high"
    priority: PriorityLevel = "medium"
    priority_score: int = Field(default=55, ge=0, le=100)
    status: TaskStatus = "todo"
    estimated_minutes: int = Field(default=30, ge=5, le=480)
    project_id: Optional[int] = None
    project_name: Optional[str] = None
    note_id: Optional[int] = None
    source_quote: str = ""


class TaskBatchCommitRequest(BaseModel):
    note_id: int
    tasks: list[TaskCreateRequest]


class TaskUpdateRequest(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    owner: Optional[str] = None
    due_date: Optional[str] = None
    priority: Optional[PriorityLevel] = None
    priority_score: Optional[int] = Field(default=None, ge=0, le=100)
    status: Optional[TaskStatus] = None
    estimated_minutes: Optional[int] = Field(default=None, ge=5, le=480)
    project_id: Optional[int] = None


class TaskResponse(BaseModel):
    id: int
    note_id: Optional[int] = None
    note_title: Optional[str] = None
    project_id: Optional[int] = None
    project_name: Optional[str] = None
    project_color: Optional[str] = None
    title: str
    description: str
    owner: str
    due_date: Optional[str] = None
    original_date_phrase: Optional[str] = None
    due_date_confidence: str
    priority: PriorityLevel
    priority_score: int
    status: TaskStatus
    estimated_minutes: int
    source_quote: str
    is_overdue: bool = False
    created_at: str
    updated_at: str


class ProjectCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    color: str = "#6366F1"
    description: str = ""


class ProjectResponse(BaseModel):
    id: int
    name: str
    color: str
    description: str
    total_tasks: int = 0
    completed_tasks: int = 0
    overdue_tasks: int = 0
    created_at: str


class DailyScheduleRequest(BaseModel):
    target_date: Optional[str] = None
    workday_start: str = "08:30"
    workday_end: str = "17:00"
    api_key_override: Optional[str] = None


class ScheduleBlock(BaseModel):
    start_time: str
    end_time: str
    task_id: Optional[int] = None
    title: str
    priority: str
    category: Literal["deep_work", "follow_up", "quick_win", "break"]
    rationale: str


class DailyScheduleResponse(BaseModel):
    target_date: str
    strategy_summary: str
    blocks: list[ScheduleBlock]
    ai_provider: Literal["gemini", "local_fallback"]


class AskNotesRequest(BaseModel):
    question: str = Field(..., min_length=2)
    api_key_override: Optional[str] = None


class NoteCitation(BaseModel):
    note_id: int
    title: str
    relevance_snippet: str


class AskNotesResponse(BaseModel):
    answer: str
    citations: list[NoteCitation]
    ai_provider: Literal["gemini", "local_fallback"]
