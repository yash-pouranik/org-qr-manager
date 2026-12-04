# Architecture & Implementation Plan: Assessment System (10 Dec Launch Edition)

**Document:** `plan-assessment.md`  
**Version:** 3.0 (Bulletproof 6-Day Scope — 800+ Participants / 10 Dec Target)  
**Date:** December 4, 2026  
**Domains:**  
- **UI Portal (Vercel CDN):** `https://tools.gitaforlife.net`  
- **Backend API (Render Starter — Single Always-On Instance):** `https://qr.gitaforlife.net`  

---

## 1. Critical Architectural Revisions (v3.0)

1. **No BullMQ / No Two-Stage MQ:**
   - 800 users is ~15 req/sec at login burst and a few hundred submits/minute — a **single always-on Node process** + Redis/in-memory cache handles this cleanly without worker failure modes.
   - **Inline Scoring at Submit:** MCQ scoring takes microseconds; grade inline on `POST /submit` and write once.
   - **Append-Only Raw Answer Log:** Every per-question answer is stored in an append-only raw log / draft state before final submit so no response is ever lost and re-scoring is always possible.
   - **Real Bottleneck = urBackend DB Path:** Load-test `urBackend` write rate limits and connection pooling on Dec 8.
2. **Hosting Rule:**
   - Run on a **single always-on Render Starter ($7/mo)** instance for launch week (no free-tier sleep, no UptimeRobot hack, no multi-instance in-memory cache divergence).
3. **One Question at a Time + Server-Computed Deadlines:**
   - **Never** send all questions upfront; `GET /next` or `POST /start` serves **only the current question** (and returns nothing before `start_at`).
   - Server computes and stores `question_deadline = now + time_limit_seconds` when serving a question. Answers are accepted only if `now <= question_deadline + 5s grace`.
   - **`end_at` Definition:** `end_at` is the **last allowed start time**. Once a participant starts before `end_at`, they get their full per-question durations even if they finish slightly after `end_at`.
4. **Cut for Post-Dec-10 (Not on Critical Path):**
   - Multi-Tool Hub & Sidebar overhaul (keep a simple `/assessments` nav entry for Dec 10; full hub refactor after launch).
   - 1-click Dynamic QR linking.
   - In-app Human Text Review Portal (for v1: either run **MCQ-only**, or if Short/Long Text is included, store raw text answers and **export CSV to grade in a sheet**).

---

## 2. Bug Fixes & Strict Data Rules

| Area | Rule / Fix |
| :--- | :--- |
| **Phone Normalization** | Strip all non-digits (`phone.replace(/\D/g, '')`), then take the **last 10 digits** (`.slice(-10)`). Prevents corrupting genuine 10-digit numbers starting with `91`. |
| **CSV Duplicate Handling** | Enforce unique `(assessment_id, phone_normalized)` (and `email_normalized` when phone absent). Reject & report duplicate rows in the CSV import summary. |
| **TTL Expiry Bug Fix** | Set `expires_at = end_at + 7 days` (NOT `created_at + 7 days`), so participants imported a week early never vanish before Dec 10. |
| **PII Retention** | `assessment_submissions` retains `name`, `phone`, `email` for winner verification; purge or hash PII after winners are contacted. |
| **Double Submit / Session** | Unique index on `(assessment_id, participant_id)` in `assessment_submissions`. Re-verifying with the same phone/email **resumes the existing active session** instead of creating a second one. |
| **Lock After Publish** | Once `status === 'published'` (or live), **lock questions, options, and correct answers** so mid-test edits cannot corrupt scoring or cache. |
| **`mcq_multiple` Scoring** | **All-or-nothing:** Full `points` only if the selected option IDs match the exact set of correct option IDs; otherwise `0`. **No negative marking.** |
| **Identity Trade-off** | Common link + Phone/Email without OTP is accepted for low-friction entry; consciously noted as a trade-off if high-value prizes are involved. |
| **Question Shuffling** | Configurable `shuffle_questions`: if enabled (recommended for hall/in-person tests), store a deterministic per-participant `question_order: string[]` on the session so resume preserves exact order. |

---

## 3. Database Design (MongoDB via urBackend)

### 3.1 `assessments`
- `id`, `title`, `description`, `slug` (unique), `department_id`, `department_name`, `created_by`
- `status`: `'draft' | 'published' | 'closed' | 'archived'` *(questions locked once `published`)*
- `settings`: `{ start_at, end_at, shuffle_questions, allow_retake: false, negative_marking: false }`
- `total_questions`, `total_points`, `total_submissions`, `created_at`, `updated_at`

### 3.2 `assessment_questions`
- `id`, `assessment_id` (indexed), `order_index`
- `question_type`: `'mcq_single' | 'mcq_multiple' | 'short_text' | 'long_text'`
- `question_text`, `time_limit_seconds` (per-question timer; `0` = untimed), `points`
- `options`: `[{ id, text, is_correct }]` *(stripped on all public responses; never sent to client)*

