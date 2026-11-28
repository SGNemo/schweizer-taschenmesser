# Handoff 3 – Saving: where the money lies, the proposal, the rest

**Scope:** goals know their account and reserve what lies on a counting account; one proposal per arrived main income; calm progress. Concept [§6, §8](../CONCEPT.md) (and §1.2 "Zurückgelegt"); words COPY §6, §10; A11Y §6; mockups `p2-save`, `p3-save-states`. Needs package 1 ([01](01-free-card.md)).

## Files to touch

| File | Change |
| --- | --- |
| `modules/budgets/schema.ts` | `goalSchema.accountId: z.string().optional().meta({ internal: true })` |
| `modules/budgets/manifest.ts`, `migrations.ts` | version 5, `5: () => Promise.resolve()` ("optional `accountId`; absent = asks once, reserves nothing") |
| `modules/budgets/reserves.ts` | now returns one `Reserve` per goal with `accountId` set and not `'elsewhere'`: `amountMinor = max(0, saved)` (`goalProgress` `compute.ts:99`), `currency = currencyOf(goal)`; finance's `free.ts` drops those whose account does not count or is gone (01 rows 18, 19) |
| `modules/budgets/proposal.ts` **new** | pure: `proposalFor({ income: lastArrivedIncome(), goals, deposits, answered, today })` → `{ goalId, amountMinor } \| undefined` – at most one proposal per calendar month (`answeredMonth`), so "Diesen Monat nicht" holds with a weekly main income; `restFor({ rest: periodRest(), goals })` → the two goals nearest to their target. `periodRest()` is stored on the device that settled the income (01), so "the rest" shows on that device only |
| `modules/budgets/settings.ts` (synced) | `answeredIncomeId` (the income booking id once every goal with a rate was answered) + `answeredGoalIds` (for that income) + `answeredMonth` (`YYYY-MM` of the last proposal shown) – no other device asks again; `reachedShown` stays device-local `_meta` `budgets.reachedShown` |
| `modules/budgets/attention.ts` | one plain item for the proposal, **no amount, no buttons**: COPY §6 `budgets.propose.attention` ("{income} ist da. Etwas für ‹goal› zurücklegen?"), `id: budgets:proposal:<incomeId>:<goalId>`, tone `accent`, `to: '/'` (the card "Geld", where the buttons stand) |
| `modules/budgets/moneyRows.ts` | also returns `notices` (00-common `MoneyNotice`): the proposal (sentence with the rate + "Zurücklegen" · "Anderer Betrag" · "Diesen Monat nicht") and the rest (one button per goal, two at most, + "Lassen"); the card "Geld" renders them as one line above the rows |
| `modules/budgets/components/Editors.tsx` | `GoalEditor` (:267): `SelectField` "Liegt auf" (all accounts from `listAccounts()` + "Woanders" = `'elsewhere'`); `DepositDialog` (:392): the ticked transfer line; prefill amount from `?amount=` |
| `modules/budgets/components/SaveAsk.tsx` **new** | the proposal as `p2-save` draws it (plate piggy, sentence, three buttons; after: one line + "Rückgängig"), rendered through the card's `notices`; plain text, not a live region |
| `modules/budgets/routes/BudgetsPage.tsx` | goal card: "Liegt auf: …", "Wo liegt das Geld?" for a goal without `accountId`, progress line, group "Erreicht"; reads `?tab=goals&new=1&name=<text>&target=<cents>` (from package 2's link) and `?deposit=<goalId>&amount=<cents>` |
| `modules/budgets/settings.ts` | also `proposeOnIncome` (on), `proposeRest` (off) – only these two rows; the group "Hilfen vor dem Ausgeben" and its link rows come from package 2 (COPY §10) |
| `modules/finance/services.ts` | `bus.on('transfer.requested', bookRequestedTransfer)` |
| `modules/finance/transfer.ts` | `bookRequestedTransfer(p)`: `buildTransfer` (:16) with `transferId = p.id`, ids `trf-<id>-out` / `trf-<id>-in`; both exist → nothing; a tombstone → stays deleted (as `bookDueSubscriptionCharges`); `undo: true` → removes both |
| `modules/finance/public.ts` | uses `listAccounts()`, `lastArrivedIncome()`, `periodRest()` (built in 1) – no change there |
| `strings.ts`, `i18n/locales/en/budgets.ts` | COPY §6, §10 |

## Behaviour

| State | What shows (COPY §6) |
| --- | --- |
| goal with account | card meta "Liegt auf: ‹account›"; on a non-counting account the money is out of the number already, nothing reserved |
| goal without account (from before) | card box "Wo liegt das Geld?" with up to two accounts as secondary buttons, more as a radio list with one confirming button (all accounts), and always "Woanders" (`'elsewhere'`: reserves nothing, no transfer tick) – `p3-save-states`; reserves nothing until answered |
| deposit, goal account ≠ main spending account (the first counting account of `listAccounts()`) | `Checkbox` ticked: "Auch als Umbuchung buchen (‹main› → ‹goal account›)"; on save: deposit + `bus.emit('transfer.requested', { id: deposit.id, … })` |
| deposit, same account, no account or `'elsewhere'` | no line |
| proposal | on the card "Geld" as a notice line, plus the plain "Jetzt wichtig" item; after the main income arrived (`lastArrivedIncome()` changed; "Ist da" or import join): for the goal with a `monthlyRateMinor` nearest to its target (smallest `remaining`; tie: name); sentence with the rate; "Zurücklegen" (secondary – the card's one primary stays "Erfassen") · "Anderer Betrag" (secondary, opens `DepositDialog` with the rate) · "Diesen Monat nicht" (ghost) |
| proposal answered | any answer stores the goal in `answeredGoalIds` (synced), the last one sets `answeredIncomeId`; the next goal with a rate follows only after that answer (one at a time); never asked again for that income |
| rest (switch on) | with the next arrived income, when `periodRest()` > 0: sentence with the amount; one button for each of the two goals nearest to their target · "Lassen" |
| progress | `Progress outline` 8 px with `valueText` (A11Y open finding 4), goal hue; "‹saved› von ‹target›"; "‹rate› im Monat · im ‹Monat› erreicht" from `goalPlan` (`compute.ts:131`, `reachedOn`), or "ohne festen Betrag" |
| withdrawal | deposit history row label "Aus dem Topf genommen"; no comment |
| reached | "Geschafft. …" once (`budgets.reachedShown`), then the card moves to the group "Erreicht" (folded) |
| empty | sentence + one primary "Ziel anlegen" |
| hidden values | amounts in proposal, rest, cards, bars (empty tracks) and the deposit confirmations / toasts masked |

## Layout

Proposal block: `Card`, `data-hue="lime"`, `.ask`: plate 1.75 rem + column, gap `--space-3`; sentence 500; actions `flex-wrap`, gap `--space-2`. Goal cards: grid of 2 (`--card-pad` gap), one column below 900 px; figure `--text-2xl` 600; two meta lines `--text-sm` muted; "Etwas dazulegen" secondary. After "Zurücklegen": one line "‹amount› für ‹goal› zurückgelegt. · Rückgängig" in place of the buttons.

| A11Y open finding | Fix here |
| --- | --- |
| 3 masked amounts in sentences | "Betrag ausgeblendet" for screen readers |
| 4 bare bars | goal cards `Progress outline` + `valueText`; card rows `aria-hidden` |
| 8 bare "Mehr" on goal cards | accessible name with the goal's name |
| 10 "→" in the transfer line | `aria-hidden`, a word for screen readers (COPY §6) |

## Interactions

| Element | Behaviour |
| --- | --- |
| "Zurücklegen" | creates the deposit (date today, the rate); undo = removes it and sends `transfer.requested { id: deposit.id, undo: true }`; focus moves to the line's "Rückgängig" |
| "Diesen Monat nicht" | stores the answer; nothing else; no toast |
| "Wo liegt das Geld?" answer | writes `accountId`; the reservation applies at once (the card "Geld" figure moves) |
| Keyboard | every button reachable in DOM order; Esc closes the deposit dialog |

## Data

Budgets v5 (`accountId`); deposit ids random as today; transfer idempotent by the deposit id; proposal answers synced (settings), `reachedShown` device-local; no index change; no new collection.

## Edge cases

Goal account deleted → `free.ts` ignores it (01 row 19), the card says "Wo liegt das Geld?" again · goal in another currency → its reserve is ignored by the main-currency number · income settled on two devices → same booking id `rep-<root>-<due>`, one answer · no goal has a rate → no proposal · finance off → no proposal, no transfer line · a transfer to an account in another currency → no line.

## Tests

| Test | Rows |
| --- | --- |
| `budgets/__tests__/reserves.test.ts` + `finance/__tests__/free.test.ts` | Neues Rad 80,00 on Girokonto → Noch frei 692,02 (01 row 1); on Sparkonto → 772,02; without account → 772,02; Urlaub 790,00 on Sparkonto with `counts:true` → 2.652,02 (01 row 18) |
| `budgets/__tests__/proposal.test.ts` | rate 150,00, saved 790,00 of 1.200,00 → proposes 150,00 for Urlaub; two goals with rates → the smaller `remaining` first, the other only after an answer; `answeredIncomeId` = that income → `undefined`; a second start (and a second device with the synced setting) → `undefined`; rest 38,00 with three goals → the two nearest to target; `'elsewhere'` → no reserve; no rate → `undefined`; weekly main income: a second arrival in the same calendar month → `undefined` (also after "Diesen Monat nicht") |
| `goalPlan` line | 790 / 1.200, 150 € a month, today 2026-11-12 → 3 months → "im Februar" |
| `finance/__tests__/transfer.test.ts` | `transfer.requested` twice → two bookings once; deleted → not brought back; `undo: true` → both removed; halves carry `transferId` and no category |
| copy check | every visible string of this package comes from a COPY §6/§10 key (a test over the rendered proposal, rest, progress and reached states compares with `strings.ts`); no own wording |
| e2e `web/e2e/budgets-saving.spec.ts` | "Ist da" on the card → proposal in "Jetzt wichtig" → "Zurücklegen" → goal shows 940 von 1.200 €; reload → no second proposal |

Green: `budgets/__tests__/*`, `noCircle.test.ts` (00-common), `check:modules`.

## Not in this package

New charts · budget logic · the formula · the finance page (6).

## Not specified – ask the designer chat

none
