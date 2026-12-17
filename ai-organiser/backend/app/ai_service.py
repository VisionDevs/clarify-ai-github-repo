import json
import re
from datetime import date, datetime, timedelta
from typing import Any, Optional

import httpx

from app.config import settings
from app.models import (
    AskNotesResponse,
    DailyScheduleResponse,
    ExtractedTaskDraft,
    NoteCitation,
    ScheduleBlock,
)

VAGUE_DATE_PHRASES = {
    "soon",
    "asap",
    "eventually",
    "later",
    "sometime",
    "when possible",
    "tbd",
}

WEEKDAYS = {
    "monday": 0,
    "tuesday": 1,
    "wednesday": 2,
    "thursday": 3,
    "friday": 4,
    "saturday": 5,
    "sunday": 6,
}


def _strip_json_fences(text: str) -> str:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _parse_iso_date(value: Optional[str]) -> Optional[date]:
    if not value or not isinstance(value, str):
        return None
    try:
        return datetime.strptime(value.strip()[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _resolve_relative_date_phrase(phrase: str, ref_date: date) -> Optional[str]:
    low = phrase.lower().strip()
    if not low or any(v in low for v in VAGUE_DATE_PHRASES):
        return None
    if "today" in low or "eod" in low:
        return ref_date.isoformat()
    if "tomorrow" in low:
        return (ref_date + timedelta(days=1)).isoformat()
    if "end of week" in low or "eow" in low:
        days_to_friday = (4 - ref_date.weekday()) % 7
        return (ref_date + timedelta(days=days_to_friday)).isoformat()

    in_days = re.search(r"in\s+(\d+)\s+days?", low)
    if in_days:
        return (ref_date + timedelta(days=int(in_days.group(1)))).isoformat()

    for day_name, target_idx in WEEKDAYS.items():
        if day_name in low:
            delta = (target_idx - ref_date.weekday()) % 7
            if "next " in low:
                delta = delta + 7 if delta <= 2 else delta
                if delta == 0:
                    delta = 7
            elif delta == 0:
                delta = 7
            return (ref_date + timedelta(days=delta)).isoformat()

    iso_match = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", low)
    if iso_match and _parse_iso_date(iso_match.group(1)):
        return iso_match.group(1)

    return None


def validate_and_normalize_tasks(
    tasks: list[ExtractedTaskDraft],
    raw_text: str,
    reference_date_str: str,
) -> tuple[list[ExtractedTaskDraft], list[str]]:
    ref_date = _parse_iso_date(reference_date_str) or date.today()
    warnings: list[str] = []
    raw_lower = raw_text.lower()
    validated: list[ExtractedTaskDraft] = []

    for task in tasks:
        phrase = (task.original_date_phrase or "").strip()
        if phrase and any(v in phrase.lower() for v in VAGUE_DATE_PHRASES):
            if task.due_date is not None:
                warnings.append(
                    f"Cleared guessed due date for '{task.title}' because phrase '{phrase}' is ambiguous."
                )
            task.due_date = None
            task.due_date_confidence = "low"
        elif task.due_date:
            parsed = _parse_iso_date(task.due_date)
            if parsed is None:
                warnings.append(
                    f"Removed invalid date '{task.due_date}' on task '{task.title}'."
                )
                task.due_date = None
                task.due_date_confidence = "low"
            elif (ref_date - parsed).days > 30:
                # Catch LLM training-cutoff year drift (e.g., 2024 instead of 2026)
                repaired = _resolve_relative_date_phrase(phrase, ref_date) if phrase else None
                if repaired:
                    warnings.append(
                        f"Corrected drifted past date '{task.due_date}' to '{repaired}' for '{task.title}'."
                    )
                    task.due_date = repaired
                    task.due_date_confidence = "medium"
                else:
                    warnings.append(
                        f"Cleared stale past date '{task.due_date}' (>30 days before reference date) on '{task.title}'."
                    )
                    task.due_date = None
                    task.due_date_confidence = "low"

        if task.source_quote:
            snippet = task.source_quote.strip().lower()[:40]
            if snippet and snippet not in raw_lower:
                warnings.append(
                    f"Source quote for '{task.title}' could not be verbatim-matched; please verify."
                )

        validated.append(task)

    return validated, warnings


async def _call_gemini_json(
    prompt: str,
    system_instruction: str,
    api_key: str,
) -> dict[str, Any]:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={api_key}"
    )
    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }
    async with httpx.AsyncClient(timeout=25.0) as client:
        resp = await client.post(url, json=payload)
        resp.raise_for_status()
        data = resp.json()

    text = (
        data.get("candidates", [{}])[0]
        .get("content", {})
        .get("parts", [{}])[0]
        .get("text", "")
    )
    return json.loads(_strip_json_fences(text))


