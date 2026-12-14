# Nemo design specification (final, 2026-10-01)

Result of the eight-round design evaluation with the maintainer (2026-10-01; what each round compared and chose: § 14). Everything below is **decided** unless listed under § 13. This file stands alone: the round files `ROUND-1…7`, their mockups (`mockups/round-2…7`), the readability plan, the visual audit 2026-10-03 and the implementation prompt were removed on 2026-11-10 and are in the git history (`git log --diff-filter=D -- docs/design/`). [`mockups/`](mockups/) keeps only the font and the focus-aid mockups.

Guiding idea: pleasant and easy to use every day, calm, clear, easy on the eyes, not overloaded. Main use: desktop with the mouse; dark theme first; phone must never break.

## 1. Principles

1. **Heute zuerst.** The home screen answers "what needs me today" without scrolling: date, counts, the day list, due money.
2. **Eine Hauptaktion pro Ansicht.** One filled accent per screen; everything else uses accent as text/icon colour. No FAB (Identity 4.0, package 0b-2): on the phone the plus in the middle of the bottom bar is the main action.
3. **Daten vor Dekoration.** Names, numbers and dates carry the hierarchy. No badge, colour or icon that does not help a decision.
4. **Zeilen statt Karten.** Entries are rows (one line of facts, two on narrow widths); cards only group. Density follows content, not the module.
5. **Gleiches sieht gleich aus.** One list row, one segmented control, one page head, one empty state, one dialog/sheet pattern for all modules.
6. **Bewegung nur als Rückmeldung.** Motion confirms what the user did (tick, save, open); navigation does not animate.
7. **Ruhe durch Weglassen.** Fewer borders and labels, generous edges, tight centres; dark is the reference theme, light is derived and checked for AA.

Direction "D": colour and space from "Ruhig und luftig" (A), hairline row dividers from "Dicht und effizient" (B), layered depth from "Weich mit Tiefe" (C); orange is the only accent; gradients brand-only.

## 2. Shell and layout

