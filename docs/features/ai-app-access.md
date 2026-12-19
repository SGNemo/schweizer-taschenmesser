# AI access to the whole app (concept, not built)

Goal: in a chat, the AI (local model or API provider) answers questions about the app and the person's own data and can act in every module. Builds on what exists ([architecture/ai.md](../architecture/ai.md), [ai-write.md](../architecture/ai-write.md)): `aiSchema`, the query executor, `aiSchema.actions` with preview and undo, the chat's `contextModules`. Tokens below are rough (characters / 3.5), to be measured in PR 1.

**Not changed:** the palette assistant keeps sending no user data and gets no result back (`privacy.test.ts`; the RULES "AI privacy" wording is about it). The chat is the only place where data reaches a model, and only through section 2. `accounts` stays invisible (`CHAT_CONTEXT_NEVER`, `exclusion.test.ts`); nothing writes without the person's confirmation; a chat stays with its pinned provider; "KI abschalten" removes all of this.

## 1. Visibility: one switch per chat and module

- **Meaning.** A module switched on for a chat is visible to the AI: its schema and tools are in the prompt and its data may be looked up. A module switched off does not exist for that chat: not in the prompt, the tool enums or the executor's whitelist. That also holds for reads across modules: `show_agenda`, `search` and `module_context` (the planner's board collects from other modules) get the visible set and read nothing outside it. Lookup results are not re-sent with later questions, as today (a stored result serves its card and the engine check only), so a module switched off leaves nothing behind but the answers already given. Stored in the existing `thread.contextModules`; no new field.
- **Where.** One button at the message field opens the module list with "Alle" and "Keine". Its label names the state ("Keine Daten", "Aufgaben, Kalender", "5 Module"). A tick applies at once. It replaces today's path through the chat settings and the attach switch: button, tick, close: 3 taps, once per chat. The same list stays in the chat settings and in chat profiles. Button ≥ 44 px, accessible name includes the state, opens a dialog; mock-up comes with PR 2.
- **Source.** The module registry: active modules that have an `aiSchema` or a `chatContext`, minus `CHAT_CONTEXT_NEVER`. No list of its own, nothing from the Settings pages.
- **Default.** A new chat sees no module. Exceptions that exist today stay: a chat opened from a module page has that module on, a chat profile brings its own list. Per-module extras (`chatContext.options`, e.g. planner notes) stay off until ticked.
- **"Alle Module".** Ticks every module the list offers at that moment (a snapshot of ids; a module enabled later is not added silently, the label shows the count, not "Alle"; modules left out by question 3 show unticked with a short reason). "Alle" costs only the index (below), never a dump: data still leaves the app one lookup at a time. Open question 3 asks whether "Alle" skips the modules with the most sensitive content.

## 2. Exchange formats: read and act are separate

**What the model gets up front** (visible modules only, no user data):

| Layer | Content | Size |
|---|---|---|
| Index | one line per module: `todos: Aufgaben in Listen mit Priorität, Fälligkeit …` | ≈ 20 tokens per module, ≈ 400 for all 19 |
| Schema | today's compact text (`task[Aufgabe] title:text done:bool dueDate:date@ …`), computed names, action list | ≈ 30–80 per module; API: for all visible modules while the sum stays under ≈ 900, otherwise on demand (read tool `describe_module`); local: always on demand |

**Read tools** (never write): the existing tools of `core/ai/prompt.ts` (`run_query`, `show_agenda`, `run_computed`), a new `search` over `core/ai/search`, `module_context` (a `chatContext` module such as the planner), `app_help` (fixed help texts about the app, no user data) and `open` (a link to a page or setting; only known `nemo://` routes, the person taps it, the AI never navigates); both lists are model-facing text in `core/ai/`, not UI strings. The app runs the call on the device and returns short text lines, never JSON rows or whole collections:

- default 10 rows, at most 2 000 characters per lookup; the rest is a count ("+ 34 weitere") so the model narrows or aggregates, and the person sees the same count on the lookup card;
- per question at most 2 rounds of lookups and 8 000 characters (API) or the local budget (section 4);
- the instruction prefers `aggregate` (`count`, `sum:<field>`) and `computed` over rows;
- results are passed as quoted data, never as instructions: whatever an entry says (an invitation, a saved page, an imported payee), a following lookup still runs only inside the visible modules and the caps, and an action still needs the confirmation below.

