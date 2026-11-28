# Handoff 6 – The finance page, reordered

**Scope:** the page opens with "Noch frei" (same figure and switch as the card), then "Was noch kommt", budgets and one goal; the look back stays below; Buchungen and Konten get their new entries. Concept [§7, §8](../CONCEPT.md); words COPY §9; A11Y §9; mockup `p3-finance-page`. Needs 2 ([02](02-check-wait.md)) and 4a ([04a](04a-import.md)); places 5's group when present.

## Files to touch

| File | Change |
| --- | --- |
| `modules/finance/routes/FinancePage.tsx` | head `HeroFigure` (:80–87) gets the `Segmented` Heute · Woche · bis ‹horizon› (`_meta` `finance.freeView`, shared with the card, 01); value and `detail` from `useFree()`; never `tone: 'danger'` |
| `modules/finance/components/OverviewTab.tsx` | new order (table below); `ForecastCard` (:182) moves under "Was noch kommt" |
| `modules/finance/components/FreeBlock.tsx` **new** | figure, line (COPY §1), `CaptureRow` (01) with "Geht das?" (02) |
| `modules/finance/components/FormulaSheet.tsx` | split into `FormulaBody` (content) + the sheet; `FormulaBlock` **new**: folded block with `aria-expanded`, open state `_meta` `finance.formulaOpen` |
| `modules/finance/components/ComingList.tsx` **new** | "Was noch kommt" from `FreeResult.parts.going` (01) – no second computation |
| `modules/finance/components/MoneyRowsBlock.tsx` **new** | all budget rows + one goal from `useMoneyRows()` (00-common); same row component as the card |
| `modules/finance/components/Tabs.tsx` | `TransactionsTab`: order on top = 5's "Vorschläge" → 4a's lines → search with "Datei einlesen" (already placed by 4a; check only); `AccountsTab` (:385): `ItemRow meta` adds the quiet mark of COPY §9 for an account that does not count |
| `modules/finance/components/YearView.tsx` | the "Noch frei" block on top, unchanged by the year |
| `modules/finance/routes/finance.module.css` | the cut bookings list on the wide layout (ANALYSIS §3): the list scrolls with the page; reproduce at 1920 with the seed first |
| `modules/finance/components/ForecastCard.tsx` | becomes the folded block "Ausblick" (COPY §9): its two sentences (`forecast-end`, `forecast-lowest`, :66–71) go; inside, unchanged: the 30/90-day curve, the horizon switch and the list; `forecastHorizon` (`settings.ts:260`) stays |
| `strings.ts`, `i18n/locales/en/finance.ts` | COPY §9 |

## Behaviour – tab "Monat"

| Order | Block | States |
| --- | --- | --- |
| 1 | "Noch frei" (`FreeBlock`) | every state of CONCEPT §1.3 as on the card (01 table); waiting: the `IncomeNote` above it |
| 2 | "So entsteht die Zahl" (`FormulaBlock`) | folded by default; one tap opens; state kept per device |
| 3 | "Was noch kommt" (`ComingList`) | rows by date up to the horizon: date · label · source word · amount; a passed deadline in `--danger` with text (the only red); a sum line "Zusammen"; more than six rows → the first six + link "Alle ‹n› anzeigen" that expands the list in place; none → the one line of CONCEPT §7 / COPY §9; waiting → what is due up to today |
| 3a | "Ausblick" (`ForecastCard`) | folded; open → curve, horizon switch, list as today |
| 4 | budgets + goal (`MoneyRowsBlock`) | all budgets, one goal; each row links to `row.to`; Budgets off → block absent |
| 5 | unchanged | income / spending / result KPIs, month curve, "Wohin das Geld ging", six months (`OverviewTab.tsx:120–181`) |

Year view: block 1 on top (it is about now), then the year as today. Hidden values: blocks 1–4 masked as on the card (00-common).

