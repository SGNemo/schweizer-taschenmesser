# Handoff M – Measure again, close the round

**Scope:** re-measure every path against `develop` once all chosen packages are merged, critique the built card and page against the mockups, and close the round in the docs. Prompt: [PACKAGES](../PACKAGES.md) "Paket M"; read "As built" there first. Branch `docs/finance-saving-close`, label `no-changelog`. No product code.

## Measure

Run in `web/` (Chromium at `/opt/pw-browsers/chromium`, never `playwright install`; stop `preview` first):

```
E2E_SEED=0 MEASURE=1 npx playwright test e2e/usecases/geld-im-blick.spec.ts --trace off
```
→ `test-results/usecase-geld-im-blick.md`; then once without `MEASURE` (asserting).

| Path (both projects: `desktop-chrome`, `pixel-7`) | `IST` must read | Package that moved it |
| --- | --- | --- |
| A Ausgabe eintragen | `taps` 2, `tapsFromCalm` 3, `amountOnly` ja (= `TARGET`) | 1 |
| B Heute frei | `freeToday` ja, `taps` 0, `tapsFromCalm` 1 | 1 |
| C 60 € leistbar | `canIAfford` ja, `taps` 2, `tapsFromCalm` 3, `moduleSwitches` 0 | 2 |
| D Kontoauszug einlesen | desktop `taps` 2 (drop + "Übernehmen"), phone `taps` 3 ("Datei einlesen", the file, "Übernehmen"); the remembered account seeded; `duplicates` 2, `doubled` 0. The phone's 2 grips by share (4b) are a hand test in MANUAL-TESTS, not measured | 4a (4b) |
| E Was zählt | `FREE_INCLUDES` = CONCEPT §1: `giroBalance` ja, `cashAccount` ja, `subscriptionsDue` ja, `openInvoices` ja, `overdueInvoices` ja, `repeatingBookings` ja (expenses only), `budgetRest` nein, `pendingSalary` nein, `sameAsAvailable` ja | 1 |

Every `IST` equals its `TARGET`, or the PR names the gap and why. A path not built (a package not chosen) keeps its `IST` and says so. Rename path E's title and comments from "Frei bis Monatsende" to the new term (COPY §1) if package 1 did not.

Also, numbers only, into the PR table:

| Check | Command | Must read |
| --- | --- | --- |
| Stimulus | `npm run check:stimulus` | inside `web/e2e/stimulus-budget.json` for `*--home-all`, `*--home-calm`, `*--finance`, `*--budgets`, `*--bookmarks`; any raise approved by Sven |
| Click to content | `CLICK_ONLY=finance RUNS=5 npm run measure:click` | inside the ceiling of `web/e2e/seed/click-content.seed.spec.ts` ([FINANCE-MAIL](../../../perf/FINANCE-MAIL-2026-11.md)) |
| Privacy | `npx vitest run src/core/ai/privacy.test.ts src/modules/accounts/__tests__/exclusion.test.ts src/modules/finance/__tests__/paymentNotes.exclusion.test.ts` | green; the vault's `exclusion.test.ts` unchanged since the round's start, `privacy.test.ts` changed only by package 5 |
| One formula | `npx vitest run src/modules/finance/__tests__/oneFormula.test.ts` | green |

## Critique against the mockups

Skill `design:design-critique`. Pictures: `PR=1 node docs/design/finance-saving/mockups/render.mjs` (mockups) beside screenshots of `develop` (seed, invented data) at 1920 × 1080 and 412 × 915, light and dark.

| Mockup | Built surface | States to compare |
| --- | --- | --- |
| `p2-card`, `p3-card-states` | overview card "Geld" (s, m, l) and Kontostand after it | normal, after recording (with word / without), hidden values, empty, today used up, below zero, waiting |
| `p2-formula` | sheet and the folded block on the page | first two groups open |
| `p2-check`, `p3-check-states` | "Geht das?" dialog / sheet | three answers, waiting, budget over |
| `p2-wait` | Merkliste | group, time over, the quiet line |
| `p2-save`, `p3-save-states` | Budgets goals, proposal | proposal, after, goals, rest, empty, reached |
| `p2-intake`, `p3-import-states`, `p3-notes-states` | Buchungen | suggestions, import line, after "Übernehmen", refusal |
| `p3-finance-page` | finance page | empty, few, many, over budget |

Output in the PR: one list per surface – each deviation (spacing, type size, order, word, colour, missing state) with "fix now" (a follow-up task) or "accepted because …". Nothing silent.

## Docs to update

| File | Change |
| --- | --- |
| `docs/design/finance-saving/README.md` | state → "built"; table row per package with its PR |
| [PACKAGES](../PACKAGES.md) "As built" | one summary paragraph above the packages' paragraphs |
| `docs/decisions/modules-money.md` | check one bullet each exists: one formula (`free.ts`), only the main income no longer books itself, never-twice on values (`bankRef` + today's key, random ids; supersedes 2026-10-31), Bedenkzeit, payment notifications; add only what is missing |
| `docs/STATUS.md` | its own `docs(status)` PR, one line |
| `docs/CHATS.md` | remove the round's row |
| this folder | the hand-offs stay as the record; no edits besides a link to the closing PR |

## Done when

Measuring table before/after in the PR · critique list · `npm run check:docs` without a new problem · PR into `develop`, label `no-changelog`.

## Not specified – ask the designer chat

none
