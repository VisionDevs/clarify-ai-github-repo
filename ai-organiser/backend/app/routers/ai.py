from datetime import date
from fastapi import APIRouter

from app.ai_service import answer_question_from_notes, generate_daily_schedule
from app.database import get_connection
from app.models import (
    AskNotesRequest,
    AskNotesResponse,
    DailyScheduleRequest,
    DailyScheduleResponse,
)

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/daily-schedule", response_model=DailyScheduleResponse)
async def build_daily_schedule(payload: DailyScheduleRequest):
    target_date = payload.target_date or date.today().isoformat()
    with get_connection() as conn:
        rows = conn.execute(
            "SELECT * FROM tasks WHERE status != 'completed' ORDER BY priority_score DESC"
        ).fetchall()
        tasks = [dict(r) for r in rows]

    return await generate_daily_schedule(
        tasks=tasks,
        target_date=target_date,
        workday_start=payload.workday_start,
        workday_end=payload.workday_end,
        api_key_override=payload.api_key_override,
    )


@router.post("/ask", response_model=AskNotesResponse)
async def ask_notes_assistant(payload: AskNotesRequest):
    today_str = date.today().isoformat()
    with get_connection() as conn:
        notes = [
            dict(r) for r in conn.execute("SELECT * FROM notes ORDER BY id DESC").fetchall()
        ]
        tasks = []
        for r in conn.execute("SELECT * FROM tasks ORDER BY priority_score DESC").fetchall():
            d = dict(r)
            d["is_overdue"] = bool(d["due_date"] and d["due_date"] < today_str and d["status"] != "completed")
            tasks.append(d)

    return await answer_question_from_notes(
        question=payload.question,
        notes=notes,
        tasks=tasks,
        api_key_override=payload.api_key_override,
    )
