# AI access to the whole app (concept, not built)

Goal: in a chat, the AI (local model or API provider) answers questions about the app and the person's own data and can act in every module. Builds on what exists ([architecture/ai.md](../architecture/ai.md), [ai-write.md](../architecture/ai-write.md)): `aiSchema`, the query executor, `aiSchema.actions` with preview and undo, the chat's `contextModules`. Tokens below are rough (characters / 3.5), to be measured in PR 1.

**Not changed:** the palette assistant keeps sending no user data (`privacy.test.ts`); `accounts` stays invisible (`CHAT_CONTEXT_NEVER`, `exclusion.test.ts`); nothing writes without the person's confirmation; the provider pin of a chat; "KI abschalten".

## 1. Visibility: one switch per chat and module

- **Meaning.** A module switched on for a chat is visible to the AI: its schema and tools are in the prompt and its data may be looked up. A module switched off does not exist for that chat (not in the prompt, the tool enums or the executor's whitelist). Stored in the existing `thread.contextModules`; no new field.
- **Where.** One button at the message field ("Daten: 3 Module") opens the module list with "Alle" and "Keine". It replaces today's two steps (tick in the chat settings, then the "attach" switch); "Keine" is the old switch off. The same list stays in the chat settings and in chat profiles.
- **Source.** The module registry: active modules that have an `aiSchema` or a `chatContext`, minus `CHAT_CONTEXT_NEVER`. No list of its own, nothing from the Settings pages.
- **Default.** A new chat sees no module. Exceptions that exist today stay: a chat opened from a module page has that module on, a chat profile brings its own list. Per-module extras (`chatContext.options`, e.g. planner notes) stay off until ticked.
- **"Alle Module".** Ticks every module the list offers at that moment (a snapshot of ids; a module enabled later is not added silently). "Alle" costs only the index (below), never a dump: data still leaves the app one lookup at a time.

## 2. Exchange formats: read and act are separate

**What the model gets up front** (visible modules only, no user data):

| Layer | Content | Size |
|---|---|---|
| Index | one line per module: `todos: Aufgaben in Listen mit Priorität, Fälligkeit …` | ≈ 20 tokens per module, ≈ 400 for all 19 |
| Schema | today's compact text (`task[Aufgabe] title:text done:bool dueDate:date@ …`), computed names, action list | ≈ 30–80 per module; API: sent for all visible modules while the sum stays under ≈ 900, otherwise on demand through `describe_module`; local: always on demand |

**Read tools** (no confirmation, never write): `run_query`, `show_agenda`, `run_computed`, `search` (the existing intents of `core/ai/query/schema.ts`), `module_context` (a `chatContext` module such as the planner), `app_help` (answers from `docs/user/`, no user data) and `open` (returns a link to a page or setting, `nemo://…`; the person taps it, the AI never navigates by itself). The app runs the call locally and returns short text lines (`resultToText`), never JSON rows or whole collections:

- default 10 rows, at most 2 000 characters per lookup; the rest is a count ("+ 34 weitere") so the model narrows or aggregates;
- per question at most 3 lookups and 8 000 characters (API) or `LOCAL_CONTEXT_CHARS` (local);
- the instruction prefers `aggregate` (`count`, `sum:<field>`) and `computed` over rows.

**Act tool:** only `propose_actions` over `aiSchema.actions` (`create|update|delete|transition`), limited to visible modules that are also allowed in `ai.write`. The model names the action, field values and the target in the person's own words; the app resolves the target on the device (`write/targets.ts`), shows the existing preview (before → after) as a card in the chat and writes only on "Anlegen/Ändern/Löschen" (`commitOps`, undo group). The model gets back `confirmed 1` or `cancelled`, never the entry.

**When lookup results leave the device.** Local model: never, so lookups run at once and show as a folded "Nachgeschlagen" card. API: the result text is shown before it is sent, as today ("Senden" / "Nicht senden"); open question 2 asks whether a chat may switch that off.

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
| maps, routines | "Welche Routen habe ich?" → `run_query route` → ≈ 60 | none yet (read-only) |
| planner | "Wie sieht mein Tag aus?" → `module_context planner` → up to its budget share (≈ 600–2 300) | its own proposal dialog |

## 3. How a module registers: `ai.ts`, nothing else

The module recipe already has the file. It is the one interface, read through `core/ai/scope.ts`:

- `description` → index line; `collections` → read tools; `computed` → summaries; `actions` → act tool. Runtime parts stay the lazy contributions they are (`aiComputed`, `aiCreateDefaults`, `aiActionHandlers`); a module without collections offers `chatContext` instead.
- No `ai.ts` = invisible (today: mail, feeds, music, weather, device, disk, downloads, exchange, remote, browser). `accounts` never gets one.
- Checks: `npm run check:modules` (`validateAiActions`), 5 eval inputs per action, plus a new per-module budget test (index line ≤ 25, schema ≤ 80 tokens) so a new module cannot inflate every chat.

## 4. Local model vs. API

| | Local model | API provider |
|---|---|---|
| Context | 4 096 tokens (`LOCAL_CONTEXT_TOKENS`) | large; schema prefix in a fixed order so provider caching hits |
| Tool calling | none: grammar-constrained JSON `{"tool","input"}`, one call per step | native tools; `toolMode: 'json'` providers behave like local |
| Flow | two steps: pick a module from the index, then one call with that module's schema; 1 lookup per question, 5 rows | up to 3 lookups per question, several modules at once |
| Data | stays on the device, no preview needed | shown before sending; pinned provider |
| Writing | rule parser first (stage 0), then the model | `propose_actions` |

## 5. Plan: three PRs without shared files

1. **`feat(ai): chat tool layer`** – `web/src/core/ai/**` except `core/ai/local/**`: index and schema text for a visible set, tool definitions, lookup runner with the caps, tool-result turns in the provider adapters, `privacy.test.ts` cases (no visible module = no user data; a hidden module's data never appears; `accounts` never). No UI.
2. **`feat(chat): modules button, lookups, actions in the chat`** – `web/src/modules/chat/**`, UI texts (`web/src/strings.ts`, `web/src/i18n/locales/en/`), chat e2e spec, `docs/user/ai-assistant.md` + `.de.md`.
3. **`feat(ai): local flow and module coverage`** – `web/src/core/ai/local/**`, `web/src/modules/<other>/ai.ts`, `web/tests/ai/eval-set.json`, `web/templates/module/`, `docs/howto/new-module.md`.

Order: 1 first; 2 and 3 in parallel afterwards. None touches the Settings pages.

## Open questions for the maintainer

1. **Default of a new chat:** no module visible (recommended; matches today and the privacy rules), the last chat's selection, or all?
2. **API lookups:** show every result before it is sent (recommended, with a per-chat "in diesem Chat nicht mehr fragen"), or always automatic once a module is on?
3. **"Alle Module":** a snapshot of the current modules (recommended) or a live "all, including modules enabled later"?
4. **Coverage in PR 3:** give weather, feeds and music a read-only `ai.ts` (recommended); keep mail, browser, device, disk, downloads, exchange and remote invisible because they hold third-party content or system access (recommended)?
