# Project memory

## Product intent & audience

- Exam/assessment platform (Vite + React app with Node.js starter origins) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Working language of product copy: Spanish (UI labels like "Sin intentos disponibles", "Gestionar reintentos").

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions.
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive or permission-granting actions (e.g., "Habilitar nueva ronda").
- Participant flows favor explicit status messaging with action buttons and progress indicators (round N, attempt X of Y).
- Pattern preferred: preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Retry model: round-based reattempts. Admins grant a "new round" per participant/evaluation rather than resetting attempts; prior attempts and scores are preserved for audit.
- New round grants the full initially configured attempt count for that evaluation (confirmed).
- Round grants can be issued by both global admins and company-level responsible users (confirmed); company responsibles see only their own company's participants.
- Only non-approved participants can be re-enabled; approved ones stay locked. Validation happens server-side (Supabase) before accepting new attempts, not just on screen load.
- Each round authorization records: evaluation, participant, round number, allowed attempts, grant date, granting admin.
- Guards needed against duplicate concurrent round creation.
- Certificate flow gated on passing status regardless of rounds used.
- Framework: vite-react (Node.js backend starter).
- Persistence via the app's **external Supabase instance** — confirmed, not Bolt's integrated database. Local storage is not an acceptable fallback. Bolt tooling cannot access this external connection: schema migrations must be run by the user in the external project's SQL Editor; data-mutating features must be blocked until verified.

## Open questions & assumptions

- Assumption: multiple rounds per participant are allowed (participant may exhaust round 2 and need another grant).
- Assumption: evaluations may have differing max attempt counts per round.
- Pending implementation: new-round grant feature for both admin profiles, deferred pending execution of the SQL migration in the external Supabase by the user.