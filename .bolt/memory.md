# Project memory

## Product intent & audience

- Exam/assessment & training platform (Vite + React app with Node.js starter origins) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Additional domain concepts: courses/capacitaciones with assignments, attendance signatures, and completion tracking; used for company-wide stats.
- Working language of product copy and user data queries: Spanish.

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.
- Aggregate metrics are surfaced as quotable Spanish sentences for storytelling/reporting — user is preparing internal video content (e.g. top frequent names, training averages).

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions.
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive actions.
- Participant flows favor explicit status messaging with action buttons and progress indicators (attempt X of Y).
- Preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Retry model: resolved by increasing the evaluation's max attempts; no round-grant feature or SQL migration (shelved). Non-approved participants can continue immediately; approved stay locked; applied evaluation-wide.
- Certificate flow gated on passing status regardless of attempts used.
- Framework: vite-react (Node.js backend starter).
- Persistence via the app's **external Supabase instance** (not Bolt's integrated DB, no local-storage fallback). Bolt tooling cannot access it; SQL must be run by the user in the external project's SQL Editor.
- Known/assumed Supabase tables: `certificates` (`user_id`, `course_id`, `completion_date`), `course_assignments` (`assigned_at`), `attendance_signatures` (`signed_at`), `users` (`first_name`, `last_name`) — names unverified against real schema.
- Data-safety protocol: read-only inspection first; additive-only migrations; no drops/renames/deletes of attempt history; user backs up first; SQL shown for approval; never request credentials.
- Metric definitions: distinguish "capacitaciones completadas" (preferred for outcomes), "asignadas" (reach), "con asistencia" (includes non-certificate activities).
- Name-frequency stats (video use case): name splitting done in SQL via `regexp_split_to_table` on `users.first_name` (first token may be compound names — split on whitespace, filter articles/dicles like "de", "del", "la"); ordering by count with `LIMIT` only when top-N is wanted. **`users` has no gender field**, so splitting top names by gender was ruled out as unreliable — presentation uses a neutral "nombres más frecuentes registrados" framing.

## Open questions & assumptions

- Assume per-participant selective re-enabling of attempts is not required; repeat fix by raising attempt count if needed.
- Assumption: evaluations may have differing max attempt counts.
- Assumption: table/column names in drafted stats queries need verification against the actual Supabase schema before user runs them.
- Open: whether per-person averages should exclude participants with zero completions.
- Open: whether a gender field might be added later for segmented name stats.