### 3.3 `assessment_participants` *(TTL = `end_at + 7 days`)*
- `id`, `assessment_id` (indexed), `department_id`
- `name` (required), `phone`, `phone_normalized` (last 10 digits), `email`, `email_normalized` *(at least one of `phone` or `email` required)*
- Unique index: `(assessment_id, phone_normalized)` (partial/sparse for non-empty)
- `session_token`, `status`: `'invited' | 'started' | 'completed'`
- `question_order`: `string[]` (supports shuffled or sequential order cleanly across resume)
- `current_question_index`, `current_question_deadline` (server UTC timestamp), `started_at`, `completed_at`
- `expires_at` (**TTL Index `expireAfterSeconds: 0`** → `end_at + 7 days`)

### 3.4 `assessment_submissions` *(Permanent + Append-Only Raw Log)*
- Unique index: `(assessment_id, participant_id)` *(prevents double submit)*
- `id`, `assessment_id`, `department_id`, `participant_id`
- `participant`: `{ name, phone, email }`
- `raw_answers`: append-only array `[{ question_id, selected_option_ids, text_answer, time_spent_seconds, timed_out, answered_at }]`
- `auto_score`, `max_score`, `percentage`, `has_text_questions`
- `status`: `'graded' | 'needs_sheet_review'`
- `total_time_seconds`, `submitted_at`

---

## 4. Test-Day Ops & APIs

### 4.1 Admin Test-Day Controls
- **Reset Attempt (`POST /api/admin/assessments/:id/participants/:participantId/reset`):** Resets participant `status` back to `'invited'`, clears `current_question_index` / `current_question_deadline` / existing submission if needed so they can restart if their phone died or network dropped.
- **Extend `end_at` (`PATCH /api/admin/assessments/:id/extend`):** Live-extends `settings.end_at` without touching locked questions.
- **Leaderboard & CSV Export (`GET /api/admin/assessments/:id/export`):** Exports `Name, Phone, Email, Score, Max Score, Percentage, Total Time (s), Status` + individual text responses for sheet grading if applicable.

### 4.2 Public Participant Flow (`/a/:slug`)
1. `POST /api/public/assessments/:slug/verify`
   - Enforces server clock: rejects before `start_at` (`upcoming` countdown) and after `end_at` for new starts (`closed`).
   - Normalizes phone (last 10 digits) or email, matches `assessment_participants`.
   - If `status === 'completed'`, blocks re-entry (unless Admin reset attempt).
   - If `status === 'started'`, **resumes existing session** at `current_question_index` with remaining server time.
   - Returns **only the current question** (no `is_correct`) + `question_deadline` + `server_now`.
2. `POST /api/public/assessments/:slug/answer`
   - Validates `now <= current_question_deadline + 5s grace`.
   - Appends raw answer to `raw_answers` (Redis + persistent DB log).
   - Advances `current_question_index`, sets next `current_question_deadline = now + next_question.time_limit_seconds`, and returns the **next single question** (or `{ done: true }` on last question).
3. `POST /api/public/assessments/:slug/submit`
   - Idempotent (guarded by unique `(assessment_id, participant_id)`).
   - Scores `mcq_single` & `mcq_multiple` (all-or-nothing, no negative marking) **inline on server**.
   - Persists `assessment_submissions`, marks participant `'completed'`.
   - Returns *"Thank you! We will contact the winners."* (zero scores or answers leaked).

---

## 5. 6-Day Execution Roadmap (Dec 4 → Dec 10)

| Dates | Milestone | Deliverables |
| :--- | :--- | :--- |
| **Dec 4–5** | **Builder, CSV & Normalization** | `assessments`, `assessment_questions`, `assessment_participants` APIs & Admin UI; CSV importer with last-10-digit phone normalization & duplicate row rejection; publish lock; `end_at + 7d` TTL. |
| **Dec 6** | **Public Runner & Server Timers** | `/a/:slug` phone/email gate, 1-question-at-a-time serving, server-computed `question_deadline` + 5s grace, session resume on refresh/new device, Redis/in-memory cache. |
| **Dec 7** | **Scoring, Ops & Results** | Inline MCQ grading (all-or-nothing), append-only raw log, unique `(assessment_id, participant_id)` guard, Admin **Reset Attempt** & **Extend `end_at`**, Leaderboard + CSV export. |
| **Dec 8** | **Load Test & Mobile Dry Run** | Simulate 800-user burst specifically testing **urBackend write rate limits & pooling** + real 10-person mobile dry run. |
| **Dec 9** | **Code Freeze** | Zero feature changes; lock production config on Render Starter ($7) + Vercel. |
| **Dec 10** | **Launch** | Live Assessment Day. |
