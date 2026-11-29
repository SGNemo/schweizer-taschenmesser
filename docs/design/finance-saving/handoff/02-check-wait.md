# Handoff 2 – "Geht das?" and Bedenkzeit

**Scope:** a sheet that answers "what is free after this?" through `free.ts` alone, and wishes with a price and a Bedenkzeit in the Merkliste. Concept [§4, §5, §8](../CONCEPT.md); words COPY §4, §5, §10; A11Y §4, §5; mockups `p2-check`, `p2-wait`, `p3-check-states`. Needs package 1 ([01](01-free-card.md)).

## Files to touch

| File | Change |
| --- | --- |
| `modules/finance/check.ts` **new** | `checkAfford(input: FreeInput, amountMinor, budget?: MoneyRow)`: runs `computeFree` once on `input` and once with one hypothetical expense of `amountMinor` today on the card's account; returns `{ answer: 'today' \| 'week' \| 'horizon' \| 'over' \| 'waiting', todayAfter, weekAfter, freeAfter, missingMinor?, budgetAfterMinor? }`. No arithmetic on free money of its own |
| `modules/finance/components/CheckSheet.tsx` **new** | `Dialog` `size="default"` (34 rem, the smallest; phone: sheet) with amount (`TextField` with a visible label, `inputMode="decimal"`, autofocus), "Wofür? (optional)" (label bound to its input), the guessed category as a **menu button** (not `aria-pressed`) from `guessCategory` (01), answer, rows, buttons – A11Y open finding 7 |
| `modules/finance/components/CaptureRow.tsx` | the "Geht das?" button (ghost) when the setting is on |
| `modules/finance/routes/FinancePage.tsx` | `?check=<cents>&title=<text>` opens the sheet prefilled; then the params are removed (`replace`) |
| `modules/finance/settings.ts`, `flags.ts` | `checkOnCard` (declared in 1) now shown, in the new group "Hilfen vor dem Ausgeben" of Einstellungen → Finanzen (COPY §10), with link rows to the Merkliste's and Budgets' switches; `CHECK_READY = true` |
| `pages/settings/FocusSection.tsx` | the link row to that group in "Fokus & Aufmerksamkeit" (COPY §10) |
| palette | the quick-add link `/finance?check=` declared in 1 appears with `CHECK_READY` (opens the empty sheet) |
| `modules/bookmarks/schema.ts` | `priceCents?: int ≥ 1`, `thinkUntil?: DATE_RE`, `letGoAt?: DATE_RE` |
| `modules/bookmarks/manifest.ts`, `migrations.ts` | version 5, `5: async () => {}` |
| `modules/bookmarks/services.ts` | `addRequested` (:8): with `url` as today; without: `findDuplicate` by title (`logic.ts:73`), else create `{ title, kind: 'buy', priceCents, thinkUntil, tags: [], done: false, started: false }` |
| `modules/bookmarks/logic.ts` | `thinkGroup(items, today)`, `lastLetGo(items, today)` (newest `letGoAt` within 30 days, at most one) |
| `modules/bookmarks/routes/BookmarksPage.tsx`, `components/BookmarkRow.tsx` | group "Bedenkzeit" first; row meta; expanded "Noch wichtig?" row; the quiet line |
| `modules/bookmarks/components/ItemEditor.tsx` | in `AdvancedFields`: "Preis (optional)", "Bedenkzeit" (1 Tag · 1 Woche · 1 Monat · keine) |
| `modules/bookmarks/notifications.ts` **new** + manifest `contributions.notifications` | soft "Bedenkzeit vorbei" through `collectDue` (`core/notifications/collect.ts`), only with the switch on: once per item, no follow-up; quiet hours and the per-hour limit apply; several due at once → one summary; listed under "Ruhige Erinnerungen"; "Später" offers the standard snooze options |
| `modules/bookmarks/settings.ts` | `thinkReminder` (off), `letGoLine` (on) – the Bedenkzeit switches live here; finance's settings page links to them (COPY §10) |
| `modules/bookmarks/thinkLength.ts` **new** | the last chosen Bedenkzeit length (1 Tag · 1 Woche · 1 Monat · keine), device-local `_meta` `bookmarks.thinkLength`, default 1 Woche |
| `strings.ts`, `i18n/locales/en/{finance,bookmarks}.ts` | COPY §4, §5, §10 |

