import json
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Iterator

from app.config import settings


def get_db_path() -> str:
    return settings.database_path


@contextmanager
def get_connection(db_path: str | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: str | None = None, seed_demo: bool = True) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                color TEXT NOT NULL DEFAULT '#6366F1',
                description TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                title TEXT NOT NULL,
                raw_text TEXT NOT NULL,
                source_type TEXT NOT NULL DEFAULT 'meeting',
                summary TEXT NOT NULL DEFAULT '',
                decisions_json TEXT NOT NULL DEFAULT '[]',
                ai_provider TEXT NOT NULL DEFAULT 'local_fallback',
                validation_warnings_json TEXT NOT NULL DEFAULT '[]',
                reference_date TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS tasks (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                note_id INTEGER REFERENCES notes(id) ON DELETE SET NULL,
                project_id INTEGER REFERENCES projects(id) ON DELETE SET NULL,
                title TEXT NOT NULL,
                description TEXT NOT NULL DEFAULT '',
                owner TEXT NOT NULL DEFAULT 'Unassigned',
                due_date TEXT,
                original_date_phrase TEXT,
                due_date_confidence TEXT NOT NULL DEFAULT 'medium',
                priority TEXT NOT NULL DEFAULT 'medium',
                priority_score INTEGER NOT NULL DEFAULT 55,
                status TEXT NOT NULL DEFAULT 'todo',
                estimated_minutes INTEGER NOT NULL DEFAULT 30,
                source_quote TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
            CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
            CREATE INDEX IF NOT EXISTS idx_tasks_project ON tasks(project_id);
            """
        )

        if seed_demo:
            count = conn.execute("SELECT COUNT(*) FROM projects").fetchone()[0]
            if count == 0:
                _seed_initial_data(conn)


def _seed_initial_data(conn: sqlite3.Connection) -> None:
    now = datetime.utcnow().isoformat(timespec="seconds") + "Z"
    today = date.today()
    yesterday = (today - timedelta(days=1)).isoformat()
    today_str = today.isoformat()
    in_2_days = (today + timedelta(days=2)).isoformat()
    in_4_days = (today + timedelta(days=4)).isoformat()

    projects = [
        ("Product Launch", "#8B5CF6", "Q1 release milestones, QA, and stakeholder comms", now),
        ("Client Onboarding", "#06B6D4", "API integrations, security sign-off, and training", now),
        ("Engineering Sprint", "#3B82F6", "Core backend reliability, RAG pipeline, and tests", now),
        ("Personal", "#10B981", "Career prep, portfolio polish, and learning goals", now),
    ]
    conn.executemany(
        "INSERT INTO projects (name, color, description, created_at) VALUES (?, ?, ?, ?)",
        projects,
    )

    project_ids = {
        row["name"]: row["id"]
        for row in conn.execute("SELECT id, name FROM projects").fetchall()
    }

    note_1_text = (
        "Weekly Sync - Product & Engineering (Voice Transcript)\n"
        "Thabo: The webhook retry queue is still dropping events under load. "
        "I'll patch the exponential backoff and add unit tests by tomorrow.\n"
        "Sarah: Client Acme Corp needs the updated onboarding deck before Friday. "
        "Also, we agreed to freeze new UI changes until v1.2 ships.\n"
        "Vision: I'll deploy the staging build today and share the test credentials with QA."
    )
    note_2_text = (
        "Quick Brain Dump after Architecture Review\n"
        "- Need to benchmark Gemini structured JSON latency vs fallback parser\n"
        "- Update README with the relative-date validation bug we caught yesterday\n"
        "- Prepare demo script for the Innoverse assessment walkthrough"
    )

    conn.execute(
        """
        INSERT INTO notes (title, raw_text, source_type, summary, decisions_json, ai_provider, validation_warnings_json, reference_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Product & Engineering Weekly Sync",
            note_1_text,
            "voice_transcript",
            "Team aligned on stabilising webhook retries, preparing the Acme Corp onboarding deck, and deploying staging for QA.",
            json.dumps(["Freeze new UI changes until v1.2 ships."]),
            "gemini",
            json.dumps([]),
            yesterday,
            now,
        ),
    )
    note_1_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

    conn.execute(
        """
        INSERT INTO notes (title, raw_text, source_type, summary, decisions_json, ai_provider, validation_warnings_json, reference_date, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            "Architecture Review Brain Dump",
            note_2_text,
            "brain_dump",
            "Follow-up engineering items covering LLM latency benchmarking, validation documentation, and interview demo preparation.",
            json.dumps([]),
            "local_fallback",
            json.dumps([]),
            today_str,
            now,
        ),
    )
    note_2_id = conn.execute("SELECT last_insert_rowid()").fetchone()[0]

    seed_tasks = [
        (
            note_1_id,
            project_ids["Engineering Sprint"],
            "Patch webhook exponential backoff & add unit tests",
            "Fix dropped events under load in the webhook retry queue.",
            "Thabo",
            yesterday,
            "by tomorrow",
            "high",
            "urgent",
            94,
            "in_progress",
            60,
            "I'll patch the exponential backoff and add unit tests by tomorrow.",
            now,
            now,
        ),
        (
            note_1_id,
            project_ids["Product Launch"],
            "Deploy staging build & share QA test credentials",
            "Push latest build to staging and notify QA team.",
            "Vision",
            today_str,
            "today",
            "high",
            "high",
            86,
            "in_progress",
            30,
            "I'll deploy the staging build today and share the test credentials with QA.",
            now,
            now,
        ),
        (
            note_1_id,
            project_ids["Client Onboarding"],
            "Send updated Acme Corp onboarding deck",
            "Finalise slides and email client stakeholders.",
            "Sarah",
            in_2_days,
            "before Friday",
            "high",
            "high",
            80,
            "todo",
            45,
            "Client Acme Corp needs the updated onboarding deck before Friday.",
            now,
            now,
        ),
        (
            note_2_id,
            project_ids["Engineering Sprint"],
            "Benchmark Gemini structured JSON latency",
            "Measure p50/p95 extraction latency vs local fallback.",
            "Vision",
            in_2_days,
            None,
            "medium",
            "medium",
            62,
            "todo",
            40,
            "Need to benchmark Gemini structured JSON latency vs fallback parser",
            now,
            now,
        ),
        (
            note_2_id,
            project_ids["Personal"],
            "Document relative-date validation fix in AI_VALIDATION_LOG.md",
            "Write up the LLM date-drift failure case and deterministic validator.",
            "Vision",
            today_str,
            None,
            "high",
            "high",
            78,
            "completed",
            25,
            "Update README with the relative-date validation bug we caught yesterday",
            now,
            now,
        ),
        (
            note_2_id,
            project_ids["Personal"],
            "Rehearse Clarify AI demo walkthrough",
            "Prepare 3-minute live walkthrough for technical review.",
            "Vision",
            in_4_days,
            None,
            "medium",
            "medium",
            65,
            "todo",
            30,
            "Prepare demo script for the Innoverse assessment walkthrough",
            now,
            now,
        ),
    ]

    conn.executemany(
        """
        INSERT INTO tasks (
            note_id, project_id, title, description, owner, due_date,
            original_date_phrase, due_date_confidence, priority, priority_score,
            status, estimated_minutes, source_quote, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        seed_tasks,
    )
