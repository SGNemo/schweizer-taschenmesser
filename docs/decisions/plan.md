# Decisions – Day and week planning (`planner`)

Index: [DECISIONS](../DECISIONS.md). Concept and prototype: [design/plan/CONCEPT.md](../design/plan/CONCEPT.md), packages: design/plan/PACKAGES.md (removed 2026-11-10, in the git history).

New decisions go into the matching topic file as one bullet (not into this index).

- [plan-contract](plan-contract.md) – Own module `planner`; source contract `contributions.plannable`; every open ToDo plannable; idempotent write-back, one `undoable`; pure engine in `core/plan/`; no `aiSchema`; AI planning from the chat by per-chat opt-in (2026-12-07)
- [plan-wochenende](plan-wochenende.md) – „Wochenende retten“ in the planner: „Rest verteilen“, „Als Pause …“ (`onRemove`), day parts, a deadline's hour (`due.time`, opt-in reminder)
- [plan-package-1](plan-package-1.md) – Plan in the calendar = one chip per day; calm by construction; package 1 scope and as built
- [plan-packages-2-5](plan-packages-2-5.md) – One field for entering and saying (2); more sources without write-back (3); Heute follows the plan; stage 1 in the planner field (4); optional windows (5); folded waiting group („Kopf leer“)
- [plan-hub](plan-hub.md) – Planner hub („Der Tag als Blatt“): sheet, week band and context column (D2); field first, the plus on the phone (D3); no filled action in the head
- [plan-links](plan-links.md) – One link contract between modules: `EntityLink`, `contributions.linkTarget`, `resolveLink` (planner hub)
- [plan-hub-2](plan-hub-2.md) – Planner hub 2: principle 1 as a gate (8 and 7 struck), one thing one home, panels mounted in the row, steps at the source, topic as links, piles on offer, kinds by a visible line
- [plan-sources](plan-sources.md) – Plan sources beyond ToDos: lists on request, pantry links, deadlines (subscriptions, vault with category titles only), time-tracking `ref`, gifts, requested ToDos
- [plan-rethink](plan-rethink.md) – The plan is laid, not computed: placements stay, the engine proposes on request, tab „Noch offen“, lock on the row, one-time migration
- [plan-tag-kippt](plan-tag-kippt.md) – Use case „Tag kippt“: „Plan einfügen“, „Nur das hier …“ with „Nächste Wochen“ and the start line, „Kleiner machen …“, the goal line, „Plan als Text kopieren“, „heute nur …“
- [plan-day-room](plan-day-room.md) – Day room: overview and room as two modes, routines as a folding group, the re-entry pass with bulk „schon erledigt“, done-today and closing a day
- [plan-check-in](plan-check-in.md) – Daily check-in: energy (and medication on request) in today's room; „Wenig“ makes today count with less time; answers device-local, never in AI context
