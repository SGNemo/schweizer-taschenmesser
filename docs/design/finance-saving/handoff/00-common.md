# Handoff – common to every package

Read first: [CONCEPT](../CONCEPT.md), [CONCEPT-INTAKE](../CONCEPT-INTAKE.md), [PACKAGES](../PACKAGES.md) (prompt, "Common", "As built"), [COPY](../COPY.md), [A11Y](../A11Y.md). Words come from COPY by section (§1 number and states · §2 card and sheet · §3 recording · §4 "Geht das?" · §5 Bedenkzeit · §6 Sparen · §7 file import · §8 payment notifications · §9 finance page · §10 settings), German in `web/src/strings.ts`, English in `web/src/i18n/locales/en/`, same keys; each package appends to its own module block. The mockups are the specification: `docs/design/finance-saving/mockups/` (`p2-*` stop pages, `p3-*` remaining states), pictures with `PR=1 node docs/design/finance-saving/mockups/render.mjs` → `web/.screens/finance-saving/`. **Port, do not redesign.** **A11Y's "Open findings in the mockups" override the mockups** – each finding has a row in the hand-off it belongs to.

## One formula

| Rule | Where |
| --- | --- |
| Free money is computed only in `web/src/modules/finance/free.ts` (pure, no Dexie, no `Date.now()`; inputs passed in, `today` from `core/time/now.ts`) | package 1 creates it |
| Hook for components: `useFree()` in `modules/finance/summary.ts` gathers the inputs and calls `free.ts` | package 1 |
| Every consumer calls it: card `finance:free`, sheet "So entsteht die Zahl", "Geht das?", finance head + tab "Monat", `finance/public.ts` `freeToSpend()`, `aiComputed.ts` | – |
| A test fails when another file computes it: a source check in `modules/finance/__tests__/oneFormula.test.ts` (no `availability(`, no `buildForecast(...).end` used as a figure, no `forecast.end.balanceMinor` outside the curve) | package 1 |

## Module boundaries and contracts (CONCEPT §9)

Modules never import each other; only finance → `subscriptions/public.ts`, `invoices/public.ts`; budgets → `finance/public.ts` (`docs/RULES.md` "Module isolation", `core/modules/registry.test.ts`). Package 1 adds **every** contract below as types; later packages fill them.

```ts
// web/src/core/modules/types.ts (hotspot: first line of the draft PR), in ModuleContributions:
reserves?: () => Promise<{ default: ReservesSource }>;
moneyRows?: () => Promise<{ default: MoneyRowsSource }>;

export interface Reserve { goalId: string; accountId?: string; amountMinor: number; currency: string }
export interface ReservesSource { list(ctx: { today: string }): Promise<Reserve[]> }

export interface MoneyNotice { id: string; text: string;   // Budgets' own line on the card (proposal, rest)
  actions: { label: string; variant: 'primary' | 'secondary' | 'ghost'; run(): Promise<void> }[] /* ≤ 3 */ }
export type MoneyRow =
  | { kind: 'budget'; key: string; title: string; to: string; categoryId: string; currency: string;
      limitMinor: number; spentMinor: number; remainingMinor: number; pct: number; tone: 'ok' | 'warn' | 'over' }
  | { kind: 'goal'; key: string; title: string; to: string; currency: string;
      savedMinor: number; targetMinor: number };
/** Sorted as CONCEPT §2: budgets by least left in per cent, then name; goals by nearest to target. */
export interface MoneyRowsSource { list(ctx: { today: string }): Promise<{ rows: MoneyRow[]; notices: MoneyNotice[] }> }

// WidgetDef (same hotspot): optional head action, drawn by home/Home.tsx in the widget head
headAction?: LazyComponent;   // finance:free, finance:balance: the eye button (Werte ausblenden)

// web/src/core/events/events.ts, EventMap:
'bookmark.requested': { title: string; url?: string; /* was required */ note?: string; kind?: …; tags?: string[];
  priceCents?: number; /** 'YYYY-MM-DD' */ thinkUntil?: string };
'transfer.requested': { /** the deposit id; both halves derive from it */ id: string;
  fromAccountId: string; toAccountId: string; amountMinor: number; /** 'YYYY-MM-DD' */ date: string; note?: string;
  /** true: remove the two bookings of this id (deposit undone) */ undo?: boolean };
'invoice.settleRequested': { invoiceId: string; /** 'YYYY-MM-DD' */ date: string; bookingId: string;
  /** true: reopen it (import undone), other bookings untouched */ undo?: boolean };
'invoice.paid': { /* today's fields + */ bookedBy?: string };   // set: a booking already pays it

// web/src/modules/finance/public.ts:
export async function freeToSpend(today?: string): Promise<FreeResult>;   // the free.ts result, main currency
export async function listAccounts(): Promise<{ id: string; name: string; counts: boolean }[]>;   // all accounts, main currency
export async function lastArrivedIncome(): Promise<{ id: string; date: string } | null>;          // main income's last settled occurrence
export async function periodRest(): Promise<number>;   // max(0, Noch frei) just before the main income was settled; computed by free.ts at the settle, stored device-local (_meta `finance.periodRest`)
```