|                                | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desktop shell                  | **Hybrid sidebar**: 260 px with Favoriten (≤ 5, starred, synced), then collapsible **Bereiche** with their modules, Modul-Bibliothek + Einstellungen at the bottom. One click on the edge handle (or automatically below **1200 px** viewport) collapses it to a **64 px icon rail** (areas as icons with their name as tooltip, Bibliothek, Einstellungen). Rail state is device-local (setting "Seitenleiste: Breit/Schmal"). |
| Top bar                        | search "Suchen oder fragen" (Ctrl+K, max 28 rem) · **one neutral "Neu"** (quick capture; neutral since Identity 4.0, package 0b-2 – the filled accent is the module's action in the page head) · "Werkzeuge" icon **with label** · sync badge (no endless spin) · logo = Home. The search is a quiet surface (`--surface-2`) without a frame at the page's left edge; everything after it (focus chip, "Neu", Werkzeuge, chips, bell, sync) is a group at the right edge, flush with the head's action – on pages that fill the window; pages centred on their maximum width in a very wide window keep their own edges; no accent in the bar (package 0b-R). Desktop: solid `--bg`; phone: translucent (`color-mix(--bg 85%, transparent)` + blur 12 px); a 1 px hairline below. **No FAB on desktop.**                                                                                                                                                                                         |
| Page frame                     | since Identity 4.0 (package 0b-2) one **title row** (eyebrow = area · context, h1 = module/view, one figure with its context line, the module's one filled action on the desktop) with the page's tabs at its lower edge, sticky; phone (QA 7 HD4): the title is the module switch, tabs that do not fit fold into "Mehr ▾", nothing in the head scrolls sideways, 97 px with tabs; no sub-tabs for the area's modules on the desktop and no toolbar row in the head ([MODULE-IDENTITY](MODULE-IDENTITY.md) "Identity 4.0 – draft"); then content. Page widths (`manifest.layout`, `layout/PageContainer`): narrow 45 rem, content 70 rem, wide 100 rem (also Einstellungen: category list + a column of 44 rem that grows to 85 rem on big monitors), full; since Identity 4.0 (package 0b-1) also **reading** = one column at a reading measure, 56 rem growing to 64 rem (`--page-reading`), and **split** = master–detail at the wide width (row below; panel `--split-detail`). No module moved to them yet: the area packages do.                                                                                                                                                                                                                        |
| Master–detail                  | from **1200 px** viewport: list + detail panel `clamp(22rem, 30%, 30rem)` (sticky); below: detail as sheet/dialog. Applies to Rechnungen, Abos, Verträge, Buchungen, Notizen, Accounts, Dokumente, Nachrichten, Kalender (agenda), Datenträger.                                                                                                                                                                                                                               |
| Large monitors                 | **stepped root size** (2026-12-07, was fluid since 2026-10-03): 16 px up to 2239 px viewport width, 18 px from 2240 px, 20 px from 3000 px (`:root` media steps in `tokens.css`, boundaries off common widths; a fluid root made every resize step re-derive all rem sizes; everything is rem incl. sidebar 16.25 rem and rail 4 rem); the "Textgröße" choice overrides it. Home grid 4 columns, panel 32 rem from 2200 px.                                                                                                                                                                                |
| Window snapping / 1280 laptops | sidebar → rail automatically below 1200 px; split views fold to dialogs below 1200 px.                                                                                                                                                                                                                                                                                                                                                                                        |
| Phone (< 900 px)               | bottom nav **by area** (Identity 4.0, package 0b-2): Übersicht · area 1 · **plus** · area 2 · Mehr (the first two visible areas, by default Planen and Geld; the sheet holds first „Suchen“ (opens the search, in thumb reach; QA 7 HD5 – the search also stays in the top bar), then the other areas, Werkzeuge, Bibliothek, Einstellungen); no FAB – the plus is the screen's one entry: on a module page the module's action, on the overview the quick capture; a module page has no module row (QA 7 HD4): its title is the switch, a sheet with the modules of its area (current one marked, 44 px rows); editors and details are **bottom sheets**. Top bar: logo, search, Werkzeuge icon.                                                                                                                             |

## 3. Navigation and information architecture

- **Seven areas** (manifest field `area`; modules stay separate in code and data; disabled modules vanish from their area; an area with no enabled module is hidden): **Heute** (home) · **Planen** (Kalender, ToDos, Erinnerungen, Geburtstage, Habits, Zeiterfassung) · **Geld** (Finanzen, Rechnungen, Abos, Budgets, Verträge) · **Haushalt** (Einkauf, Vorräte, Packlisten, Geschenkideen) · **Wissen** (Notizen, Merkliste, Nachrichten, Links) · **Tresor** (Accounts, Dokumente) · **System** (desktop only: Datenträger, Systeminfo). Order inside an area = manifest `order`.
- **Favourites:** chosen by the user (star in the sidebar/settings), max 5, synced; shown above the areas; no automatic reordering. Default on a fresh install: Kalender, ToDos, Finanzen.
- **Werkzeuge** stay a sheet (tile grid, 44 px tiles with labels, search on top, 3 recent tools first), reachable from the top bar label and the palette.
- **Palette (Ctrl+K)** adds "Neu: ToDo / Termin / …", the area pages and settings sections.
- **Module set per area follows the module plan** (`docs/product/MODULE-PLAN.md`, target picture B): Planen = Kalender (with the tab „Erinnerungen“ after package 5), ToDos · Geld = Finanzen, Rechnungen, Abos, Budgets · Haushalt = Listen (`lists`: Einkauf, Packliste, Checkliste), Vorräte · Wissen = Notizen, Merkliste (incl. Lesezeichen) · Tresor = Accounts, Unterlagen (`vault`, incl. former Verträge) · Personen (`people`: Geburtstage + Geschenke; area assignment – Planen or Wissen – is decided in package 4) · System = Dieser PC (`disk` with tabs Laufwerke · System). Retired: Nachrichten, Habits, Zeiterfassung. Areas with their remaining modules are hidden when empty.
- **Decided (module review 2026-10-01):** Erinnerungen are merged into Kalender in package 5 (events with `kind` Termin/Erinnerung and `notify`, tab „Erinnerungen“); Merkliste stays its own module and absorbs Links (`launcher`) in package 3.

## 4. Home screen ("Heute")

- Header: greeting ("Guten Morgen/Tag/Abend") + full date + count strip (Termine, Erinnerungen, überfällige Rechnungen, ToDos) + "Anpassen". Setting "Begrüßung und Datum" can hide the greeting.
- Grid: container-query columns 1 / 2 / 3 / 4 at 44 / 70 / 95 rem; **"Heute" is the only L widget**, top-left, spans 2 columns; small widgets flow into the remaining columns (column-based flow, no stretched rows). Phone order: Heute, ToDos, Rechnungen, Kontostand, Abbuchungen, Einkauf, Geburtstage, Erinnerungen.
- Widget anatomy: title 15/600 → hero number 32/700 → sub line 14 → rows (two-line on narrow) → "Modul →" link. **Actions inside widgets:** tick ToDos, "Bezahlt" on invoices, snooze reminders, tick shopping chips. Edit mode (drag, size s/m/l, hide, reset) stays. Vault and desktop modules show status only.

### 4a. Widget types and emphasis (2026-10-02, PR `feat/dashboard-variety-system-module`)

Variety comes from **content types**, not decoration: a widget picks the base component that fits its content (`web/src/ui/widgets/`, exported by `@/ui`). Never a special style per module. Every type reads its size from `useWidgetSize()` (the home grid provides it), has a `Skeleton` loading state, an `EmptyState compact` with a next step, and keyboard-reachable controls.

| Type                                                                                          | Component                         | Use                                                                                                                | s / m / l                                |
| --------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| KPI                                                                                           | `KpiWidget`                       | one big number + unit, **context line always** ("897,89 € · 2 überfällig"), trend (arrow + text), sparkline        | number + context / + trend / + sparkline |
| Due list                                                                                      | `DueList`                         | summary line, rows with state right (`StateBadge`), amount                                                         | 3 / 5 / 8 rows                           |
| Progress                                                                                      | `ProgressList`                    | `Progress` rows with percent/target, overrun in danger + icon + text ("27,50 € drüber")                            | 2 / 4 / 6                                |
| Checklist                                                                                     | `ChecklistWidget`                 | tick in the widget, toast "Erledigt" + "Rückgängig"                                                                | 3 / 5 / 8                                |
| Timeline                                                                                      | `TimelineWidget`                  | "Heute": rail with times, "Jetzt" marker (text on a line), next item highlighted ("Als Nächstes"); l adds tomorrow | – / m / l                                |
| Tiles                                                                                         | `TileGrid`                        | quick launch, ≥ 44 px                                                                                              | 4 / 6 / 9                                |
| Status                                                                                        | `StatusWidget`                    | state with icon and **one** action (vault: never content)                                                          | l adds a hint                            |
| Fill level                                                                                    | `GaugeList`, `Ring`               | bar per drive (rings at s), CPU/RAM rings                                                                          | –                                        |
| Primitives                                                                                    | `Sparkline`, `Ring`, `StateBadge` | inline SVG, no chart library                                                                                       |                                          |
| Not built yet: **Feed** (headlines with source and time) – its only module (news) is retired. |

**Emphasis rules (one place each, unit-tested):**

- `dueState(date, today, { soonDays, done })` in `core/time/due.ts`: `overdue` (danger + alert icon + "seit 3 Tagen"), `today` (accent + clock icon + "Heute"), `soon` (≤ 3 days, neutral, "in 2 Tagen"), `later` (muted, date). A finished item is never overdue.
- **Red only for overdue, exceeded or expired.** Accent = "act today". `--warning` = "expires soon" / "almost full". Colour is always paired with an icon or text.
- **"Jetzt wichtig"** (`home/AttentionStrip.tsx`): modules contribute `contributions.attention` (`AttentionItem`: tone `danger|accent|warning`, icon, title, detail, link); `core/modules/contributions.ts` ranks danger → accent → warning and does not cap. One fold rule (`home/attentionFold.ts`): `danger` and entries with `due: 'today'` are cards, however many; everything else waits behind "Kann warten · n" (nothing filled up). An entry a block on the page lists itself (`coveredBy`: agenda, "Heute" card) is left out. Cards are tone steps without a shadow. Items that only exist at runtime (a full drive) are published by the widget into `core/modules/liveAttention.ts`. The strip renders nothing when empty and can be hidden in edit mode (`core:attention` in the layout's `hidden`).
- The widget title links to its module (small chevron, `WidgetDef.to`, default: the module's first route); no orange "Modul →" links inside widgets.
- Density (normal/compact) is a device setting in Settings → Darstellung; widgets use `--row-h` and `--grid-gap`.

### 4b. Colour semantics and structure (2026-10-05, `feat/readability`)

Colour carries meaning and is **always paired with an icon or a text label**; titles, body text and ordinary icons stay neutral. Table (code: `ui/semantics.ts`, test `semantics.test.ts`):

| Meaning                    | Token                                          | Pair                        | Shown as                                                                                       |
| -------------------------- | ---------------------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------- |
| overdue / error / exceeded | `--danger`                                     | alert icon + "seit 3 Tagen" | left stripe, `StateBadge`, group head                                                          |
| today / urgent             | `--accent`                                     | clock icon + "Heute"        | stripe, badge                                                                                  |
| soon (≤ 3 days)            | `--text-muted`                                 | "in 2 Tagen"                | text only                                                                                      |
| done                       | `--text-3` + strike                            | check / strike              | row                                                                                            |
| inactive                   | `--text-3`                                     | label ("pausiert")          | row                                                                                            |
| income / expense           | `--success` / `--danger`                       | sign (+/−)                  | amount only                                                                                    |
| connected / locked         | `--success` / `--warning`                      | icon + word                 | `StateBadge`                                                                                   |
| category 1…6               | `--cat-1…6` (≥ 3:1 on surface, light + dark)   | dot **and** name            | chips, calendar stripe; assigned per module with `categoryColor()`                             |
| navigation area            | `--area-color` (= a `--cat-*`) via `data-area` | area name next to it        | area icons in the rail, tile of the active area (rail, bottom bar), module library blocks |
| module identity            | `--module-color` (= a `--mod-*`) via `data-hue` | module icon + title next to it | icon chip and 4 px left edge on widget cards, module frame and the calendar's today column; active nav icon; first chart series. Off: "Modulfarben" / "Ruhig" → grey |

- No decoration colours: links in widgets are neutral (`--text-muted`, underlined); accent = primary action, the open tab, "today". No accent in the app frame (package 0b-R): a module's icon is in its hue, the current module is a capsule in that hue, Übersicht, Bibliothek and Einstellungen the same capsule in grey; the area colour is the icon of every area in the rail and the tile of the active one, and the active item of the bottom bar (icon and bar; Übersicht in text ink; design check K6).
- Calendar blocks/chips are neutral (`--surface-2`, own events `--accent-soft`); the kind shows as a 3 px left stripe (`--kind`) and in the title/tooltip. Birthdays/invoices/subscriptions use category stripes, deadlines (`cancel`, `end`, `expiry`) `--warning`, never red.
- **"Ruhig" colour mode** (Einstellungen → Darstellung → Farben, `data-color='calm'`): `--cat-*`, `--success`, `--warning`, `--info` become muted; only overdue and today keep colour.

**Structure rules (implemented in `GroupedList`, `ItemRow`, `Prose`):**

1. Groups by space first; one hairline only between _different_ groups, never between every entry of a group (rows inside a surface keep their own hairlines).
2. Group heads: 13 px, `--text-3`, collapsible, with a count; time groups "Überfällig / Heute / Morgen / Diese Woche / Später / Ohne Datum" (`core/time/groups.ts`), status groups "Offen / Bezahlt". Overdue/today heads are tinted but always carry their word. Fold state is device-local (`tm-groups-closed`).
3. Card head = title left, key figure right (13 px muted); zebra only in dense tables.
4. Running text: `max-width: var(--measure)` (68 ch), paragraph spacing instead of blank lines, hanging indent in lists (`ui/Prose`).
5. Numbers right-aligned and tabular, units muted. Urgency stripe: `ItemRow tone="overdue|today"` (3 px, with a badge or text in the row).
6. Calendar week/day: full hour line clearly visible, half hour a hint, weekend tinted, today a soft wash, "now" line in accent with a dot.
7. Settings: sections via `SettingsGroup` (title + hint), rows with description; a section per topic ("Lesen", "Darstellung"), no endless rows.

### 4c. Reading aid ("Lesehilfe", Bionic style)

`ReadableText` (`core/text/ReadableText.tsx`, engine `core/text/readable.ts`): word starts get `[data-rs]`; share 30/40/50 %, minimum word length 4, numbers/amounts/dates/codes/URLs/e-mails/ALL-CAPS skipped, graphemes via `Intl.Segmenter` (no cut inside an umlaut), hyphenated compounds word by word, start capped at 6 graphemes, memoised (LRU 500). **Contrast first, weight second** (strong weight at small sizes was hard to read): each emphasised text sits in one wrapper `[data-rt]` whose `data-ink` is measured after layout (`core/text/ink.ts`): `p` = primary text colour → the whole text is dimmed a step (74 %) and the word starts keep full ink; `m` = muted token → the starts are brightened to the primary ink; `o` = coloured text or filled buttons → weight only. Both are AA-safe by construction. Styles: **Weich** (default; start weight 500, headings 700) · **Nur Kontrast** (no weight change at all, calmest) · **Fett** (650 / 800).

- **Reaches (almost) all text automatically:** the app compiles JSX with `jsxImportSource: '@/core/text/readjsx'`, whose runtime wraps string children of ordinary elements into `ReadableText` (components never need to opt in). Hosts never wrapped: `input`, `textarea`, `select`, `option`, `code`, `pre`, `kbd`, SVG text. React Router `Link`/`NavLink` text counts as link text.
- **Coverage (Einstellungen → Darstellung → Lesen → Umfang):** 25 % running text (`p`, `blockquote`, `dd`, explicit prose) · 50 % + headings, list items and `ItemRow` titles/teasers · 75 % + labels, table cells and all other text · 100 % + buttons, links and navigation. Also: on/off (**default off**, Umfang 25 %), share, strength; `Alt+L`; one-time offer on the welcome card.
- **Never:** inputs, numbers, code, and the password vault (`accounts`) and document vault (`vault`) routes (`NoReadAid` in `router.tsx`, test `ReadableText.test.tsx`). No role, label or `<b>/<strong>`: screen readers read plain text. Nothing animates. Cost: with the aid off no measurable overhead; on, DOM size grows with the number of words (2 000 list rows ≈ 7× render time in jsdom) – use 25–75 % for very long lists.
- "Fokus-Lesen" (`ReaderView`): note editor → wide dialog with `Prose` and the aid forced on.

## 5. Tokens

Neutral base **cool** (warm and graphite were rejected, § 14); every pair is AA, ratios in § 5a. Hex values are the implementation targets for `web/src/ui/tokens.css`.

| Token                                             | Dark                                                                                           | Light                                                            | Use                                                                                                      |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `--bg`                                            | `#0f1316`                                                                                      | `#f3f4f4`                                                        | page, sidebar, rail                                                                                      |
| `--surface`                                       | `#171c20`                                                                                      | `#ffffff`                                                        | cards, widgets, panels, dialogs, inputs                                                                  |
| `--surface-2`                                     | `#1f2529`                                                                                      | `#eaecee`                                                        | chips, segmented track, skeleton, placeholders                                                           |
| `--surface-raised` / `--surface-sunken` (4.0) | `#1b2126` / `#0c0f12` | `#ffffff` / `#e9ecee` | tone steps: raised = card, list surface, panel; sunken = control track, disabled control (text, muted and meta ink AA on both) |
| `--calm-ink` (4.0) | `#9da2a6` | `#565a5e` | the grey every hue becomes in the calm colour mode: no cast, ≥ 4.5:1 on every surface |
| `--border`                                        | `#262d32`                                                                                      | `#e2e5e8`                                                        | hairline dividers between rows of a list or a form, top/bottom bar line; never a frame |
| `--border-strong`                                 | `#6b767e`                                                                                      | `#76838c`                                                        | input and secondary-button borders (≥ 3:1 on surface-2)                                                  |
| `--text`                                          | `#eceff1`                                                                                      | `#171f24`                                                        | body, titles, amounts                                                                                    |
| `--text-muted` (text-2)                           | `#aab4bb`                                                                                      | `#55636b`                                                        | secondary text, nav items                                                                                |
| `--text-3` (new)                                  | `#88939b`                                                                                      | `#5f6c75`                                                        | meta, captions, eyebrows (≥ 4.5:1 on surface-2)                                                          |
| `--accent`                                        | `#ff9a57`                                                                                      | `#b5430c`                                                        | primary action, open tab, "Termin"                                                                       |
| `--accent-hover`                                  | `#ffb07a`                                                                                      | `#963709`                                                        | hover on filled primary                                                                                  |
| `--accent-contrast`                               | `#1b0f06`                                                                                      | `#ffffff`                                                        | text on filled accent                                                                                    |
| `--accent-soft`                                   | `#2e241c`                                                                                      | `#fbe9de`                                                        | selected row, Termin chip                                                                                |
| `--danger` / `--success` / `--warning` / `--info` | `#f4a39c` / `#7fd3a3` / `#e8b85a` / `#7cc7e8`                                                  | `#b3261e` / `#1b7545` / `#8a5a00` / `#1f5fa8`                    | status text; soft bg = `color-mix(in srgb, <status> 15%, transparent)` (replaces the four `-soft` hexes) |
| `--viz-1` / `--viz-2`                             | `#4fb3ad` / `#ff9a57`                                                                          | `#16847f` / `#c94f12`                                            | chart series 1/2; further series `--border-strong`                                                       |
| `--focus`                                         | `#ffb07a`                                                                                      | `#963709`                                                        | `outline: 2px solid` + `outline-offset: 2px` (replaces the 3 px box-shadow ring)                         |
| `--overlay`                                       | `rgb(0 0 0 / .55)`                                                                             | `rgb(0 0 0 / .45)`                                               | dialog backdrop, no blur                                                                                 |
| `--shadow-1` (level 1)                            | `0 1px 0 rgb(255 255 255 / .04) inset, 0 8px 24px rgb(0 0 0 / .35), 0 1px 2px rgb(0 0 0 / .3)` | `0 1px 2px rgb(23 31 36 / .06), 0 8px 24px rgb(23 31 36 / .07)`  | floating only, a small lift (selection bar); cards, widgets, panels are tone steps since Identity 4.0 |
| `--shadow-2` (level 2)                            | `0 16px 48px rgb(0 0 0 / .45), 0 2px 6px rgb(0 0 0 / .3)`                                      | `0 16px 48px rgb(23 31 36 / .18), 0 2px 6px rgb(23 31 36 / .08)` | menus, dialogs, sheets, FAB, toast, drag overlay                                                         |
| `--ocean-from/to`                                 | unchanged                                                                                      | unchanged                                                        | **brand only**: splash, empty-state fish, images                                                         |
| Removed                                           | `--accent-2`, `--accent-2-soft`, `--surface-glass`, `--danger-soft` … `--warning-soft`         |                                                                  | teal is no UI colour (charts via `--viz-1`); soft backgrounds via `color-mix`    |

- Accent variants teal / coral / lagoon stay as user options and replace only `--accent*`. `--focus` stays on the default orange hue in both themes (identity v3.1, until then teal `#0b6f72` in light), so the ring never blends into the accent it surrounds.
- Radii: `--radius-xs` 3 (small marks and colour swatches, never a control) · `--radius-sm` 8 (chips in rows, kbd) · `--radius-md` 12 (buttons, inputs, nav items, icon buttons) · `--radius-lg` 16 (cards, widgets, panels) · `--radius-xl` 20 (dialogs, sheets) · full.
- Spacing: 4-px grid `--space-1…7` = 4 / 8 / 12 / 16 / 24 / 32 / 48; card padding 22–24; grid gap 24 (compact 16); row height 44 (phone 48, compact 36); hairline 1.
- Depth (Identity 4.0, package 0b-1): tone steps, not shadows. Page (solid `--bg`) · a group on it (`--surface-raised`, no border, no shadow) · a recess (`--surface-sunken`: control tracks, disabled controls); at most two levels. Shadows only for what floats (`--shadow-1` a small lift, `--shadow-2` menus, dialogs, sheets, toast). `Card`, `ItemList`/`ListSurface` and `Segmented` follow it; surfaces a page draws itself move with its area package (ratchet values `borders`/`shadows`). Top bar / bottom nav translucent + blur 12 px. No gradients outside brand surfaces.

### 5a. Contrast ratios (WCAG 2.1, computed from the hex values in § 5)

Text needs ≥ 4.5:1, UI parts (borders, focus ring, chart marks) ≥ 3:1. The live values in `tokens.css` are guarded by `ui/tokens.test.ts`; recompute this table when a hex in § 5 changes.

| Ink | Dark: bg / surface / surface-2 / sunken | Light: bg / surface / surface-2 / sunken |
| --- | --- | --- |
| `--text` | 16.2 / 14.9 / 13.4 / 16.6 | 15.2 / 16.7 / 14.1 / 14.1 |
| `--text-muted` | 8.8 / 8.1 / 7.3 / 9.1 | 5.6 / 6.2 / 5.2 / 5.2 |
| `--text-3` | 5.9 / 5.5 / 4.9 / 6.1 | 4.9 / 5.4 / 4.6 / 4.6 |
| `--calm-ink` | 7.2 / 6.7 / 6.0 / 7.5 | 6.3 / 7.0 / 5.9 / 5.9 |
| `--accent` | 8.9 / 8.2 / 7.4 / – | 5.1 / 5.6 / 4.7 / – |
| `--danger` / `--success` | 9.4 / 8.6 / 7.8 · 10.4 / 9.6 / 8.7 | 5.9 / 6.5 / 5.5 · 5.2 / 5.7 / 4.8 |
| `--warning` / `--info` | 10.2 / 9.3 / 8.4 · 9.9 / 9.1 / 8.3 | 5.4 / 5.9 / 5.0 · 5.8 / 6.4 / 5.4 |
| `--focus` (UI) | 10.4 / 9.6 / 8.7 | 6.7 / 7.4 / 6.2 |
| `--border-strong` (UI) | 4.0 / 3.7 / 3.3 | 3.5 / 3.9 / 3.3 |
| `--viz-1` / `--viz-2` (UI) | 7.5 / 6.9 · 8.9 / 8.2 (bg / surface) | 4.1 / 4.5 · 4.1 / 4.6 (bg / surface) |
| `--accent-contrast` on `--accent` | 9.0 | 5.6 |

`--surface-raised` is `#1b2126` in dark (between surface and surface-2, so its ratios lie between those columns) and `#ffffff` in light (= surface).

## 6. Typography and icons

- **Inter Variable**, local, OFL, the only family; `--font-mono` system stack for tokens/keys only.
- Scale: hero `clamp(2rem, 1.6rem + 1.2vw, 2.75rem)`/700/1.1 · h1 32/600/1.1 (phone 28) · h2 20/600/1.25 · body 16/400/1.6 (default; compact 1.4, airy 1.75) · label 15/500 · meta 13/400 `--text-3` · caps 11/600/+0.06 em uppercase · badge 12/600. Letter-spacing −0.02 em at ≥ 28 px. Weights 400/500/600/700 only.
- `font-variant-numeric: tabular-nums` on every amount, time, date, counter, table.
- Hierarchy in a row: title 16/400 `--text`, meta 13 `--text-3`, amount 16/600 right. In a widget: title → hero → sub → rows.
- Root size follows the setting "Textgröße": Klein 14.4 / Normal 16 / Groß 18 / Sehr groß 20 px; everything is rem-based. Line spacing: Kompakt / Normal (1.6) / Luftig. At most three text sizes per view, one title weight (600).
- Icons: **Lucide** only, 20 px at **1.5 px stroke** (1.75 at 16 px; rail 22 px). No filled icons, no emoji. Empty state: fish mark 56–64 px at 35 % in `--text-3`, one sentence, one button; no module illustrations.

## 7. Components (`web/src/ui`)

| Component                                    | Spec                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Button                                       | primary = filled accent, **once per view** (page head or dialog foot) · secondary = 1 px `--border-strong` · quiet = text (Abbrechen, side paths) · danger = text in `--danger`, filled red only in confirm dialogs · row button 28–32 px with 44 px hit area · icon button 40 px, radius 12, `--surface-2`. Disabled is a state of its own (AE1): `--surface-sunken`, label `--text-3`, no accent, no opacity; quiet variants only lose their ink. Hover: background change, no transition; press: scale .97.                        |
| Fields                                       | label above (never placeholder-as-label), 44 px, radius 12, 1 px `--border-strong`, focus = 2 px `--focus` outline + 2 px offset; error = `--danger` border + sentence below; hint 13 px `--text-3`; date fields show a human hint ("Montag, in 6 Tagen"); search fields with icon, in the page head/toolbar. `SelectField` replaces native `<select>` styling.                                                       |
| Switch / Checkbox / Segmented / Chips / Tabs | switch 44×26 accent-on; checkbox 24 px radius 8 (`--radius-sm`) accent fill; segmented 40 px pill track `--surface-sunken` (options 32 px with a mouse, 44 px on touch: design-rules), active = `--surface-raised` + weight, no shadow (**filters only**); chips 32 px, active `--accent-soft`; tabs = underline, **the one navigation between the views of a page** (baseline `segmented-views` holds the view switches still built with `Segmented`). All hit areas ≥ 44 px (Segmented with a mouse alone: the exception in design-rules). **Module-level copies of Segmented, progress bars and inputs are removed.**                                                                                       |
| Card                                         | grouping only: radius 16, a raised tone step (`--surface-raised`), no shadow, no border (Identity 4.0), padding 22–24, title 15/600, optional hero.                                                                                                                                                                                                                                                                                                                            |
| ItemRow                                      | **the single list pattern**: 44 px (phone 48, compact 36), rows on a `ListSurface` (raised tone step, hairline between rows only, no frame, no shadow), radius 10 on hover/selected; left checkbox/icon/avatar; main = title + 13 px meta (stacked on narrow); right = tabular amount/date; row actions appear on hover/focus (desktop) or by swipe (phone). Selected `--accent-soft`; done = `--text-3` + strike. `ItemList` grid mode is kept only for Links tiles and Werkzeuge.         |
| Table                                        | only Finanzen Buchungen and Zeiterfassung: caps header, hairlines, right-aligned tabular amounts, income in `--success`.                                                                                                                                                                                                                                                                                              |
| Dialog / Sheet                               | desktop centred dialog 34 rem (forms) / 40 rem (quick capture), radius 20, shadow-2, backdrop `--overlay` without blur; phone = bottom sheet with grab handle, max 88 vh, keyboard-safe; Esc / backdrop / swipe-down closes, draft kept 30 s, confirm only if fields were filled. Setup assistant keeps full-screen. Focus into the dialog on open, back to the opener on close; `data-autofocus` on the first field. |
| Toast                                        | **bottom centre on every screen** (phone: above the bottom bar), shadow-2, icon + sentence + **Rückgängig**, 6 s, max 2 stacked, `--z-toast`; every state-changing action gets one. Reminders never use toasts.                                                                                                                                                                                                       |
| Badge                                        | status only: Termin (accent-soft), Erinnerung (surface-2), überfällig (danger 15 %), bezahlt (success 15 %), läuft ab (warning 15 %), Beta/Info (info 15 %). Never decorative.                                                                                                                                                                                                                                        |
| States                                       | loading = `Skeleton` (3 bars, shimmer, static under reduced motion); empty = `EmptyState` (fish, sentence, button) / `compact` in widgets; error = inline box (icon, sentence, retry); sync errors in the shell banner, not toasts.                                                                                                                                                                                   |
| Progress                                     | `ui/Progress` (`scaleX`) everywhere (Budgets, Packlisten, setup, vault meter).                                                                                                                                                                                                                                                                                                                                        |
| Quick capture                                | "+ Neu", `N`, FAB: one text field → locally parsed chips (type, amount, date, recurrence, account default); `Tab` cycles the type, `Enter` creates, `Ctrl+Enter` opens the full form pre-filled; inside a module its type is pre-selected. Phone: sheet.                                                                                                                   |
| Full form                                    | required fields first (big amount with sign toggle in finance), optional behind "Mehr" chips expanding inline; footer Abbrechen · Speichern und neu · **Speichern**; validation on blur and submit, focus to the first error. Inline add row stays for ToDos, Einkauf, Packlisten.                                                                                   |

### 7a. Layout rules that prevent visual defects (2026-10-03, visual audit)

The audit (branch `fix/visual-polish-notifications`, 6 viewports from 412 to 3440 px × light/dark, seed `medium`, 18 findings) fixed #1 and #3–#15 with the rules below; #2 was load time, not a defect. Decisions taken with it: fluid root size on large monitors (§ 2), reminders "open" = fired notifications not yet acknowledged (the two notification-centre buttons sit in the widget "Als Nächstes"), the in-app reminder card off by default (users who had switched it on explicitly keep it). Still open: #17 and #18 (ROADMAP "Design / UX"); #16 (wordmark clipped) was superseded by logo v2. `e2e/layout.spec.ts` checks every page for horizontal overflow at 8 viewports.

- **Grid heights:** a card grid never lets cards size themselves. Home grid: `grid-auto-rows: minmax(var(--widget-unit), auto)`, `align-items: stretch`, size classes are row spans from two columns on (s = 2, m = 3, l = 4 units); content that needs more grows the row, nothing is clipped. Pinned by `home/gridSizes.test.ts` and `e2e/layout.spec.ts`.
- **Truncation:** one rule for every text block in a row, tile or widget list: at most `--clamp-lines` (2) lines, then an ellipsis, full text in `title`; flex/grid children that hold text get `min-width: 0`; never `overflow-wrap: anywhere` and never a fixed `min-width` on the text part (`ui/truncation.test.ts`). Tiles are ≥ 10 rem wide and fill their cell.
- **Two-column lists with children** (ToDos + subtasks) use column flow (`column-count`, `break-inside: avoid`), never a grid with `align-items: start`.
- **Sub-views of a page** (Kalender | Erinnerungen, Merkliste | Lesezeichen) are a `Segmented` in the page head (`PageHeader views`), not a second underline tab row under the area tabs. Toolbar actions that are not primary (Heute) are quiet buttons.
- **Inputs:** `type="search"` fields get the default placeholder "Suchen …"; every text field shows an example or placeholder when empty.
- **Reminders are pulled, not pushed:** a bell in the top bar (quiet count, `aria-live`) opens the notification centre dialog ("Nächste Erinnerung", "Zufällige Erinnerung", open list, "Alle gelesen"). The automatic card (`ReminderPrompt`) is opt-in (Einstellungen → Benachrichtigungen), position top/bottom right, optional auto-hide; it respects safe areas and never covers the phone's bottom bar.

## 8. Interaction

- **Keyboard (desktop):** `Ctrl+K` search/ask · `N` new (quick capture) · `G` then `H/P/G/A/W/T` go to area (Heute, Planen, Geld, hAushalt, Wissen, Tresor) · `J/K` or arrows select row · `Enter` open, `E` edit, `Space` tick · `Ctrl+Z` undo (last 10, also after the toast) · `?` shortcut sheet · `Esc` close / clear selection · `/` focus list search · `Alt+Home` stays. Single letters never fire inside inputs or dialogs and can be switched off as a whole (Einstellungen → Tastenkürzel → Einbuchstaben-Kürzel, WCAG 2.1.4; module keys too). `Alt+L` (reading aid) never in text fields and not on Apple keyboards (Option+L types „@“).
  | Key | Action |
  |---|---|
  | `T` then `T/R/Q/U/D/S/C/Z/W/X/I/P/V` | open tool (timer, calc, QR, units, dates, screenshot, currency, timezones, dice, text, image, PDF, dev); only tools that are on |
  | `F2` `F3` `F8` `F9` `F10` | Neu erfassen · Suchen · Timer · Rechner · Cockpit; Heute, Fokus starten, Einstellungen start without a key (F6/F7 belong to the browser's keyboard navigation until assigned); rebindable (Einstellungen → Allgemein → Tastenkürzel); work inside fields; `F4` = voice; `F1` `F5` `F11` `F12` and combinations such as `Alt+F4` are refused |

  Details: [features/shortcuts.md](../features/shortcuts.md).
- **Mouse:** row actions on hover; right-click = same menu as "…"; drag-and-drop (dnd-kit) for ToDo order, home widgets, Einkauf, calendar move/resize (15-min steps).
- **Multi-select:** checkbox / Shift-click ranges / long press → bulk bar (Erledigt · Verschieben · Löschen · Abbrechen).
- **Touch:** swipe right = done/paid (green reveal 72 px), swipe left = move/snooze; long press = multi-select; pull-to-refresh only with sync on.
- **Undo everywhere:** every write via `createRepo` is undoable through the toast and `Ctrl+Z`; deletes are soft with a 30-day "Papierkorb" page under Einstellungen (tombstones exist; GC stays as today).
- **Focus:** 2 px ring on everything interactive; focus moves to `main` on navigation (kept), into dialogs on open and back on close.
- **Settings (device-local):** Textgröße Normal/Groß · Dichte Normal/Kompakt · Seitenleiste Breit/Schmal · Bewegung follows the OS (read-only note).

## 9. Motion

- Durations `--dur-fast` 120 / `--dur` 200 / `--dur-slow` 250 ms; closing in half; easing `cubic-bezier(.22,1,.36,1)` entering, `cubic-bezier(.2,0,0,1)` state changes, linear crossfades. Only `transform`/`opacity` (+ `background`/`border-color` on controls ≤ 44 px); never width, height, surface colour, shadow, blur.
- Patterns: tick (box 120, check scale 200, strike; row leaves after 600 ms via translateX 16 + fade 250, next row moves up) · save = press scale .97 + toast translateY 24→0 250 · dialog = backdrop fade 200 + scale .96→1, sheet translateY 250 · **page/area/tab switch = 120 ms crossfade + tab indicator translateX 200** · skeleton shimmer (only loop) → content fade 200 · chart bars scaleY 250 + 30 ms stagger on first appearance only · drag lift shadow-2 + scale 1.02, settle 200 · badge pop once.
- Removed: `pageIn`, `itemIn` stagger, `pillIn`, endless sync spin (one pulse when a sync ends), backdrop blur, width/colour/shadow transitions. `prefers-reduced-motion`: all durations and delays 0, shimmer static.

## 10. Modules

Decided per module in round 7; highlights first, then the table for all modules. Every module keeps its data model; what changes is the page frame, the list pattern (ItemRow), create (quick capture + full form) and the widget (hero number + rows + action).

- **Kalender:** week = time grid 07–21 h (44 px/h), all-day row (ToDos with date, birthdays, invoices), today column tint 5 %, now line, one colour per kind (Termin accent, Erinnerung grey, extern info), overlapping items share width; agenda column 22 rem from 1200 px; phone default Agenda, week = 3 days, month = dot grid; slot click creates, drag moves (15-min steps); detail = panel (desktop) / sheet (phone); widget "Heute" = day list with kinds, tomorrow below, tick (ToDo) and snooze (Erinnerung).
- **Finanzen:** hero "Verfügbar" + breakdown line (Kontostand · offene Rechnungen · Abos bis Monatsende), 3 KPI cards with delta, 6-month bar chart, categories as rows with inline bars + percent, Buchungen side column; Buchungen tab = table. Phone: KPIs as one-line rows.
- **Rechnungen / Abos / Verträge / Budgets:** rows with sums in the toolbar, panel details, "Bezahlt" row button; Abos without a visible switch label; Budgets with `ui/Progress`.
- **Tresor (Accounts):** status pill "Entsperrt · Windows Hello", "Sperren" always visible, auto-lock countdown in the panel, per-row copy, secret rows (reveal/copy), TOTP ring, health line; red only for weak/reused; lock screen = one centred card; widget status only.
- **Datenträger:** treemap keeps its categorical palette (documented exception) + accent selection outline; detail panel with facts, Korb with "Frei danach", one primary "In den Papierkorb"; safety text once.
- **Systeminfo** folds into Dieser PC (`disk`, tab „System“) per the module plan; Datenträger spec applies to the Laufwerke tab.
- **Einstellungen:** section list left (16 rem), content 44 rem, option rows ≥ 56 px, segmented instead of native selects, order Darstellung · Favoriten & Bereiche · Übersicht · Benachrichtigungen · Sync & Backup · KI-Assistent · Werkzeuge · Tresor & Sicherheit · Lokale API · Einrichtung (end, when data exists) · Über Nemo; phone = category list as the first level (icon + one line), then the content with a back link (decided in `feat/settings-overhaul`, replaces the chip row); categories and registry: [decisions/ui-shell.md](../decisions/ui-shell.md).
- **Finanzen details:** period segmented Monat · Quartal · Jahr; chart two series `--viz-1/2`, y-axis in k, dashed grid; Buchungen column grouped by day with a category icon, income green; Buchungen tab = table (date, payee, category, account, amount) with filter row and bulk categorise; Konten and Kategorien = rows with inline edit; quick capture "Supermarkt 23,40" → Ausgabe heute, Standardkonto; phone chart scrolls horizontally. Widget "Kontostand": hero + account rows + sparkline.
- **Tresor details:** security is shown as status, not alarm; list row = initial tile, title + username, copy button (toast "Passwort kopiert · wird in 30 s gelöscht"); panel: secret rows masked by default, TOTP 30 s ring, website with open button, health line (zxcvbn, reuse, age), history; unlocking returns to the exact spot; phone detail as sheet, the row's copy button is the main action.
- **Datenträger details:** breadcrumb, scan status right, segmented Karte · Liste · Typen; panel 22 rem with folder facts and three actions (Öffnen, In den Korb, Duplikate); system folders muted and not selectable; desktop-only.

Per module (round 7 § 2). Rows marked → describe modules merged since (`product/MODULE-PLAN.md`): their row pattern carries over to the target; retired modules are not restyled.

| Module (area) | Main view | Detail | Create | Widget | Special |
| --- | --- | --- | --- | --- | --- |
| Kalender, Finanzen, Accounts, Datenträger, Einstellungen | see above | panel/sheet | see above | see above | |
| ToDos (Planen) | lists as a chip row (Alle · Eingang · … · +), rows with checkbox, due, priority dot; sections Überfällig / Heute / Später | panel with subtasks, notes | inline row (kept) + quick capture | "Offene ToDos": hero count + 5 rows + tick | swipe right = done; `Space` ticks; board view stays an idea |
| Erinnerungen → Kalender | rows: time, title, recurrence, switch | sheet | quick capture ("Oma anrufen 10:30 täglich") | next 3 + snooze | |
| Geburtstage → Personen | rows grouped by month, "in N Tagen", age | sheet | quick capture ("Anna 3.10.1950") | next birthdays | in the calendar's all-day row |
| Habits (Planen) | rows with a 7-day dot strip + today's checkbox, streak | sheet | quick capture | "Heute" strip with ticks | dots, not pills; 24 px targets |
| Zeiterfassung (Planen) | timer card (one primary Start/Stop), day groups as table | sheet | quick capture ("Projekt X 2h") | running timer / today total | tabular numbers; export |
| Rechnungen (Geld) | rows (payee, due, amount, Bezahlt), filter Offen · Bezahlt · Alle, sum | panel | quick capture | due invoices + Bezahlt | overdue in `--danger` meta only |
| Abos (Geld) | rows (name, cycle, next date, amount, switch), monthly/yearly sums | panel | quick capture | next charges | no visible switch label |
| Budgets (Geld) | rows with inline `ui/Progress`, remaining amount; Sparziele tab | panel | form | budget bars | |
| Verträge → Unterlagen | rows (name, provider, end date, notice window) | panel | form | ending soon | "läuft ab" only when the notice window opens |
| Einkauf, Packlisten → Listen | one list, inline add on top, done items fold below, swipe to tick; Packlisten with progress in the head | – | inline (kept) | open items as chips / progress per list | Vorräte → Einkauf via event |
| Vorräte (Haushalt) | rows grouped by place, expiry badge, "Nachkaufen" → Einkauf | sheet | form | expiring soon | |
| Geschenkideen → Personen | rows grouped by person, status chips | sheet | quick capture | next occasion | |
| Notizen (Wissen) | rows (title, first line, pinned on top) + search; editor as panel on desktop | panel/sheet | quick capture ("Notiz: …") | pinned notes | editor gets the width |
| Merkliste (Wissen) | rows with kind icon (lesen/sehen/Ort/Idee), tag chips, Offen · Erledigt | sheet | quick capture (URL paste) | open items | absorbs Links |
| Nachrichten (retired) | rows with source, time, unread dot; reader as panel | panel | – | headlines | no `aiSchema` |
| Links → Merkliste | tiles (launcher), one size, 44 px | sheet | form | – | |
| Dokumente (Tresor, now Unterlagen) | rows with type icon, size, date; preview panel | panel | upload | status only | |
| Systeminfo → Dieser PC | one two-column facts list with live values | – | – | CPU/RAM/battery mini | refresh = one quiet button |
| Werkzeuge (sheet) | tile grid, 44 px labelled tiles, search on top, 3 recent first | inside the sheet | – | – | top-bar label and `Ctrl+K` |
| Setup-Assistent | full-screen dialog, step list left, content right, shared fields/buttons | – | – | checklist card on Home | |

Accounts are created by form only, never by quick capture; vault and desktop widgets show status only.

## 11. Accessibility

- Contrast: all token pairs AA (text ≥ 4.5:1 on bg/surface/surface-2, UI ≥ 3:1), guarded by `ui/tokens.test.ts` extended with `--text-3`, `--border-strong` on `--surface-2`, status on surface, `--focus` on surface, both dark blocks identical.
- Targets ≥ 44 px everywhere (segmented 38 px visual + padding, checkbox 24 px + hit area); phone rows 48 px.
- Focus visible on everything; dialogs trap focus; `aria-current`, live regions for toasts and drag announcements (kept).
- Reduced motion = no motion; "Textgröße Groß" = 18 px root; "Dichte Kompakt" never below 36 px rows.
- axe (`e2e/a11y.spec.ts`) extended to seeded data, `data-theme` and accent variants, both densities.

## 12. Repo rules that stay untouched

Internal identifiers (`io.github.sgnemo.taschenmesser`, storage keys `tm-*`, DB name, backup ids, package names), security and signing, vault crypto, AI privacy (no user data to models, `accounts` without `aiSchema`/widget entries), local API rules, data envelope and `createRepo`, module isolation (areas are navigation only). The Disk block list, typed confirmation and recycle-bin-first stay as they are.

## 13. Open items (not decided, implementation may propose)

- ~~Merging Erinnerungen into Kalender and Merkliste into Notizen~~ – **decided:** Erinnerungen → Kalender in package 5, Merkliste stays its own module (see § 3).
- ~~Favourites UI~~ – **decided (PR 2):** star on sidebar items (hover/focus) plus a switch list in Einstellungen; default on a fresh install: Kalender, ToDos, Finanzen.
- Papierkorb page scope (which collections, 30-day purge vs. manual).
- Werkzeuge: whether the sheet becomes an area page on the phone.
- Phone week view = 3 days vs. 1 day with horizontal swipe.
- ~~`docs/design/` budget warning~~ – **done:** `docs/design/` and `docs/product/` are exempt in `web/scripts/check-docs.mjs`.

## 14. How the rounds decided (2026-10-01)

| Round | Compared | Chosen | Rejected, and why |
| --- | --- | --- | --- |
| 1 Diagnosis | the app as it was: what works, S1–S3 problems, daily scenarios in clicks | keep token discipline, Inter with tabular numbers, the `Ctrl+K` palette, free-text quick capture, home widgets, cross-module calendar, vault split view; answers: main use desktop + mouse, dark first, phone must never break | – |
| 2 Direction | A "Ruhig und luftig", B "Dicht und effizient", C "Weich mit Tiefe"; principles | D = surfaces and space of A, hairlines of B, depth of C; the seven principles (§ 1) | C's gradients and glass (contrast, performance); B alone (feels like a tool, small type on 2560) |
| 3 Layout | L1 grouped sidebar, L2 rail + area column, L3 top navigation; 7 areas | L1 that collapses to L2's rail (§ 2); areas (§ 3); phone nav by area | L3 (crowded below 1400 px, no vertical scanning); L2 alone (module names hidden until an area is chosen, two columns cost 300 px at 1280) |
| 4 Tokens | neutral bases cool, warm, graphite with the same orange | cool (§ 5); Inter only; teal out of the UI; icon stroke 1.5 | warm (orange looks brownish on buttons), graphite (characterless) |
| 5 Components | base components, quick capture vs. full form, keyboard scheme, Textgröße/Dichte | §§ 7–8 as written, both settings | module pages opening the full form directly; `Ctrl+K` only |
| 6 Motion | six feedback patterns vs. the animations of the time | § 9; navigation = 120 ms crossfade only (over "truly none"), no motion on first render or data updates | `pageIn`, `itemIn` stagger, `pillIn`, endless sync spin, backdrop blur, width/colour/shadow transitions |
| 7 Modules | Kalender, Finanzen, Tresor, Datenträger, Einstellungen in detail; table for all modules | § 10 | – |

Measurements behind it (clicks per scenario, before/after screenshots) are in the git history of the removed round files.