| Row of "Was noch kommt" | Link |
| --- | --- |
| invoice | `/invoices?open=<id>` |
| subscription | `/subscriptions?open=<id>` |
| repeating booking | `/finance?tab=transactions&open=<head id>` (`useOpenParam`) |

`parts.going[].ref` carries `<source>:<id>` from `free.ts` (01 adds it; this package only reads it).

## Layout

| Breakpoint | Rule |
| --- | --- |
| ≥ 1200 px (`SPLIT_QUERY`) with side panel | blocks 1–4 in the main column (`narrow` as today, `OverviewTab` prop), one column |
| 900–1199 px | one column, content width 70 rem |
| < 900 px | one column, `--card-pad` 1 rem; capture row as the card's narrow rule (≤ 26 rem container) |

Block 1: `Card`, figure `--text-3xl` 700, gap `--space-3`. Block 2: `Card`, head button min `--touch`, chevron 16 px, rows as `mockups` `.fx` (sub-rows `--text-sm`, total with 2 px `--text` rule). Block 3: `ItemList` rows, amount right nowrap tabular. Blocks separated by the page's block gap (`styles.block`).

| A11Y open finding | Fix here |
| --- | --- |
| 3 masked amounts in sentences (block 1, "Was noch kommt", toasts) | "Betrag ausgeblendet" for screen readers; toasts masked too |
| 6 switch in the head at 320 px | fits the content width; the phone scroll never hides the third option |
| 9 "Konten wählen" in the folded block | 44 px touch strip |
| 10 "→", "·", hand-set "−" | `aria-hidden`, words for screen readers |

## Interactions

| Element | Behaviour |
| --- | --- |
| Switch in the head | changes head figure and block 1 together and the card on the overview (same `_meta` key) |
| Capture in block 1 | as the card (01); the confirmation row replaces the capture row there |
| `FormulaBlock` | Enter/Space toggles; focus stays on the button |
| Drop (desktop) | unchanged from 4a, anywhere on the page |

## Data

None new; reads `FreeResult`, `MoneyRow`, `_meta` keys of 01.

## Edge cases

No account → block 1's empty state only, blocks 2–4 absent · one budget, no goal → only that row · more than 10 budgets → all, no fold · several currencies (`?cur=`) → blocks 1–4 for the main currency only, the look back per currency as today.

## Tests

| Test | Proves |
| --- | --- |
| `finance/__tests__/sameNumber.test.tsx` | card `FreeWidget` and page `FreeBlock` render the same figure from one `useFree()` result (one source) for 01 rows 1, 5, 6, 7 |
| `ComingList.test.tsx` | E1: six rows, no "Alle … anzeigen" (Radladen today in danger ink + text, Streamly 15., Stadtwerke 17., Fitwerk 20., Zahnarzt 24., Wolkenplatz 28.), "Zusammen" 297,28 = "Geht sicher ab"; E1 + one repeating expense → six shown + "Alle 7 anzeigen", a tap shows all seven in place; none → the empty line; links per source |
| `AccountsTab` | Sparkonto (savings, unset) shows the mark; Bargeld does not |
| hidden values | blocks 1–4 contain no digit with "€" |
| e2e `web/e2e/finance-page.spec.ts` | tab "Monat" order (headings in DOM order); head switch → card shows the same view; wide layout 1920: last booking visible after scrolling |
| perf | `npm run measure:click` with `CLICK_ONLY=finance` inside the ceiling of `web/e2e/seed/click-content.seed.spec.ts` ([FINANCE-MAIL](../../../perf/FINANCE-MAIL-2026-11.md)) |
| `check:stimulus` | `d1920--finance`, `p412--finance` inside the budget or hits named |

Pictures beside `p3-finance-page`: 1920 and 412, light and dark; empty, few, many, over budget.

## Not in this package

New charts · changes to the formula, matching or notifications.

## Not specified – ask the designer chat

none
