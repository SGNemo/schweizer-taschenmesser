# Decisions – Day and week planning – day room (re-entry, the day as a place to work, routines in the plan)

Part of [plan](plan.md). Index of areas: [DECISIONS](../DECISIONS.md). Design: [design/planner-day-room](../design/planner-day-room/README.md). Packages add their bullets below.

- 2026-11-28 (design): the planner page has two modes on one route – overview (`?week=`) for seeing, laying and moving, and the day room (`?day=`) for working; on today and later days ticks, fans and rounds exist only in the room; „Noch offen“, days before today and „Noch ohne Tag“ keep theirs. Why: the day was one block among nine, and work happened on a separate focus page.
- 2026-11-28 (maintainer): bare `/planner` opens today's room; a setting switches to the week.
- 2026-11-28 (maintainer): routines stand on their day unless switched off; a habit shows only once switched on. The day of a routine's turn is the routine's own rule and is never stored, so „nothing moves by itself“ holds.
- 2026-11-28 (design): „schon erledigt“ for several is one planner action that calls each source's `onDone` in one undo entry; the planner writes nothing of its own. Invoices get `onDone` = `markPaid` (paid in full, today) – this supersedes „invoices have no `onDone`“ ([plan-packages-2-5](plan-packages-2-5.md)) and „money rows get an action, never a tick“ ([plan-links](plan-links.md)), because the maintainer's brief asks for „Rechnung bezahlt“ as part of one move; named price: the paid date is today. Sources that need a choice to finish get no tick.
- 2026-11-28 (design): the re-entry pass stores nothing synced and shows no number of days; its offer is read from synced rows only (things on days before today), so devices agree; „new“ is a device-local label.
- 2026-11-28 (design): habits join the plan more narrowly than routines – off until switched on, ticked only on today, never moved or locked, no calendar block or notification of their own.
- 2026-11-28 (design): the „Heute“ card reads the plan through a contribution kind of its own (`planToday`), not through `calendarItems`, so no plan title reaches the agenda, the tray or the assistant.
- 2026-11-28 (design): „Tag abschließen“ keeps its name and callers and becomes one sheet in today's room; „Rest verteilen“ stays the spreading of an overbooked day.
- 2026-11-28 (maintainer): this round decides behaviour only; look and final wording come from a separate design chat. The way picture stays living scenes' package and follows this round's package 5.
