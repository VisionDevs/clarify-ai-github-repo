import os
import tempfile
import unittest

from fastapi.testclient import TestClient

from app.ai_service import validate_and_normalize_tasks
from app.config import settings
from app.database import init_db
from app.main import app
from app.models import ExtractedTaskDraft


class TestClarifyAIAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmpdir = tempfile.TemporaryDirectory()
        cls.db_path = os.path.join(cls.tmpdir.name, "test_clarify.db")
        settings.database_path = cls.db_path
        settings.gemini_api_key = ""
        init_db(cls.db_path, seed_demo=True)
        cls.client = TestClient(app)

    @classmethod
    def tearDownClass(cls):
        cls.tmpdir.cleanup()

    def test_health_endpoint(self):
        res = self.client.get("/api/health")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data["status"], "ok")
        self.assertEqual(data["ai_mode"], "local_fallback")

    def test_ingest_note_and_commit_tasks(self):
        messy_note = (
            "Standup Notes:\n"
            "Sarah: I will send the client onboarding proposal tomorrow.\n"
            "Thabo: Urgent bug - need to fix the payment timeout by Friday.\n"
            "Imagine if we rewrote everything in COBOL haha."
        )
        res = self.client.post(
            "/api/notes/ingest",
            json={
                "title": "Morning Standup",
                "raw_text": messy_note,
                "source_type": "meeting",
                "reference_date": "2026-12-16",
                "auto_save_tasks": False,
            },
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["title"], "Morning Standup")
        self.assertGreaterEqual(len(body["extracted_tasks"]), 2)
        titles = " ".join(t["title"].lower() for t in body["extracted_tasks"])
        self.assertNotIn("cobol", titles)

        # Commit staged tasks
        commit_res = self.client.post(
            "/api/tasks/batch",
            json={
                "note_id": body["note_id"],
                "tasks": [
                    {
                        "title": t["title"],
                        "description": t["description"],
                        "owner": t["owner"],
                        "due_date": t["due_date"],
                        "priority": t["priority"],
                        "priority_score": t["priority_score"],
                        "project_name": t["project_suggestion"],
                        "source_quote": t["source_quote"],
                    }
                    for t in body["extracted_tasks"]
                ],
            },
        )
        self.assertEqual(commit_res.status_code, 200)
        committed = commit_res.json()
        self.assertEqual(len(committed), len(body["extracted_tasks"]))

    def test_task_crud_and_overdue_filter(self):
        create_res = self.client.post(
            "/api/tasks",
            json={
                "title": "Submit quarterly audit",
                "owner": "Vision",
                "due_date": "2026-12-01",
                "priority": "urgent",
                "priority_score": 95,
            },
        )
        self.assertEqual(create_res.status_code, 200)
        task = create_res.json()
        self.assertTrue(task["is_overdue"])

        # Mark completed
        patch_res = self.client.patch(
            f"/api/tasks/{task['id']}", json={"status": "completed"}
        )
        self.assertEqual(patch_res.status_code, 200)
        self.assertFalse(patch_res.json()["is_overdue"])

        # Delete
        del_res = self.client.delete(f"/api/tasks/{task['id']}")
        self.assertEqual(del_res.status_code, 200)

    def test_ai_validation_catches_past_date_drift_and_vague_phrases(self):
        drafts = [
            ExtractedTaskDraft(
                title="Ship webhook fix",
                owner="Thabo",
                due_date="2024-12-20",
                original_date_phrase="tomorrow",
                source_quote="Thabo will ship webhook fix tomorrow",
            ),
            ExtractedTaskDraft(
                title="Refactor CSS",
                owner="Vision",
                due_date="2026-12-30",
                original_date_phrase="ASAP",
                source_quote="Refactor CSS ASAP",
            ),
        ]
        raw = "Thabo will ship webhook fix tomorrow. Refactor CSS ASAP."
        validated, warnings = validate_and_normalize_tasks(drafts, raw, "2026-12-16")
        self.assertEqual(validated[0].due_date, "2026-12-17")
        self.assertIsNone(validated[1].due_date)
        self.assertEqual(validated[1].due_date_confidence, "low")
        self.assertGreaterEqual(len(warnings), 2)

    def test_daily_schedule_and_ask_notes(self):
        sched = self.client.post("/api/ai/daily-schedule", json={"target_date": "2026-12-16"})
        self.assertEqual(sched.status_code, 200)
        self.assertGreater(len(sched.json()["blocks"]), 0)

        ask = self.client.post("/api/ai/ask", json={"question": "What is Thabo working on?"})
        self.assertEqual(ask.status_code, 200)
        self.assertIn("Thabo", ask.json()["answer"])


if __name__ == "__main__":
    unittest.main()
