# Project memory

## Product intent & audience

- Exam/assessment platform (Node.js starter evolved into a Vite + React app) with participants, admins, and company-level roles.
- Core flow: evaluations with limited attempts; certificates issued only after passing; admin-managed participants.
- Working language of product copy: Spanish (UI labels like "Sin intentos disponibles", "Gestionar reintentos").

## Brand personality & voice

- UI copy in Spanish, clear and instructional; friendly but formal tone suited to a compliance/training context.

## Visual design & UX direction

- Tailwind CSS + Lucide React icons per `.bolt/prompt` conventions (no restatement here).
- Admin panels favor state-grouped lists (approved / in progress / attempts available / exhausted) with multi-select and confirmation dialogs before destructive or permission-granting actions.
- Participant flows favor explicit status messaging with action buttons (e.g., empty state → request/retake) and progress indicators (round N, attempt X of Y).
- Pattern preferred: preserve full attempt history visually; never silently reset or delete results.

## Decisions, constraints & rationale

- Retry model chosen: round-based reattempts. Admins grant a "new round" per participant/evaluation rather than resetting attempts; prior attempts and scores are preserved for audit.
- Only non-approved participants can be re-enabled; approved ones stay locked. Validation happens server-side before accepting new attempts, not just on screen load.
- Each round authorization records: evaluation, participant, round number, allowed attempts, grant date, granting admin.
- Action restricted to authorized admin profiles; guards needed against duplicate concurrent round creation.
- Certificate flow gated on passing status regardless of rounds used.
- Framework: vite-react (Node.js backend starter).

## Open questions & assumptions

- Does a new round grant the full configured attempt count (e.g., another 3) or a single additional attempt? Unresolved.
- Who can grant reattempts: only global admins or also company-level responsible users? Unresolved.
- Assumption: multiple rounds per participant are allowed (participant may exhaust round 2 and need another grant).
- Assumption: evaluations may have differing max attempt counts per round.