async def extract_note_structure(
    raw_text: str,
    title: Optional[str],
    source_type: str,
    reference_date_str: str,
    known_projects: list[str],
    api_key_override: Optional[str] = None,
) -> tuple[str, str, list[str], list[ExtractedTaskDraft], str, list[str]]:
    api_key = (api_key_override or settings.gemini_api_key or "").strip()
    ref_date = _parse_iso_date(reference_date_str) or date.today()
    ref_label = f"{ref_date.isoformat()} ({ref_date.strftime('%A')})"

    if api_key:
        system_instruction = (
            "You are Clarify AI, a precision productivity analyst. "
            f"Today's reference date is {ref_label}. "
            "Extract a concise title, a 2-3 sentence summary, key decisions, and ONLY genuine actionable tasks "
            "(ignore jokes, hypotheticals, or rhetorical questions). "
            "Return valid JSON matching this exact schema:\n"
            "{\n"
            '  "title": "string",\n'
            '  "summary": "string",\n'
            '  "decisions": ["string"],\n'
            '  "tasks": [\n'
            "    {\n"
            '      "title": "short action-oriented title",\n'
            '      "description": "helpful context",\n'
            '      "owner": "person name if mentioned else Unassigned",\n'
            '      "due_date": "YYYY-MM-DD or null (never guess for vague words like ASAP/soon)",\n'
            '      "original_date_phrase": "exact date phrase from text or null",\n'
            '      "due_date_confidence": "high | medium | low",\n'
            '      "priority": "urgent | high | medium | low",\n'
            '      "priority_score": 0-100,\n'
            '      "estimated_minutes": 15-240,\n'
            f'      "project_suggestion": "best match from {known_projects} or a short new category",\n'
            '      "source_quote": "verbatim substring from input justifying this task"\n'
            "    }\n"
            "  ]\n"
            "}"
        )
        try:
            parsed = await _call_gemini_json(
                prompt=f"Source type: {source_type}\nInput text:\n{raw_text}",
                system_instruction=system_instruction,
                api_key=api_key,
            )
            out_title = title or parsed.get("title") or "Untitled Note"
            summary = parsed.get("summary") or "Summary generated from note."
            decisions = [str(d) for d in parsed.get("decisions", []) if d]
            raw_tasks = [ExtractedTaskDraft(**t) for t in parsed.get("tasks", [])]
            validated_tasks, warnings = validate_and_normalize_tasks(
                raw_tasks, raw_text, ref_date.isoformat()
            )
            return out_title, summary, decisions, validated_tasks, "gemini", warnings
        except Exception as exc:
            # Graceful fallback to local deterministic parser
            out_title, summary, decisions, tasks, _, warnings = _local_extract_note(
                raw_text, title, source_type, ref_date, known_projects
            )
            warnings.insert(
                0, f"Gemini API unavailable ({type(exc).__name__}); used Smart Local Parser fallback."
            )
            return out_title, summary, decisions, tasks, "local_fallback", warnings

    return _local_extract_note(raw_text, title, source_type, ref_date, known_projects)