## Behaviour – "Geht das?"

| State | What shows (COPY §4) |
| --- | --- |
| no amount yet | fields only; no sentence, no rows |
| `today` (amount ≤ Heute before) | sentence 1; rows Heute · Woche · bis ‹horizon› danach; budget row if the category has a budget |
| `week` (≤ Woche before) | sentence 2; same rows |
| `horizon` (≤ Noch frei before) | sentence 2 with the horizon clause; same rows |
| `over` (> Noch frei) | sentence 3 with `missingMinor`; only the horizon row (minus shown); link "Oder als Sparziel anlegen" (hidden when Budgets is off) |
| `waiting` (CONCEPT §1.3) | sentence of the waiting state; one row "Danach noch da" = max(0, stillThere − amount) |
| budget over | row value "‹x› darüber" in `--warning-ink`; never red |
| hidden values | every row value masked; instead of the verdict the sheet shows COPY §4 `hiddenAnswer`, never the verdict; the Merkliste toast masks its amount |

Live: recomputed on every input change (no button). Buttons always in this order, full width: "Ausgeben und buchen" · "Auf die Bedenkzeit-Liste" (hidden when the Merkliste is off – `useModuleStates`) · "Schließen". Weight: "Ausgeben und buchen" is primary **only** in the answer `today`; in `week`, `horizon`, `over`, `waiting` and with hidden values it is secondary – no primary on the sheet; "Auf die Bedenkzeit-Liste" secondary, "Schließen" ghost. Disabled until an amount reads. Test: `checkButtons(answer, hidden)` table – primary only for (`today`, not hidden).

## Behaviour – Bedenkzeit

| Part | Rule |
| --- | --- |
| From the sheet | `bus.emit('bookmark.requested', { title: what \|\| amount text, kind: 'buy', priceCents })` (no `thinkUntil`); bookmarks' `addRequested` sets `thinkUntil = today + thinkLength` and **shows the toast itself** (COPY §5: "Auf der Bedenkzeit-Liste bis … · Ansehen · Rückgängig"; "Rückgängig" removes the item it created) |
| Group | items with `kind === 'buy'`, `thinkUntil` set, not done; sorted by `thinkUntil`; `GroupedList` head with the count badge (as every group) |
| Row | `ItemRow` icon hourglass, title, meta "‹price› · Bedenkzeit bis ‹Wd., d. MMM›" (`core/i18n/format`); price absent → date only |
| Time over (`thinkUntil < today`) | meta "Bedenkzeit vorbei"; the row expands (`data-expanded`, `--surface-2`): "Noch wichtig?" + "Geht das?" (secondary sm, link `/finance?check=<price>&title=<title>`; hidden without a price or with finance off) · "Doch nicht" (ghost sm: `done: true, letGoAt: today`, undo toast) · "Länger überlegen" (ghost sm: `thinkUntil = today + 7`) |
| Quiet line | under the group, only when `lastLetGo` finds one and `letGoLine` is on: COPY §5 text with one item's name and price + link "In ein Sparziel legen" → `/budgets?tab=goals&deposit=1&amount=<cents>` (Budgets' deposit dialog; several goals: a chooser with the goal nearest to its target preselected – built in 3); hidden when Budgets is off |
| Hidden values | price in row, line and toast masked |

## Layout

Sheet: `Dialog` default (phone sheet with handle), gap `--space-4`, padding `--space-5` (phone `--space-4`); amount field `--text-xl` 600; sentence `--text-md` 600, line-height 1.4; rows `--space-2` padding, 1 px `--border` between, value 600 nowrap; buttons `full` in a column with `--space-2`; the "Oder …" link `--text-sm`, min-height `--touch`. Merkliste: `.pageCol` 70 rem, group head `--text-meta` 500; expanded actions indented to the text (20 px icon + `--space-3`); line `--text-sm` muted.

