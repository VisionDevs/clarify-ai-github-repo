# AI Validation & Error-Handling Log

> **Assessment Requirement:** Document an instance where AI got something wrong and explain how it was handled.

Building reliable AI software requires treating LLM outputs as **untrusted external input** rather than ground truth. Below are three concrete failure modes observed while testing note extraction with LLMs and the deterministic guardrails implemented in `backend/app/ai_service.py` to resolve them.

---

## Case 1: Relative Date Drift & Past-Date Hallucination (Primary Case)

### What the AI Got Wrong
When given a messy meeting transcript containing relative time phrases without an explicit year—such as:
> *"Thabo: Let's ship the payment webhook fix by next Friday, and Sarah will send the client deck tomorrow morning."*

The LLM occasionally:
1. Resolved `"next Friday"` using its training-cutoff year (e.g., `2024-xx-xx` or `2025-xx-xx`) instead of the current date (`2026-12-16`).
2. Confused `"this Friday"` vs. `"next Friday"` inconsistently across runs, or invented a date when only `"soon"` or `"ASAP"` was stated.

### How It Was Handled
1. **Prompt Anchoring:** Every extraction call injects the exact `reference_date` (`YYYY-MM-DD`, day of week) in the system instruction.
2. **Schema-Level Provenance:** The Pydantic extraction schema requires both `due_date` (`YYYY-MM-DD | null`) **and** `original_date_phrase` (`str | null`) plus `due_date_confidence` (`high | medium | low`).
3. **Deterministic Post-Processing Validator (`_validate_and_normalize_date`):**
   - Rejects any extracted `due_date` that is not a valid ISO `YYYY-MM-DD` date.
   - Flags or nullifies dates more than 365 days in the past relative to `reference_date` (catching model training-cutoff year drift).
   - If `original_date_phrase` is vague (`"ASAP"`, `"soon"`, `"eventually"`), clears `due_date` to `null` and sets `due_date_confidence = "low"` instead of letting the model guess an arbitrary calendar date.
   - Cross-checks explicit weekday phrases (`"tomorrow"`, `"today"`, `"next Monday"`) against Python's `datetime` calendar math.

---

## Case 2: Rhetorical Chatter & Conditional Statements Misclassified as Tasks

### What the AI Got Wrong
In unstructured voice transcripts, speakers often make offhand remarks or conditional questions:
> *"Imagine if we rebuilt the whole billing engine in Rust haha. Also, should we maybe look into dark mode next quarter?"*

Early prompts extracted `"Rebuild billing engine in Rust"` and `"Look into dark mode"` as high-priority action items with no owner.

### How It Was Handled
1. **Negative Examples & Strict Inclusion Criteria in Prompt:** Explicitly instructs the model to ignore jokes, hypotheticals, and open questions unless someone commits to an investigation/action.
2. **Verbatim `source_quote` Requirement:** Every extracted task must include the exact substring from the original note that justifies it. If `source_quote` cannot be matched (fuzzy/substring check) against the input text, the task is flagged for review.
3. **Human-in-the-Loop Staging:** Parsed tasks are returned to a **Staging Review Panel** in the UI before being committed to the database, allowing the user to uncheck false positives or edit owners/dates in one click.

---

## Case 3: Graceful Degradation on Malformed JSON or API Outages

### What the AI Got Wrong
On very long transcripts or rate-limited API responses, raw text completions can occasionally return markdown-fenced JSON (` ```json ... ``` `), truncated JSON, or HTTP `429`/`503` errors.

### How It Was Handled
1. **Strict JSON Mode:** Uses Gemini's `responseMimeType: "application/json"` with an explicit `responseSchema`.
2. **Defensive Parsing & Local Fallback:** Strips markdown fences if present, validates against Pydantic `NoteExtractionResult`, and automatically falls back to the deterministic local NLP parser if the API is unreachable or unconfigured—guaranteeing the user never loses their pasted notes.