| Contract | Provider | Consumer | Collector |
| --- | --- | --- | --- |
| `reserves` | budgets (`modules/budgets/reserves.ts`; package 1 returns `[]`, package 3 the goals) | finance `useFree()` | `collectReserves()` in `core/modules/contributions.ts`, pattern `collectPlannable` (:80): per-module try/catch, add `'reserves' \| 'moneyRows'` to `preload` (:26) |
| `moneyRows` | budgets (`modules/budgets/moneyRows.ts`, from `loadBudgetRows` `data.ts:89` and `goalProgress` `compute.ts:99`) | finance card, finance page (6) | `useMoneyRows()` in `core/modules/contributions.ts` (live, `useSharedLiveQuery`) |
| `bookmark.requested` | finance "Geht das?" (2) | bookmarks `services.ts` `addRequested` (:8) | bus |
| `transfer.requested` | budgets deposit (3) | finance `services.ts` `start()` (:194) | bus |
| `invoice.settleRequested` | finance import (4a; `undo` on import undo) | invoices: marks paid and emits `invoice.paid` with `bookedBy`, or reopens | bus |
| `freeToSpend`, `listAccounts`, `lastArrivedIncome`, `periodRest` | finance | budgets | import |

**No circle (CONCEPT §9, exactly):** Budgets' code may read `lastArrivedIncome()` and `periodRest()` (a stored value) besides the spending exports (`expensesByCategory`, `plannedExpensesByCategory`, `listAccounts`); the two providers never read anything that calls them back, i.e. never `freeToSpend()`. Test: `modules/budgets/__tests__/noCircle.test.ts` reads the source of `reserves.ts` and `moneyRows.ts` and fails on `freeToSpend`.

## Data rules

| Rule | Recipe |
| --- | --- |
| Money | integer cents, `core/money.ts` (`sumMinor`, `formatMoney`, `parseMoney`); main currency only (`currenciesOf(...)[0]`, `logic.ts:291`) |
| Writes | only `createRepo` repos (`finance/repo.ts`, `budgets/repo.ts`, `bookmarks/repo.ts`); no non-Dexie await inside a transaction |
| New optional field | field in `schema.ts` (`.meta({ internal: true })` when it is not for the user/AI/data API) → `manifest.version` +1 → no-op entry in `migrations.ts` with a comment (pattern finance `migrations.ts:4`) → `seed` unchanged unless the seed uses the field |
| Versions now | finance 4 → 5 in package 1 (`counts` **and** `bankRef`, one no-op migration); budgets 4 → 5 (3); bookmarks 4 → 5 (2). No two packages bump the same module |
| Indexes | none change in 1–4 and 6; no `db:bump` |
| Device-local | `_meta` through `core/db/metaKv.ts` (`getMeta`/`setMeta`, key `<module>.<name>`): never synced, never in a backup, not in diagnostics (`core/diagnostics/export.ts:112` reads only `moduleVersion.*`) |
| Dates | `YYYY-MM-DD` local; week start from `core/settings/core.ts:11` (`weekStart` `mon` \| `sun`) |