def _local_extract_note(
    raw_text: str,
    title: Optional[str],
    source_type: str,
    ref_date: date,
    known_projects: list[str],
) -> tuple[str, str, list[str], list[ExtractedTaskDraft], str, list[str]]:
    lines = [ln.strip() for ln in re.split(r"[\n]+", raw_text) if ln.strip()]
    sentences: list[str] = []
    for ln in lines:
        parts = re.split(r"(?<=[.!?])\s+", ln)
        sentences.extend([p.strip() for p in parts if p.strip()])

    inferred_title = title
    if not inferred_title:
        first = re.sub(r"^[-*•\d.)\s]+", "", lines[0]) if lines else "Captured Note"
        inferred_title = (first[:58] + "...") if len(first) > 60 else first

    decisions: list[str] = []
    extracted: list[ExtractedTaskDraft] = []

    action_pattern = re.compile(
        r"\b(will|need to|needs to|must|should|to-do|todo|action|fix|patch|send|prepare|"
        r"deploy|update|create|build|review|schedule|call|email|share|check|document|test|ship|finish)\b",
        re.IGNORECASE,
    )
    decision_pattern = re.compile(
        r"\b(agreed to|decided to|decision:|approved|confirmed that|we will freeze)\b",
        re.IGNORECASE,
    )
    rhetorical_pattern = re.compile(
        r"\b(imagine if|haha|lol|just kidding|what if we|maybe someday)\b",
        re.IGNORECASE,
    )
    speaker_pattern = re.compile(r"^([A-Z][a-zA-Z]{1,20})\s*:\s*(.+)$")
    inline_owner_pattern = re.compile(
        r"\b([A-Z][a-z]{2,15})\s+(?:will|needs to|to|must|should)\b"
    )
    date_phrase_pattern = re.compile(
        r"\b(today|tomorrow|eod|eow|end of week|next\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|"
        r"(?:this\s+|before\s+|by\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|"
        r"in\s+\d+\s+days?|\d{4}-\d{2}-\d{2}|asap|soon)\b",
        re.IGNORECASE,
    )

    current_speaker = "Unassigned"
    for idx, sent in enumerate(sentences):
        # Skip header-like first line if it has no verbs
        if idx == 0 and len(sentences) > 2 and not action_pattern.search(sent) and ":" not in sent:
            continue

        speaker_match = speaker_pattern.match(sent)
        content = sent
        if speaker_match:
            current_speaker = speaker_match.group(1)
            content = speaker_match.group(2).strip()

        if decision_pattern.search(content):
            decisions.append(content)

        if rhetorical_pattern.search(content):
            continue

        # Skip pure questions unless they have an explicit commitment
        if content.endswith("?") and not re.search(r"\b(will|please|need to)\b", content, re.I):
            continue

        is_bullet = bool(re.match(r"^[-*•\[\]x\s]+\s+", sent))
        if not (is_bullet or action_pattern.search(content)):
            continue

        clean_title = re.sub(r"^[-*•\[\]x\d.)\s]+", "", content).strip()
        clean_title = re.sub(r"^(?:I'll|I will|We need to|Need to|Please)\s+", "", clean_title, flags=re.I)
        if clean_title:
            clean_title = clean_title[0].upper() + clean_title[1:]
        if len(clean_title) > 110:
            clean_title = clean_title[:107].rstrip() + "..."

        owner = current_speaker
        if re.search(r"\b(I'll|I will|My)\b", content):
            owner = current_speaker if current_speaker != "Unassigned" else "Vision"
        else:
            inline_m = inline_owner_pattern.search(content)
            if inline_m and inline_m.group(1).lower() not in {"we", "they", "you", "it", "team", "client"}:
                owner = inline_m.group(1)

        date_m = date_phrase_pattern.search(content)
        orig_phrase = date_m.group(0) if date_m else None
        due_iso = _resolve_relative_date_phrase(orig_phrase, ref_date) if orig_phrase else None
        conf = "high" if due_iso else ("low" if orig_phrase else "medium")

        low_c = content.lower()
        if any(w in low_c for w in ["urgent", "critical", "asap", "blocker", "dropping", "broken", "immediately"]):
            priority = "urgent"
            score = 92
        elif any(w in low_c for w in ["important", "client", "deck", "deploy", "security", "deadline", "tomorrow", "today"]):
            priority = "high"
            score = 78
        elif any(w in low_c for w in ["nice to have", "eventually", "minor", "cleanup"]):
            priority = "low"
            score = 35
        else:
            priority = "medium"
            score = 58

        proj = "General"
        for kp in known_projects:
            if any(tok.lower() in low_c for tok in kp.split() if len(tok) > 3):
                proj = kp
                break
        if proj == "General":
            if any(w in low_c for w in ["api", "bug", "test", "deploy", "backend", "webhook", "readme", "code"]):
                proj = "Engineering Sprint" if "Engineering Sprint" in known_projects else "Engineering"
            elif any(w in low_c for w in ["client", "deck", "onboarding", "proposal", "meeting"]):
                proj = "Client Onboarding" if "Client Onboarding" in known_projects else "Client Work"

        est = 45 if any(w in low_c for w in ["deck", "build", "patch", "benchmark", "design"]) else 25

        extracted.append(
            ExtractedTaskDraft(
                title=clean_title,
                description=content,
                owner=owner,
                due_date=due_iso,
                original_date_phrase=orig_phrase,
                due_date_confidence=conf,
                priority=priority,
                priority_score=score,
                estimated_minutes=est,
                project_suggestion=proj,
                source_quote=sent[:180],
            )
        )

    summary_parts = [
        f"Processed {source_type.replace('_', ' ')} with {len(extracted)} action item(s)"
        + (f" and {len(decisions)} key decision(s)." if decisions else ".")
    ]
    if extracted:
        owners = sorted({t.owner for t in extracted if t.owner != "Unassigned"})
        if owners:
            summary_parts.append(f"Assigned owners include {', '.join(owners)}.")

    validated, warnings = validate_and_normalize_tasks(
        extracted, raw_text, ref_date.isoformat()
    )
    return inferred_title, " ".join(summary_parts), decisions, validated, "local_fallback", warnings


