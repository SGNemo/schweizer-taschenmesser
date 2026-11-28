# Hand-off 2b – habits can be ticked in the plan

Concept: [CONCEPT §3](../CONCEPT.md) „Habits join“, [CONCEPT-LINKS L4](../CONCEPT-LINKS.md). Words: COPY G4, G5, G8. Branch `feat/plan-habits`. After 2a. Data and privacy → `council`.

## Habits (`modules/habits`)

- `schema.ts`: `planner?: boolean` (undefined = **off**); `manifest.version` + empty migration; editor switch G8; convergence test.
- `plannable.ts` `list()` (today `[]`, line 40) for goals with `planner === true`, not archived:
  - `period: 'day'` → one item per scheduled day in the horizon (rest days list nothing): key `<id>:<date>`, `entityId`, `recurring`, `day`, title = the goal's name; minutes = its minutes **only when it keeps no block** (a habit has minutes, never a time of day: `habits/schema.ts:41-44`, `planner/days.ts:69`);
  - `period: 'week'` → one item `<id>:w<monday>` with `day = today` while this week's count is below the target; meta G5.
- `onDone(key)` – **only for today's turn** (a later day's member has no tick; `onDone` refuses a key whose date is not `today()` – for a weekly key `<id>:w<monday>`: whose Monday is not this week's – as `fitness/plannable.ts:70-71` does): writes today's log entry through the habit's repo. Count goal (`kind: 'count'`): today's entry is created with, or raised to, the daily target (undo restores the earlier count through the recorder); an entry already at the target shows the member as done. Weekly goal: one entry per day – once today's entry exists the member shows as done for today and a second tick does nothing.
- `onShowInPlan`, `planSwitches` (`daily` = scheduled every day); mark: `fallbackDay` = the next scheduled day.
- **No move, no lock:** habit members offer neither „Auf einen anderen Tag …“ nor the lock, so no stored row exists for a habit turn and nothing can vanish at midnight. „Als Nächstes“ (`asThing`, 2a) is allowed.
- **Block and member, never twice:** a goal with „Zeit im Plan freihalten“ still returns its block from `blocks()` (the minutes stay kept and count once – the member carries no minutes then); the planner shows the member in the routines group with the block's minutes in the meta line and hides the blocker row whose id (`habits:<goalId>:<date>`, `habits/plannable.ts:33`, `planner/days.ts:73`) equals the member's key.
- **A promoted habit keeps its limits:** after „Als Nächstes“ it renders among the rows but still offers no move, no lock, no „Vom Tag nehmen“, is ticked only on today, and has **no round** („Anfangen · 5 Min“, „Fokus starten“ are not offered: a round stores the title in the focus session and its end notice shows it, `planner/focus.ts:32`, `core/focus/notify.ts:14`).

## Privacy (habit names may be personal)

- A habit turn gets **no calendar block of its own**, **no planner notification** and no focus round; its title reaches only the planner's surfaces and, in package 4, the „Heute“ card through `planToday`.
- Extend `core/modules/vaultPlanPrivacy.test.ts` (the list of places plan titles travel to) with a habit-title case: not in `calendarItems`, not in notifications, not in the assistant's agenda result.
- Planner stays `dataApi: false`; habits' `aiSchema` is untouched.

## Edge cases

Habit switched on while a block exists · a rest day · the weekly target reached mid-week (the member leaves) · the goal archived · habits module off · undo of a tick restores exactly the state before it (no entry, or the earlier count).

## Tests

Default off · item per scheduled day, weekly item on today only · `onDone` today / refused on another date / count goal with and without a partial entry / weekly twice · undo · no round offered · block-or-member rendering · no move or lock offered · the privacy cases above · script: the group line names every routine and habit of today.