## Mock classes → real code (`mockups/mock.css`)

| Mock | Real | Note |
| --- | --- | --- |
| `.card`, `.head`, `.plate`, `.title` | the widget frame of `home/Home.tsx:600` (`Card`, `styles.head`, chip, title link) | the head is Home's, not the module's (see "Eye button") |
| `.btn.primary/.secondary/.ghost/.sm/.icon` | `Button` variant `primary`/`secondary`/`ghost`, `size="sm"`; `IconButton` | 44 px hit area as in `Button.module.css` |
| `.control`, `.field` + `.suffix` € | `TextField` (`ui/Fields.tsx:54`) with `inputMode`; the "€" suffix is new: a `suffix?: string` prop on `TextField` (`ui/Fields.tsx`, one test) | `CurrencyField` is a currency-code picker, not this |
| `.control.big` | same `TextField`, class with `--text-xl` / 600 | "Geht das?" amount |
| `.seg` | `Segmented` (`ui/Patterns.tsx:168`) | |
| `.chip`, `.chips` | `Chip`, `Chips` (`ui/Patterns.tsx:633`) | |
| `.bar` (4 px) / `.bar.thick` (8 px) | `Progress` (`ui/Patterns.tsx:659`, 8 px); add `thin?: boolean` (4 px) | `.warn` → `tone="warning"`; `.goal` → wrapper `--module-color: var(--mod-moss)` |
| `--money` / `--goal` / `--going` | `var(--mod-teal)` (finance hue, `--module-color` inside the card) / `var(--mod-moss)` (budgets `hue2`) / `var(--border-strong)` | mock-only names, do not add tokens |
| `.mask`, `.dots` | `SensitiveValue` (`ui/SensitiveValue.tsx`) | |
| `.figure` / `.m` / `.s` | `--text-3xl` 700 / `--text-2xl` 600 / `--text-xl` 600 (Kontostand) | tabular nums |
| `.kpiLabel`, `.meta`, `.muted` | `--text-sm` `--text-muted` | |
| `.warnText` / `.overdue` | `--warning-ink` 500 / `--danger` 600 (only a passed deadline) | |
| `.hair` | 1 px `--border` | |
| `.dialog`, `.stage`, `.handle` | `Dialog` (`ui/Dialog.tsx:60`), phone = sheet | "Geht das?" uses the smallest size, `default` 34 rem (:20) |
| `.surface`, `.irow`, `.ghead` | `ListSurface`, `ItemRow` (`Patterns.tsx:296`), `GroupedList` head | |
| `.done` | new local class in the card's CSS Module; its text goes into a live region that exists before the text changes (one message per entry) – not `role="status"` on the inserted row (A11Y open finding 1) | |
| spacing `--space-1…6`, `--radius-*`, `--card-pad` (1.5 rem, phone 1 rem) | `ui/tokens.css` | no hex anywhere |

## "Werte ausblenden"

| Mechanic | Rule |
| --- | --- |
| Switch | `core/focus/hideValues.ts` (`useHideValues`, `setHideValues`; `_meta` `focus.hideValues`), the existing device setting |
| Amounts | each amount block in `SensitiveValue` (`note` for a context line without amounts) |
| Bars | with hidden values `Progress` gets `value={0}` and no `aria-valuetext` with a number; "fast aufgebraucht" / "darüber" not rendered (CONCEPT §8) |
| Typing | the capture field works; the confirmation shows the masked amount; the kept draft is masked |
| Toasts | every toast with an amount masks it ("{income} gebucht · …", deposit confirmations, "… gebucht" from a suggestion) |
| Words | a masked amount inside a sentence reads "Betrag ausgeblendet" to screen readers, never nothing (A11Y open finding 3) |
| Test | every package: one render test per surface **and toast** with hidden values asserts no `€` digit in `textContent` and empty bar fills |

