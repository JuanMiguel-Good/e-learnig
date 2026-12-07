# Project memory

## Product intent & audience

- Exam/assessment & training platform (Vite + React app with Node.js starter origins) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Additional domain concepts: courses/capacitaciones with assignments, attendance signatures, and completion tracking; used for company-wide stats (e.g. training-metric videos/summaries).
- Working language of product copy: Spanish (UI labels like "Sin intentos disponibles", "Gestionar reintentos"). Users also ask data questions in Spanish.

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.
- Aggregate metrics are surfaced as quotable Spanish sentences (e.g. "Durante 2026, cada persona completó un promedio de X capacitaciones") — suggests storytelling/reporting use cases, possibly for internal videos.

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions.
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive or permission-granting actions.
- Participant flows favor explicit status messaging with action buttons and progress indicators (attempt X of Y).
- Preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Retry model: **resolved simply** — user increased the max attempts configured on the evaluation rather than building a round-grant feature. Non-approved participants who exhausted attempts can continue immediately; prior attempts preserved; approved participants stay locked; applied evaluation-wide (not individually selective).
- No code or DB changes were required for the retry solution; the planned "new round" feature and additive SQL migration are **shelved**.
- Certificate flow gated on passing status regardless of attempts used.
- Framework: vite-react (Node.js backend starter).
- Persistence via the app's **external Supabase instance** — confirmed, not Bolt's integrated database. Local storage is not an acceptable fallback. Bolt tooling cannot access this external connection; any SQL must be run by the user in the external project's SQL Editor.
- Known Supabase tables inferred from queries drafted: `certificates` (with `user_id`, `course_id`, `completion_date`), `course_assignments` (`assigned_at`), `attendance_signatures` (`signed_at`), `users` (`first_name`, `last_name`) — table/column names still unverified against the real schema.
- Data-safety protocol stands for any future DB work: read-only inspection first; additive-only migrations; no drops/renames/deletes of attempt history; user backs up DB first; proposed SQL shown for review/approval before execution; never request credentials.
- Metric definitions: distinguish "capacitaciones completadas" (preferred for outcomes reporting), "asignadas" (reach), and "con asistencia" (includes non-certificate activities).

## Open questions & assumptions

- Increasing attempts applies evaluation-wide to non-approved participants; assume per-participant selective re-enabling is not currently required.
- If a participant again exhausts attempts, repeat by raising the attempt count (assume acceptable); revisit round-grant feature only if selective control is later needed.
- Assumption: evaluations may have differing max attempt counts.
- Assumption: table/column names in drafted stats queries (`certificates.completion_date`, `course_assignments`, `attendance_signatures`) need verification against the actual Supabase schema before user runs them.
- Open: whether per-person averages should exclude participants with zero completions (current queries count only active completers).