# Clarify AI — Intelligent Note & Task Organiser

> **Portfolio & Assessment Project** | Built by **Rotondwa Vision Mavhungu** ([github.com/VisionDevs](https://github.com/VisionDevs))  
> Full-stack AI productivity application that transforms messy meeting notes, voice transcripts, and unstructured brain dumps into structured, prioritised, and trackable action items.

---

## Why Clarify AI?

Most note-taking apps leave action items buried in paragraphs of text. **Clarify AI** bridges the gap between raw, unstructured capture and execution:

- **Structured AI Extraction (Gemini 2.5 Flash):** Converts messy meeting notes or voice transcripts into an executive summary, key decisions, and actionable tasks—automatically identifying **owners**, **normalized due dates**, **priority scores (0–100)**, **project categories**, and **verbatim source quotes**.
- **Human-in-the-Loop Validation:** Extracted tasks are staged with confidence indicators and original date phrases (`"next Friday"` → `2026-12-25`) so you can verify or adjust before committing.
- **Unified Cross-Note Task Hub:** Consolidates action items from every note into one workspace with overdue triage, status grouping (`To Do`, `In Progress`, `Completed`), project filtering, and inline editing.
- **AI Daily Schedule Generator:** Time-blocks your pending tasks into a realistic daily plan based on priority score, deadlines, and estimated effort.
- **Grounded Notes Q&A Assistant:** Ask natural-language questions across all historical notes and tasks (e.g., *"What did Sarah commit to?"*) with source-note citations.
- **Live Voice Dictation:** Built-in browser Web Speech API support to dictate messy voice notes directly into the parser.
- **Zero-Friction Demo Mode:** Runs seamlessly with **Gemini 2.5 Flash** when `GEMINI_API_KEY` is configured, and falls back to a deterministic local NLP parser when offline or unconfigured so reviewers can test every feature immediately.

---

## Architecture

```mermaid
flowchart LR
    UI["React + TypeScript + Tailwind UI"] -->|REST JSON| API["FastAPI Backend"]
    API --> DB[("SQLite Database")]
    API --> AI["AI Service Layer"]
    AI -->|Structured JSON Schema| Gemini["Gemini 2.5 Flash API"]
    AI -->|Offline / No Key Fallback| NLP["Deterministic NLP Parser"]
    AI --> Validator["Post-Processing Date & Quote Validator"]
```

---

## Tech Stack

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons | Type-safe component architecture with a clean, low-friction SaaS workspace UI |
| **Backend** | Python 3.11+, FastAPI, Pydantic v2 | High-performance async REST API with strict request/response schema validation |
| **AI Engine** | Google Gemini 2.5 Flash (`response_mime_type="application/json"`) + Local Fallback | Reliable structured extraction, daily scheduling, and grounded Q&A |
| **Database** | SQLite (via Python `sqlite3` with WAL mode & foreign keys) | Zero-config relational persistence, easy migration to PostgreSQL |
| **Testing** | Python `unittest` / `pytest` + FastAPI `TestClient` | Automated verification of extraction validation, CRUD, and edge cases |

---

## Quick Start (Local Development)

### 1. Clone the repository
```bash
git clone https://github.com/VisionDevs/ai-organiser.git
cd ai-organiser
```

### 2. Start the Backend (FastAPI)
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Optional: enable live Gemini 2.5 Flash (app works in Demo Mode even without this)
cp ../.env.example .env
# Edit .env and add GEMINI_API_KEY=your_key_here

uvicorn app.main:app --reload --port 8000
```
API docs available at `http://localhost:8000/docs`.

### 3. Start the Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Run Automated Tests
```bash
cd backend
python3 -m unittest discover -s tests -v
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check & active AI mode (`gemini` or `local_fallback`) |
| `POST` | `/api/notes/ingest` | Parse raw note/transcript into summary, decisions, and staged tasks |
| `GET` | `/api/notes` | List & search historical notes with extracted task counts |
| `GET` | `/api/notes/{id}` | Retrieve full note, summary, and linked tasks |
| `DELETE` | `/api/notes/{id}` | Delete a note |
| `GET` | `/api/tasks` | List tasks with filters (`status`, `priority`, `project_id`, `overdue`, `q`) |
| `POST` | `/api/tasks` | Create a single task or batch-commit staged tasks from a note |
| `PATCH` | `/api/tasks/{id}` | Update task status, priority, owner, due date, or project |
| `DELETE` | `/api/tasks/{id}` | Delete a task |
| `GET` | `/api/projects` | List projects with task completion stats |
| `POST` | `/api/projects` | Create a new project |
| `POST` | `/api/ai/daily-schedule` | Generate an AI time-blocked schedule for today's pending tasks |
| `POST` | `/api/ai/ask` | Ask questions grounded across all stored notes and tasks |

---

## AI Validation & Error Handling

A core principle of this project is **never trusting raw LLM output blindly**. See [`AI_VALIDATION_LOG.md`](./AI_VALIDATION_LOG.md) for a detailed log of real AI failure modes encountered during development (relative date drift, rhetorical questions misclassified as tasks, and owner hallucination) and the exact validation guardrails implemented to catch and fix them.

---

## Deployment

- **Docker Compose:** `docker compose up --build` starts both the FastAPI API (`:8000`) and Nginx-served React frontend (`:3000`).
- **Free-Tier Cloud:** Includes `render.yaml` (FastAPI backend on Render) and `frontend/vercel.json` (React frontend on Vercel).