async def generate_daily_schedule(
    tasks: list[dict[str, Any]],
    target_date: str,
    workday_start: str,
    workday_end: str,
    api_key_override: Optional[str] = None,
) -> DailyScheduleResponse:
    pending = [t for t in tasks if t["status"] != "completed"]
    pending.sort(key=lambda x: (-int(x.get("priority_score", 50)), x.get("due_date") or "9999-12-31"))
    top_tasks = pending[:7]

    api_key = (api_key_override or settings.gemini_api_key or "").strip()
    if api_key and top_tasks:
        system_instruction = (
            "You are Clarify AI's daily planner. Create a realistic time-blocked schedule "
            f"for {target_date} between {workday_start} and {workday_end}. "
            "Include a short midday break. Return JSON:\n"
            '{"strategy_summary": "string", "blocks": [{"start_time": "HH:MM", "end_time": "HH:MM", '
            '"task_id": int|null, "title": "string", "priority": "string", '
            '"category": "deep_work|follow_up|quick_win|break", "rationale": "string"}]}'
        )
        try:
            parsed = await _call_gemini_json(
                prompt=json.dumps(
                    [
                        {
                            "id": t["id"],
                            "title": t["title"],
                            "priority": t["priority"],
                            "priority_score": t["priority_score"],
                            "due_date": t["due_date"],
                            "estimated_minutes": t["estimated_minutes"],
                        }
                        for t in top_tasks
                    ]
                ),
                system_instruction=system_instruction,
                api_key=api_key,
            )
            blocks = [ScheduleBlock(**b) for b in parsed.get("blocks", [])]
            if blocks:
                return DailyScheduleResponse(
                    target_date=target_date,
                    strategy_summary=parsed.get("strategy_summary", "Prioritised schedule generated by Gemini."),
                    blocks=blocks,
                    ai_provider="gemini",
                )
        except Exception:
            pass

    # Deterministic fallback time-blocker
    blocks: list[ScheduleBlock] = []
    start_h, start_m = map(int, workday_start.split(":"))
    cursor = datetime(2026, 1, 1, start_h, start_m)
    break_added = False

    for t in top_tasks:
        if not break_added and cursor.hour >= 12:
            b_end = cursor + timedelta(minutes=30)
            blocks.append(
                ScheduleBlock(
                    start_time=cursor.strftime("%H:%M"),
                    end_time=b_end.strftime("%H:%M"),
                    task_id=None,
                    title="Midday Recharge & Inbox Triage",
                    priority="medium",
                    category="break",
                    rationale="Protects afternoon focus after morning deep work.",
                )
            )
            cursor = b_end + timedelta(minutes=10)
            break_added = True

        dur = max(15, min(90, int(t.get("estimated_minutes") or 30)))
        end_dt = cursor + timedelta(minutes=dur)
        cat = "deep_work" if dur >= 40 or t["priority"] in ("urgent", "high") else "quick_win"
        if "send" in t["title"].lower() or "email" in t["title"].lower():
            cat = "follow_up"

        blocks.append(
            ScheduleBlock(
                start_time=cursor.strftime("%H:%M"),
                end_time=end_dt.strftime("%H:%M"),
                task_id=t["id"],
                title=t["title"],
                priority=t["priority"],
                category=cat,
                rationale=f"Priority score {t['priority_score']}/100"
                + (f" · Due {t['due_date']}" if t.get("due_date") else ""),
            )
        )
        cursor = end_dt + timedelta(minutes=10)

    return DailyScheduleResponse(
        target_date=target_date,
        strategy_summary=(
            f"Scheduled {len([b for b in blocks if b.task_id])} highest-impact tasks starting with "
            "urgent/overdue items during peak morning focus."
            if blocks
            else "No pending tasks to schedule—enjoy the clear runway!"
        ),
        blocks=blocks,
        ai_provider="local_fallback",
    )