## Every package proves

| # | Proof |
| --- | --- |
| 1 | Unit tables named in its hand-off, money as integers (no `/ 100` in logic) |
| 2 | `web/src/core/ai/privacy.test.ts` and `web/src/modules/accounts/__tests__/exclusion.test.ts` green; the vault's `exclusion.test.ts` stays unchanged, `privacy.test.ts` changes only by package 5's extension, which also adds `modules/finance/__tests__/paymentNotes.exclusion.test.ts`; no new `aiSchema` field, collection or computed name |
| 3 | `npm run check`, `npm test`, `npm run e2e`, `npm run check:modules`, `npm run check:i18n` |
| 4 | `npm run check:stimulus` (`web/e2e/stimulus-budget.json`: `d1920--home-all`, `p412--home-all`, `--home-calm`, `--finance`, `--budgets`, `--bookmarks`) inside the budget, or every hit named in the PR; a raise is a ratchet hit that waits for Sven |
| 5 | `web/e2e/usecases/geld-im-blick.spec.ts`: move `IST` (and `FREE_INCLUDES` in 1) to what was measured; table "Numbers" in the PR |
| 6 | Pictures beside the mockup states the hand-off names: 1920 and 412, light and dark, invented data, PR text only (never in the repo) |
| 7 | FOCUS checklist ([FOCUS-GUIDELINES](../../FOCUS-GUIDELINES.md) 1–9) answered in the PR; item 9 names what went |
| 8 | Change note in `.changes/` (de + en); "As built" paragraph in [PACKAGES](../PACKAGES.md) |

## Shared UI rules

| Rule | Where it bites |
| --- | --- |
| At most **one primary button per surface** | card: "Erfassen"; card notices (proposal, rest) and suggestion rows ("Buchen") are secondary/ghost |
| Account choices | up to two accounts as buttons, more as a radio list with one confirming button ("Auf welches Konto?" + `finance.import.next`; "Wo liegt das Geld?" + `actions.save`, always with "Woanders") |
| `{income}` | the COPY head helper (01): only article-free strings carry the main income's category name |
| Live regions | a status region exists in the DOM before its text changes; text present on load (waiting sentence, proposal line) is plain text, not live |
| Bars | in card rows `aria-hidden`; on goal cards `Progress outline` with `valueText` (A11Y open finding 4) |
| Wrapped `sm` controls | row gap ≥ `--space-3` (A11Y open finding 5) |
| Repeated names | "Mehr", "Buchen", "Verwerfen" carry the item's name in their accessible name (A11Y open finding 8) |
| Symbols | "→", "·", a hand-set "−" are `aria-hidden` with a word for screen readers (A11Y open finding 10) |

## Breakpoints

| Rule | Value |
| --- | --- |
| Card narrow | container query on the widget body: `container: card / inline-size`; `@container card (max-width: 26rem)`: capture field takes the row, buttons below; confirmation text on its own line |
| Phone / desktop | `PHONE_QUERY` `(max-width: 899px)` (`ui/Patterns.tsx:61`): dialogs become sheets, row actions move under the text |
| Pictures | 1920 × 1080 and 412 × 915 (render.mjs `VIEWS`) |
| Touch | ≥ 44 px (`--touch`); small buttons keep the 44 px hit strip |

## Not in any package

A bank connection · a new network destination · a credential · red except a passed deadline · a counter that grows · a guess from past spending · a second formula.

## Not specified – ask the designer chat

none
