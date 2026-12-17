# Project memory

## Product intent & audience

- Exam/assessment & training platform (Vite + React app with Node.js starter origins) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Domain concepts: courses/capacitaciones with assignments, attendance signatures, completion tracking; company-wide stats.
- Activity types: courses with lessons, direct evaluations, signature-only (attendance-list) activities — each with distinct status treatment.
- Working language of product copy and user data queries: Spanish.

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.
- Aggregate metrics surfaced as quotable Spanish sentences for storytelling/reporting (internal video content use case).

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions.
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive actions.
- Participant flows favor explicit status messaging with action buttons and progress indicators (attempt X of Y).
- Reports (on-screen and Excel) use a single normalized "Seguimiento (%)" column plus an activity-type column ("Curso", "Evaluación", "Lista de asistencia"):
  - Courses: real lesson percentage.
  - Evaluations: 0% until approved, 100% once approved.
  - Attendance lists: 0% pending signature, 100% signed.
- Keep complementary status columns (evaluation: no iniciada / pendiente / aprobada / no aprobada / intentos agotados; attendance: firmado / pendiente de firma) alongside the percentage.
- Preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Normalized single-column progress decision (replaces earlier "No aplica / avoid 0%" approach): with the activity-type column present, 0% on an attendance list reads as "not signed yet", so one percentage column is unambiguous. Presentation-only change; no Supabase schema change needed.
- Totals ("Completados"/"Pendientes") computed from real status, not percentage: signed list = completed; approved evaluation with pending required signature = not fully finished.
- Retry model: resolved by increasing the evaluation's max attempts; no round-grant feature or SQL migration (shelved). Applied evaluation-wide.
- Certificate flow gated on passing status regardless of attempts used; signature-only activities kept outside certificate/evaluation logic.
- Framework: vite-react (Node.js backend starter).
- Persistence via the app's **external Supabase instance** (not Bolt's integrated DB, no local-storage fallback). Bolt tooling cannot access it; SQL must be run by the user in the external project's SQL Editor.
- Known/assumed Supabase tables: `certificates` (`user_id`, `course_id`, `completion_date`), `course_assignments` (`assigned_at`), `attendance_signatures` (`signed_at`), `users` (`first_name`, `last_name`) — names unverified against real schema.
- Data-safety protocol: read-only inspection first; additive-only migrations; no drops/renames/deletes of attempt history; user backs up first; SQL shown for approval; never request credentials.
- Metric definitions: distinguish "capacitaciones completadas" (preferred for outcomes), "asignadas" (reach), "con asistencia" (includes non-certificate activities).
- Name-frequency stats (video use case): name splitting in SQL via `regexp_split_to_table` on `users.first_name` (filter articles like "de", "del", "la"); no gender field in `users`, so neutral "nombres más frecuentes registrados" framing.

## Open questions & assumptions

- Assume per-participant selective re-enabling of attempts is not required; repeat fix by raising attempt count if needed.
- Assumption: evaluations may have differing max attempt counts.
- Assumption: table/column names in drafted stats queries need verification against the actual Supabase schema.
- Open: whether per-person averages should exclude participants with zero completions.
- Open: whether a gender field might be added later for segmented name stats.
- Open: whether signature is mandatory for every evaluation (assumed yes for the "approved but unsigned ≠ finished" rule).