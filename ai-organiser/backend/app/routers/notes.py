import json
from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.ai_service import extract_note_structure
from app.database import get_connection
from app.models import (
    NoteDetailResponse,
    NoteIngestRequest,
    NoteIngestResponse,
    NoteSummaryItem,
    TaskResponse,
)

router = APIRouter(prefix="/api/notes", tags=["notes"])


def _row_to_task(row) -> TaskResponse:
    today_str = date.today().isoformat()
    due = row["due_date"]
    is_overdue = bool(due and due < today_str and row["status"] != "completed")
    return TaskResponse(
        id=row["id"],
        note_id=row["note_id"],
        note_title=row["note_title"] if "note_title" in row.keys() else None,
        project_id=row["project_id"],
        project_name=row["project_name"] if "project_name" in row.keys() else None,
        project_color=row["project_color"] if "project_color" in row.keys() else None,
        title=row["title"],
        description=row["description"],
        owner=row["owner"],
        due_date=row["due_date"],
        original_date_phrase=row["original_date_phrase"],
        due_date_confidence=row["due_date_confidence"],
        priority=row["priority"],
        priority_score=row["priority_score"],
        status=row["status"],
        estimated_minutes=row["estimated_minutes"],
        source_quote=row["source_quote"],
        is_overdue=is_overdue,
        created_at=row["created_at"],
        updated_at=row["updated_at"],
    )


@router.get("", response_model=list[NoteSummaryItem])
def list_notes(q: Optional[str] = Query(default=None)):
    with get_connection() as conn:
        sql = """
            SELECT n.*,
                   COUNT(t.id) AS task_count,
                   SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_count
            FROM notes n
            LEFT JOIN tasks t ON t.note_id = n.id
        """
        params: list = []
        if q:
            sql += " WHERE n.title LIKE ? OR n.raw_text LIKE ? OR n.summary LIKE ?"
            like = f"%{q}%"
            params.extend([like, like, like])
        sql += " GROUP BY n.id ORDER BY n.id DESC"
        rows = conn.execute(sql, params).fetchall()

        return [
            NoteSummaryItem(
                id=r["id"],
                title=r["title"],
                source_type=r["source_type"],
                summary=r["summary"],
                decisions=json.loads(r["decisions_json"]),
                ai_provider=r["ai_provider"],
                validation_warnings=json.loads(r["validation_warnings_json"]),
                reference_date=r["reference_date"],
                created_at=r["created_at"],
                task_count=r["task_count"] or 0,
                completed_count=r["completed_count"] or 0,
            )
            for r in rows
        ]


@router.post("/ingest", response_model=NoteIngestResponse)
async def ingest_note(payload: NoteIngestRequest):
    ref_date = payload.reference_date or date.today().isoformat()

    with get_connection() as conn:
        known_projects = [
            r["name"] for r in conn.execute("SELECT name FROM projects ORDER BY id").fetchall()
        ]

    title, summary, decisions, extracted_tasks, provider, warnings = await extract_note_structure(
        raw_text=payload.raw_text,
        title=payload.title,
        source_type=payload.source_type,
        reference_date_str=ref_date,
        known_projects=known_projects,
        api_key_override=payload.api_key_override,
    )

    now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    with get_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO notes (
                title, raw_text, source_type, summary, decisions_json,
                ai_provider, validation_warnings_json, reference_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                title,
                payload.raw_text,
                payload.source_type,
                summary,
                json.dumps(decisions),
                provider,
                json.dumps(warnings),
                ref_date,
                now,
            ),
        )
        note_id = cur.lastrowid

        tasks_committed = False
        if payload.auto_save_tasks and extracted_tasks:
            proj_map = {
                r["name"].lower(): r["id"]
                for r in conn.execute("SELECT id, name FROM projects").fetchall()
            }
            for t in extracted_tasks:
                pid = proj_map.get(t.project_suggestion.lower())
                conn.execute(
                    """
                    INSERT INTO tasks (
                        note_id, project_id, title, description, owner, due_date,
                        original_date_phrase, due_date_confidence, priority, priority_score,
                        status, estimated_minutes, source_quote, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'todo', ?, ?, ?, ?)
                    """,
                    (
                        note_id,
                        pid,
                        t.title,
                        t.description,
                        t.owner,
                        t.due_date,
                        t.original_date_phrase,
                        t.due_date_confidence,
                        t.priority,
                        t.priority_score,
                        t.estimated_minutes,
                        t.source_quote,
                        now,
                        now,
                    ),
                )
            tasks_committed = True

    return NoteIngestResponse(
        note_id=note_id,
        title=title,
        summary=summary,
        decisions=decisions,
        extracted_tasks=extracted_tasks,
        ai_provider=provider,
        validation_warnings=warnings,
        reference_date=ref_date,
        tasks_committed=tasks_committed,
    )


@router.get("/{note_id}", response_model=NoteDetailResponse)
def get_note(note_id: int):
    with get_connection() as conn:
        note = conn.execute("SELECT * FROM notes WHERE id = ?", (note_id,)).fetchone()
        if not note:
            raise HTTPException(status_code=404, detail="Note not found")

        task_rows = conn.execute(
            """
            SELECT t.*, n.title AS note_title, p.name AS project_name, p.color AS project_color
            FROM tasks t
            LEFT JOIN notes n ON t.note_id = n.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE t.note_id = ?
            ORDER BY t.priority_score DESC, t.id ASC
            """,
            (note_id,),
        ).fetchall()
        tasks = [_row_to_task(r) for r in task_rows]

        return NoteDetailResponse(
            id=note["id"],
            title=note["title"],
            raw_text=note["raw_text"],
            source_type=note["source_type"],
            summary=note["summary"],
            decisions=json.loads(note["decisions_json"]),
            ai_provider=note["ai_provider"],
            validation_warnings=json.loads(note["validation_warnings_json"]),
            reference_date=note["reference_date"],
            created_at=note["created_at"],
            task_count=len(tasks),
            completed_count=sum(1 for t in tasks if t.status == "completed"),
            tasks=tasks,
        )


@router.delete("/{note_id}")
def delete_note(note_id: int):
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM notes WHERE id = ?", (note_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Note not found")
    return {"deleted": True, "note_id": note_id}
