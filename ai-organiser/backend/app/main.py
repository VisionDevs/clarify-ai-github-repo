from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routers import ai, notes, projects, tasks


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="AI-powered note parser, cross-note task organiser, daily scheduler, and Q&A assistant.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(notes.router)
app.include_router(tasks.router)
app.include_router(projects.router)
app.include_router(ai.router)


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "ai_mode": "gemini" if settings.gemini_api_key else "local_fallback",
        "model": settings.gemini_model,
    }