async def answer_question_from_notes(
    question: str,
    notes: list[dict[str, Any]],
    tasks: list[dict[str, Any]],
    api_key_override: Optional[str] = None,
) -> AskNotesResponse:
    api_key = (api_key_override or settings.gemini_api_key or "").strip()
    if api_key and (notes or tasks):
        context_payload = {
            "notes": [
                {
                    "id": n["id"],
                    "title": n["title"],
                    "reference_date": n["reference_date"],
                    "summary": n["summary"],
                    "raw_text": n["raw_text"][:1500],
                }
                for n in notes[:12]
            ],
            "tasks": [
                {
                    "id": t["id"],
                    "note_id": t["note_id"],
                    "title": t["title"],
                    "owner": t["owner"],
                    "due_date": t["due_date"],
                    "status": t["status"],
                    "priority": t["priority"],
                }
                for t in tasks[:30]
            ],
        }
        system_instruction = (
            "You are Clarify AI's grounded knowledge assistant. Answer the user's question "
            "strictly from the provided notes and tasks. Return JSON:\n"
            '{"answer": "clear concise answer", "citations": [{"note_id": int, "title": "string", "relevance_snippet": "string"}]}'
        )
        try:
            parsed = await _call_gemini_json(
                prompt=f"Question: {question}\n\nContext:\n{json.dumps(context_payload)}",
                system_instruction=system_instruction,
                api_key=api_key,
            )
            citations = [NoteCitation(**c) for c in parsed.get("citations", [])]
            return AskNotesResponse(
                answer=parsed.get("answer", "No relevant details found in your notes."),
                citations=citations,
                ai_provider="gemini",
            )
        except Exception:
            pass

    # Deterministic keyword & entity retrieval fallback
    q_tokens = {
        tok
        for tok in re.findall(r"[a-zA-Z0-9]{3,}", question.lower())
        if tok not in {"what", "when", "where", "which", "about", "from", "with", "that", "this", "have", "does"}
    }

    matched_tasks = []
    for t in tasks:
        blob = f"{t['title']} {t['description']} {t['owner']} {t['status']} {t['priority']}".lower()
        score = sum(1 for tok in q_tokens if tok in blob)
        if "overdue" in question.lower() and t.get("is_overdue"):
            score += 3
        if score > 0:
            matched_tasks.append((score, t))
    matched_tasks.sort(key=lambda x: -x[0])

    citations: list[NoteCitation] = []
    seen_notes: set[int] = set()
    for n in notes:
        blob = f"{n['title']} {n['summary']} {n['raw_text']}".lower()
        if any(tok in blob for tok in q_tokens):
            seen_notes.add(n["id"])
            citations.append(
                NoteCitation(
                    note_id=n["id"],
                    title=n["title"],
                    relevance_snippet=n["summary"][:160],
                )
            )

    if matched_tasks:
        lines = [
            f"• **{t['title']}** (Owner: {t['owner']}, Status: {t['status']}"
            + (f", Due: {t['due_date']}" if t.get("due_date") else "")
            + ")"
            for _, t in matched_tasks[:5]
        ]
        answer = "Here is what I found across your notes and tasks:\n" + "\n".join(lines)
    elif citations:
        answer = f"I found {len(citations)} relevant note(s): " + "; ".join(
            f"{c.title} — {c.relevance_snippet}" for c in citations[:3]
        )
    else:
        answer = "I couldn't find any notes or tasks matching that query yet. Try pasting a meeting note or broadening your keywords."

    return AskNotesResponse(
        answer=answer,
        citations=citations[:4],
        ai_provider="local_fallback",
    )