| A11Y open finding | Fix here |
| --- | --- |
| 3 masked amounts in sentences | "Betrag ausgeblendet" for screen readers |
| 5 open Merkliste row: "Länger überlegen" overlaps by 4 px | row gap ≥ `--space-3` |
| 7 amount without visible label, unbound "Wofür?", chip as `aria-pressed` | visible label, bound label, menu button |
| 8 bare "Mehr" on Merkliste rows | accessible name with the item's title |
| 10 "·" separators in row meta | `aria-hidden`, a word for screen readers |

## Interactions

| Element | Behaviour |
| --- | --- |
| Open | from the card button, a `?check=` link, the palette; focus on the amount; Esc / "Schließen" close and return focus to the opener |
| Typing | the result region exists from opening and is `aria-live="polite"`; announcements debounced 500 ms (A11Y §4) |
| "Ausgeben und buchen" | books exactly as the card's capture (01 `recordExpense`, with the chip's category and "Wofür?" as payee), closes; the card shows its confirmation row (a small zustand store in finance, `useCardConfirmation`) |
| Category menu button | opens the category choice; changing it recomputes the budget row |
| Merkliste buttons | each with undo; nothing happens by itself when the time is over |

## Data

Bookmarks v5 (`priceCents`, `thinkUntil`, `letGoAt`); `bookmark.requested` without `url` now stored (01 made `url` optional). Idempotence: a second request with the same title and no link is a duplicate (existing rule). No finance schema change.

## Edge cases

Amount 0 or unreadable → no answer · no account → the sheet shows COPY §1's empty sentence · category without a budget → no budget row · Budgets off → no budget row and no goal link · bookmarks off → the Bedenkzeit button is absent · a `check` param that is not a positive integer → the sheet opens empty · item with `thinkUntil` but `done` → not in the group.

## Tests

`modules/finance/__tests__/check.test.ts` on 01's E1 (Heute 36,42 · Woche 145,68 · Noch frei 692,02):

| Amount | Answer | Heute · Woche · bis 30. Nov. danach | Budget |
| --- | --- | --- | --- |
| 12,90 (Lebensmittel, rest 201,80) | today | 23,52 · 132,78 · 679,12 | 188,90 |
| 36,42 (= Tagesrate) | today | 0,00 · 109,26 · 655,60 | – |
| 36,43 | week | 0,00 · 109,25 · 655,59 | – |
| 60,00 (Freizeit, rest 23,50) | week | 0,00 · 85,68 · 632,02 | 36,50 darüber |
| 145,68 (= Woche) | week | 0,00 · 0,00 · 546,34 | – |
| 145,69 | horizon | 0,00 · 0,00 · 546,33 | – |
| 692,02 (= horizon) | horizon | 0,00 · 0,00 · 0,00 | – |
| 692,03 | over, missing 0,01 | horizon row only: −0,01 | – |
| 750,00 | over, missing 57,98 | −57,98 | – |
| 20,00 in 01 row 7 (waiting, still there 126,00) | waiting | "Danach noch da" 106,00 | – |
| 200,00 | horizon | 0,00 · 0,00 · 492,02 (`p3-check-states` 4) | – |

Bookmarks: request without link → one item `kind: 'buy'` with price and `thinkUntil` from the kept length (default +7, after choosing "1 Monat" in the form +1 month), the toast from bookmarks, its "Rückgängig" removes the item; twice → one; `lastLetGo` ignores items older than 30 days and returns at most one; a render test asserts the line contains exactly one amount and no digit besides it and the name (no count, no total); hidden values mask price and the toast; the sheet shows `hiddenAnswer`; the reminder fires once per item (a second `collectDue` run → nothing) and two due items → one summary. e2e `web/e2e/finance-check.spec.ts`: card "Geht das?" → "60" → sentence 2 → "Auf die Bedenkzeit-Liste" → the Merkliste shows the row; a `?check=6000&title=Kopfhörer` link opens it prefilled. `geld-im-blick.spec.ts` path C: `IST` taps 2, `canIAfford` ja, `moduleSwitches` 0. Green: `bookmarks/__tests__/requested.test.ts` (extend), `check:modules`.

## Not in this package

Reading the goal prefill and deposit params in Budgets (3) · placing "Geht das?" on the finance page (6) · any formula change.

## Not specified – ask the designer chat

none