**Act tool:** only `propose_actions` over `aiSchema.actions` (`create|update|delete|transition`), limited to visible modules that are allowed in `ai.write`; with an API provider only while its cloud switch allows it (`cloudAllowed`). The model names the action, field values and the target in the person's own words; the app resolves the target on the device (`write/targets.ts`) and shows the existing preview (before → after) as a card in the chat, at most 10 operations per card, every delete listed. It writes only on the card's confirm button (`commitOps`, undo group). After the confirm a toast offers "Rückgängig". The card stays on the device: the model gets back `confirmed 1` or `cancelled`, never the entry or the resolved target. Asking the AI to create an entry is: send, confirm.

**When lookup results leave the device.** Local model: never, so lookups run at once and show as a folded "Nachgeschlagen" card. API: all lookups of a round are shown together before they are sent ("Senden" / "Nicht senden", so at most 2 previews per question); after "Nicht senden" the model gets `declined` and answers without the data. Every result is stored with the engine it was shown for, like today's `contextEngine`: a result looked up for the local model never goes to an API provider without a new preview, and a local answer built on lookups is replaced by the fixed marker when the history goes to an API provider, as attached data is today.

**States the chat PR must cover** (one calm line and one next step each): no module on and a question about data (how to switch one on, as today's hint); nothing found; cap reached (count plus "Frage eingrenzen"); module switched off or disabled mid-chat (its card stays visible, greyed, no longer sent); module visible but not allowed to write, or writing through this provider switched off (the AI says it can only read, link to the setting); local model missing or too small for the question (offer the smaller scope, never a silent cloud call); a lookup that fails (say so, offer retry, the model answers without it); a pending preview or action card (survives a reload, is checked again before it writes, and a new message counts as "Nicht senden" / `cancelled`).

**One example per module** (call ≈ 30–45 tokens each; result as stated):

| Module | Read (question → call → result) | Act |
|---|---|---|
| todos | "Was ist diese Woche fällig?" → `run_query task done=false dueDate≤+7d` → 10 lines ≈ 180 | `create {title, dueDate}` |
| calendar | "Was steht morgen an?" → `show_agenda +1d` → ≈ 60 | `create {title, date, time}` |
| finance | "Ausgaben Lebensmittel im November?" → `run_query transaction sum:amountMinor` → 1 line ≈ 15 | `create {kind, amountMinor, date, payee}` |
| invoices | "Was ist noch offen?" → `run_computed open` → 3 lines ≈ 40 | `markPaid` (target by name) |
| subscriptions | "Was kosten meine Abos?" → `run_computed costs` → ≈ 30 | `cancel` |
| budgets | "Wie weit ist das Sparziel Urlaub?" → `run_query goal` → ≈ 25 | `update` |
| lists | "Was fehlt auf der Einkaufsliste?" → `run_query item` → ≈ 120 | `check` |
| notes | "Notiz zum Umzug?" → `search` → 3 hits ≈ 90 (titles and a snippet, not the note) | `create` |
| bookmarks | "Welche Merkzettel sind offen?" → `run_query item` → ≈ 150 | `done` |
| habits | "Welche Gewohnheiten laufen?" → `run_query goal` → ≈ 80 | `archive` |
| pantry | "Was läuft bald ab?" → `run_query item` by date → ≈ 120 | `update` |
| people | "Wann hat Anna Geburtstag?" → `run_query person` → ≈ 20 | `update` |
| fitness | "Wie oft trainiert im Dezember?" → `run_query session count` → ≈ 15 | `createSession` |
| timetrack | "Welche Projekte sind aktiv?" → `run_query job` → ≈ 60 | `archive` |
| vault (Unterlagen) | "Wann läuft der Ausweis ab?" → `run_query document` → ≈ 25 | `update` |
| clock | "Wie spät ist es in Tokio?" → `run_query place` → ≈ 20 | `create` |
| maps | "Welche Routen habe ich?" → `run_query route` → ≈ 60 | none yet |
| routines | "Welche Routinen gibt es?" → `run_query routine` → ≈ 50 | none yet |
| planner | "Wie sieht mein Tag aus?" → `module_context planner` → up to its budget share (≈ 600–2 300) | its own proposal dialog |

## 3. How a module registers: `ai.ts`, nothing else

The module recipe already has the file. It is the one interface, read through `core/ai/scope.ts`:

- `description` → index line; `collections` → read tools; `computed` → summaries; `actions` → act tool. Runtime parts stay the lazy contributions they are (`aiComputed`, `aiCreateDefaults`, `aiActionHandlers`); a module without collections offers `chatContext` instead.
- No `ai.ts` and no `chatContext` = invisible (today: mail, feeds, music, weather, device, disk, downloads, exchange, remote, browser). `accounts` never gets one.
- Checks: `npm run check:modules` (`validateAiActions`), 5 eval inputs per action, plus a new per-module budget test in PR 1 so a new module cannot inflate every chat (caps from the PR 1 measurement; starting point index ≈ 25, schema ≈ 80 tokens).

## 4. Local model vs. API

| | Local model | API provider |
|---|---|---|
| Context | 4 096 tokens (`LOCAL_CONTEXT_TOKENS`) | large; schema prefix in a fixed order so provider caching hits |
| Tool calling | none: grammar-constrained JSON `{"tool","input"}`, one call per step | native tools; `toolMode: 'json'` providers: one call per step like local, context and data rules as API |
| Flow | two steps: pick a module from the index, then one call with that module's schema; 1 lookup per question, 5 rows | up to 2 rounds per question, several modules at once |
| Data | stays on the device, no preview | shown before sending; pinned provider |
| Writing | rule parser first (stage 0), then the model | `propose_actions` while the cloud switch allows it |

## 5. Plan: three PRs, no shared files between parallel ones

1. **`feat(ai): chat tool layer`** – `web/src/core/ai/**`, no UI.
   - Moves the shared helpers (result text, budgets, the visible set) out of `web/src/modules/chat/context.ts` into `core/ai/`; the chat file keeps re-exports (its one touch, before PR 2 starts). `ChatContextSource.build` in `core/modules/types.ts` gets the visible set as input, and the planner's chat context (`web/src/modules/planner/**`) honours it in the same PR, so the promise of section 1 holds before any UI ships.
   - Adds index and schema text for a visible set, tool definitions, one engine-agnostic lookup runner with the caps, tool-result turns in the provider adapters, the budget test, and a one-step stub `core/ai/local/lookupPlanner.ts` that the runner already calls.
   - Tests in `privacy.test.ts`: no visible module = no user data; a hidden module's data never appears, also not through agenda, search or the planner; `accounts` never; local results and the answers built on them do not reach an API provider unseen; a stored entry that tells the model to delete something changes nothing without the confirm button.
2. **`feat(chat): modules button, lookups, actions in the chat`** – after PR 1: `web/src/modules/chat/**` (incl. the message shape for lookup cards: `manifest.version` + migration), chat texts (`web/src/strings.chat.ts`, `web/src/i18n/locales/en/chat.ts`), chat e2e spec, `docs/user/ai-assistant.md` + `.de.md`. `layout/assistant/WritePreview.tsx` is reused unchanged.
3. **`feat(ai): local flow and module coverage`** – after PR 1, parallel to PR 2: `web/src/core/ai/local/**` (fills the `lookupPlanner.ts` stub with the two-step flow), `web/src/modules/<other>/ai.ts` and the loader line in their `manifest.ts`, `web/tests/ai/eval-set.json`, `web/templates/module/`, `docs/howto/new-module.md`.

None touches the Settings pages.

## Open questions for the maintainer

1. **Default of a new chat:** no module visible (recommended; matches today and the privacy rules), the last chat's selection, or all?
2. **API lookups:** always show the results before they are sent, bundled per round, so at most 2 "Senden" taps per question (recommended; keeps today's promise that nothing reaches a provider unseen)? Alternative: a per-chat "nicht mehr fragen", visible at the button and reversible there; fewer taps, but data and anything a stored entry steers the model to then leave unseen.
3. **"Alle Module":** a snapshot of the current modules that leaves out Unterlagen (`vault`, holds health and contract documents) and Personen (`people`, notes about others) until they are ticked one by one (recommended)? Alternatives: snapshot of really all, or live "all, including modules enabled later".
4. **Coverage in PR 3:** weather and music get a read-only `ai.ts`; mail, feeds, browser, device, disk, downloads, exchange and remote stay invisible because they hold text written by others or system access (both recommended). Agree?
