from datetime import date, datetime
from typing import Optional

from fastapi import APIRouter, HTTPException, Query

from app.database import get_connection
from app.models import (
    TaskBatchCommitRequest,
    TaskCreateRequest,
    TaskResponse,
    TaskUpdateRequest,
)
from app.routers.notes import _row_to_task

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


def _resolve_project_id(conn, project_id: Optional[int], project_name: Optional[str]) -> Optional[int]:
    if project_id is not None:
        return project_id
    if project_name and project_name.strip() and project_name.strip().lower() != "general":
        name = project_name.strip()
        row = conn.execute("SELECT id FROM projects WHERE LOWER(name) = LOWER(?)", (name,)).fetchone()
        if row:
            return row["id"]
        now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
        cur = conn.execute(
            "INSERT INTO projects (name, color, description, created_at) VALUES (?, ?, ?, ?)",
            (name, "#6366F1", "Auto-created from note extraction", now),
        )
        return cur.lastrowid
    return None


@router.get("", response_model=list[TaskResponse])
def list_tasks(
    status: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    project_id: Optional[int] = Query(default=None),
    overdue: Optional[bool] = Query(default=None),
    q: Optional[str] = Query(default=None),
):
    today_str = date.today().isoformat()
    with get_connection() as conn:
        sql = """
            SELECT t.*, n.title AS note_title, p.name AS project_name, p.color AS project_color
            FROM tasks t
            LEFT JOIN notes n ON t.note_id = n.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE 1=1
        """
        params: list = []
        if status:
            sql += " AND t.status = ?"
            params.append(status)
        if priority:
            sql += " AND t.priority = ?"
            params.append(priority)
        if project_id is not None:
            sql += " AND t.project_id = ?"
            params.append(project_id)
        if overdue:
            sql += " AND t.due_date IS NOT NULL AND t.due_date < ? AND t.status != 'completed'"
            params.append(today_str)
        if q:
            sql += " AND (t.title LIKE ? OR t.description LIKE ? OR t.owner LIKE ?)"
            like = f"%{q}%"
            params.extend([like, like, like])

        sql += " ORDER BY CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END, t.priority_score DESC, t.due_date ASC"
        rows = conn.execute(sql, params).fetchall()
        return [_row_to_task(r) for r in rows]


@router.post("", response_model=TaskResponse)
def create_task(payload: TaskCreateRequest):
    now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    with get_connection() as conn:
        pid = _resolve_project_id(conn, payload.project_id, payload.project_name)
        cur = conn.execute(
            """
            INSERT INTO tasks (
                note_id, project_id, title, description, owner, due_date,
                original_date_phrase, due_date_confidence, priority, priority_score,
                status, estimated_minutes, source_quote, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.note_id,
                pid,
                payload.title,
                payload.description,
                payload.owner,
                payload.due_date,
                payload.original_date_phrase,
                payload.due_date_confidence,
                payload.priority,
                payload.priority_score,
                payload.status,
                payload.estimated_minutes,
                payload.source_quote,
                now,
                now,
            ),
        )
        task_id = cur.lastrowid
        row = conn.execute(
            """
            SELECT t.*, n.title AS note_title, p.name AS project_name, p.color AS project_color
            FROM tasks t
            LEFT JOIN notes n ON t.note_id = n.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
        return _row_to_task(row)


@router.post("/batch", response_model=list[TaskResponse])
def batch_commit_tasks(payload: TaskBatchCommitRequest):
    now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    created_ids: list[int] = []
    with get_connection() as conn:
        for item in payload.tasks:
            pid = _resolve_project_id(conn, item.project_id, item.project_name)
            cur = conn.execute(
                """
                INSERT INTO tasks (
                    note_id, project_id, title, description, owner, due_date,
                    original_date_phrase, due_date_confidence, priority, priority_score,
                    status, estimated_minutes, source_quote, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    payload.note_id,
                    pid,
                    item.title,
                    item.description,
                    item.owner,
                    item.due_date,
                    item.original_date_phrase,
                    item.due_date_confidence,
                    item.priority,
                    item.priority_score,
                    item.status,
                    item.estimated_minutes,
                    item.source_quote,
                    now,
                    now,
                ),
            )
            created_ids.append(cur.lastrowid)

        if not created_ids:
            return []

        placeholders = ",".join("?" for _ in created_ids)
        rows = conn.execute(
            f"""
            SELECT t.*, n.title AS note_title, p.name AS project_name, p.color AS project_color
            FROM tasks t
            LEFT JOIN notes n ON t.note_id = n.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE t.id IN ({placeholders})
            """,
            created_ids,
        ).fetchall()
        return [_row_to_task(r) for r in rows]


@router.patch("/{task_id}", response_model=TaskResponse)
def update_task(task_id: int, payload: TaskUpdateRequest):
    updates = payload.model_dump(exclude_unset=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided to update")

    updates["updated_at"] = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
    values = list(updates.values()) + [task_id]

    with get_connection() as conn:
        cur = conn.execute(f"UPDATE tasks SET {set_clause} WHERE id = ?", values)
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Task not found")
        row = conn.execute(
            """
            SELECT t.*, n.title AS note_title, p.name AS project_name, p.color AS project_color
            FROM tasks t
            LEFT JOIN notes n ON t.note_id = n.id
            LEFT JOIN projects p ON t.project_id = p.id
            WHERE t.id = ?
            """,
            (task_id,),
        ).fetchone()
        return _row_to_task(row)


@router.delete("/{task_id}")
def delete_task(task_id: int):
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Task not found")
    return {"deleted": True, "task_id": task_id}
