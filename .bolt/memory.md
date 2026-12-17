# Project memory

## Product intent & audience

- Exam/assessment & training platform (Vite + React app with Node.js starter origins) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Domain concepts: courses/capacitaciones with assignments, attendance signatures, completion tracking; company-wide stats.
- Activities fall into distinct types: courses with lessons, direct evaluations, and signature-only (attendance-list) activities — each needs distinct status treatment.
- Working language of product copy and user data queries: Spanish.

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.
- Aggregate metrics surfaced as quotable Spanish sentences for storytelling/reporting (internal video content use case).

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions.
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive actions.
- Participant flows favor explicit status messaging with action buttons and progress indicators (attempt X of Y).
- Percentage progress shown only for lesson-based courses; avoid "0%" for non-lesson activities (can read as lack of progress). Use "No aplica"/"Solo firma" there.
- Participant report benefits from an activity-type column ("Curso", "Evaluación", "Lista de asistencia") plus a visible signature-status column ("Firmado" / "Pendiente de firma").
- Preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Retry model: resolved by increasing the evaluation's max attempts; no round-grant feature or SQL migration (shelved). Applied evaluation-wide.
- Certificate flow gated on passing status regardless of attempts used; signature-only activities kept outside certificate/evaluation logic.
- Framework: vite-react (Node.js backend starter).
- Persistence via the app's **external Supabase instance** (not Bolt's integrated DB, no local-storage fallback). Bolt tooling cannot access it; SQL must be run by the user in the external project's SQL Editor.
- Known/assumed Supabase tables: `certificates` (`user_id`, `course_id`, `completion_date`), `course_assignments` (`assigned_at`), `attendance_signatures` (`signed_at`), `users` (`first_name`, `last_name`) — names unverified against real schema.
- Data-safety protocol: read-only inspection first; additive-only migrations; no drops/renames/deletes of attempt history; user backs up first; SQL shown for approval; never request credentials.
- Metric definitions: distinguish "capacitaciones completadas" (preferred for outcomes), "asignadas" (reach), "con asistencia" (includes non-certificate activities).
- Signature-only distinction: base data already distinguishes activity type and per-participant signatures; the "0%" issue comes from applying lesson-percentage to non-lesson activities. Plan: per-type general states (course: no iniciado / en progreso / completado; evaluation: pendiente / aprobada / no aprobada o intentos agotados; attendance: pendiente de firma / firmado), Excel report must match on-screen states, and counters should count a signed attendance list as completed despite 0% progress.
- Edge case: a participant can pass an evaluation but still owe a signature — overall status must not show fully finished.
- Name-frequency stats (video use case): name splitting in SQL via `regexp_split_to_table` on `users.first_name` (filter articles like "de", "del", "la"); `users` has no gender field, so gender-split top names ruled out — neutral "nombres más frecuentes registrados" framing.

## Open questions & assumptions

- Assume per-participant selective re-enabling of attempts is not required; repeat fix by raising attempt count if needed.
- Assumption: evaluations may have differing max attempt counts.
- Assumption: table/column names in drafted stats queries need verification against the actual Supabase schema.
- Open: whether per-person averages should exclude participants with zero completions.
- Open: whether a gender field might be added later for segmented name stats.