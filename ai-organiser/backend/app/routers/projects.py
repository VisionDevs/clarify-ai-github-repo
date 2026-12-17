from datetime import date, datetime
from fastapi import APIRouter, HTTPException

from app.database import get_connection
from app.models import ProjectCreateRequest, ProjectResponse

router = APIRouter(prefix="/api/projects", tags=["projects"])


@router.get("", response_model=list[ProjectResponse])
def list_projects():
    today_str = date.today().isoformat()
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT p.*,
                   COUNT(t.id) AS total_tasks,
                   SUM(CASE WHEN t.status = 'completed' THEN 1 ELSE 0 END) AS completed_tasks,
                   SUM(CASE WHEN t.due_date IS NOT NULL AND t.due_date < ? AND t.status != 'completed' THEN 1 ELSE 0 END) AS overdue_tasks
            FROM projects p
            LEFT JOIN tasks t ON t.project_id = p.id
            GROUP BY p.id
            ORDER BY p.id ASC
            """,
            (today_str,),
        ).fetchall()

        return [
            ProjectResponse(
                id=r["id"],
                name=r["name"],
                color=r["color"],
                description=r["description"],
                total_tasks=r["total_tasks"] or 0,
                completed_tasks=r["completed_tasks"] or 0,
                overdue_tasks=r["overdue_tasks"] or 0,
                created_at=r["created_at"],
            )
            for r in rows
        ]


@router.post("", response_model=ProjectResponse)
def create_project(payload: ProjectCreateRequest):
    now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    with get_connection() as conn:
        existing = conn.execute(
            "SELECT id FROM projects WHERE LOWER(name) = LOWER(?)", (payload.name.strip(),)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Project with this name already exists")

        cur = conn.execute(
            "INSERT INTO projects (name, color, description, created_at) VALUES (?, ?, ?, ?)",
            (payload.name.strip(), payload.color, payload.description, now),
        )
        pid = cur.lastrowid
        return ProjectResponse(
            id=pid,
            name=payload.name.strip(),
            color=payload.color,
            description=payload.description,
            total_tasks=0,
            completed_tasks=0,
            overdue_tasks=0,
            created_at=now,
        )
