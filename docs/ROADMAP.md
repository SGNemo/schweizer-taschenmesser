# Roadmap – ideas, not commitments (2026-09-30)

Collected in the review round ([`archive/2026-10/REVIEW-2026-09-30.md`](archive/2026-10/REVIEW-2026-09-30.md)): what comparable everyday apps offer, what users ask for, and what the code already prepares. Items marked **built** were verified against the code on 2026-11-07; the rest is not implemented; each idea lists benefit, effort (S = hours, M = days, L = a week or more), risk, dependencies and where it could collide with areas other sessions are working on.

**Merged while this roadmap was written (do not duplicate):** PR #8 (`feat/disk-cleaner-and-modules`, now on `develop`) added the modules *Datenträger* (desktop disk cleaner), *Zeiterfassung* (timetrack), *Vorräte* (pantry), *Geschenke* (gifts), *System* (desktop), the tools *text*, *timezones*, *image*, *pdf*, a `manifest.platforms` filter and `PlatformService.disk/system`. Its own idea list (vehicle log, colour and contrast, checksum and text diff, journal, warranty and receipts, clipboard history, snippets, autostart overview, WLAN QR, regex tester, grade and BMI calculators, bulk rename, medication and water, watchlist, cleaning plan, savings goals, travel, Android storage overview, sunburst view, scan cache, MFT quick scan) lives in `docs/STATUS.md`; it is referenced below, not repeated. The backup/sync hardening (PR #7) and quick capture (PR #6) are merged as well. Other sessions may still be working on follow-ups of these areas.

Sources: [to-do app comparisons 2026](https://blog.toodledo.com/toodledo-vs-things3), [top to-do apps](https://www.jotform.com/blog/apps-for-to-do-list/), [Actual Budget](https://selfhostyourself.com/services/actual-budget), [Firefly III vs Actual](https://beancount.io/blog/2026/07/26/firefly-iii-vs-actual-budget-self-hosted-open-source-budgeting-guide), [self-hosted Notion alternatives](https://thefrontkit.com/blogs/notion-alternatives-2026), [habit tracker features](https://affine.pro/blog/best-habit-tracker-apps), [password managers 2026](https://toolradar.com/guides/password-managers), [subscription trackers](https://www.getapp.com/all-software/a/trackmysubs/).

## Top 10 (priority order)
| # | Idea | Why first |
|---|---|---|
| 1 | **Widget-level "add" and inline edit on the dashboard** (K1) | The dashboard is the start page; today every action leaves it. Cheapest big win for daily use. |
| 2 | **Recurring tasks and "someday" list in ToDos** (M1) | The most requested to-do features in every comparison; the recurrence engine already exists (`core/recurrence`). |
| 3 | **Budget carry-over and category rules** (M3, partly built: see M3) | Envelope budgeting (Actual/YNAB) is the reference; finance + budgets already have the data. |
| 4 | **Calendar: drag to move, duration handles, ICS export** (M2, drag/handles built, ICS export open) | Closes the gap to Google/Apple Calendar for the core module; export gives users a way out (local-first promise). |
| 5 | **Habit statistics: completion grid, best streak, per-weekday view** (M4) | Standard in every habit app; data is there, only views are missing. |
| 6 | **Vault: password health and breach check (k-anonymity)** (S1, health built, breach check open) | Baseline expectation for a password manager; zxcvbn is already bundled, HIBP range API keeps the hash local. |
| 7 | **Attachments in sync and backup** (K3) | Vault files and receipts are local-only today; users lose them on a second device. Large, but unblocks several modules. |
| 8 | **Home-screen widgets (Android) and tray quick actions (Windows)** (P1) | Turns Nemo from an app you open into one that is present; quick capture already has the hotkey and tray. |
| 9 | **Import from Google Tasks / Todoist / Bitwarden** (I2) | Switching cost is the main barrier to adoption; the importer framework and preview exist. |
| 10 | **Keyboard-first: global shortcuts sheet, `?` help, vim-like list navigation** (D1) | Frequent power-user request; the command palette already covers most actions. |

## Core (K)
| Id | Idea | Benefit | Effort | Risk | Depends on | Conflicts |
|---|---|---|---|---|---|---|
| K1 | Dashboard: add/complete/tick directly in widgets, per-widget size choice | Fewer navigations | M | low | `WidgetList` (done in this PR) | dashboard layout store |
| K2 | Global undo (toast "Rückgängig" for every delete/edit, 10 s) | Trust | M | medium (repo layer) | `createRepo` tombstones | sync ops (read-only for other sessions) |
| K3 | Attachments (`_blobs`) in sync and backup, size limits, dedupe by hash | Multi-device vault files, receipts | L | high (formats, encryption) | sync protocol version, server storage | **sync/backup owned by the dev chat – coordinate first** |
| K4 | Trash / restore for deleted records (tombstone browser) – **built:** `web/src/core/db/trash.ts`, `core/trash/trash.ts`, `pages/settings/RecentlyDeletedSection.tsx` | Recover mistakes | M | low | tombstones exist | tombstone GC (not built) |
| K5 | Search filters (`typ:rechnung fällig:<7d`) and saved searches – **partly built:** natural-language filters in `web/src/core/ai/intent/parser.ts`, `core/ai/search/fulltext.ts`; the `typ:` syntax and saved searches not found | Power users | M | low | `search/fulltext` | palette parser |
| K6 | Themes: high-contrast variant, font size setting, compact density | Accessibility | S–M | low | tokens (done) | none |
| K7 | Offline indicator and conflict list surfaced in the shell – **conflict log + UI built:** `web/src/core/sync/conflicts.ts`, `pages/settings/SyncConflicts.tsx` (offline indicator not checked) | Clarity during sync | S | low | `core/sync/conflicts` | sync UI |

## Modules (M)
| Id | Idea | Benefit | Effort | Risk | Depends on | Conflicts |
|---|---|---|---|---|---|---|
| M1 | ToDos: recurring tasks, someday/waiting lists, board view (columns = lists), task templates | Most requested | M | low | `core/recurrence` | PR #3 idea "board" (open) |
| M2 | Calendar: drag/resize in week/day, multi-day events, ICS export, week numbers, working-hours shading – **built:** drag/resize `web/src/modules/calendar/dragMath.ts`, multi-day `endDate` in `calendar/schema.ts`; ICS export, working-hours shading not found (ICS import only: `core/io/ics.ts`) | Parity with calendar apps | M–L | medium (touch DnD) | dnd-kit present | external calendar sinks |
| M3 | Budgets: month carry-over, category auto-rules for imports, goal contributions from transactions – **partly built:** carry-over `web/src/modules/budgets/{schema,data}.ts` (`carryOver`), import rules `modules/finance/rules.ts`, `components/RuleSuggestions.tsx`; goal contributions from transactions not found (`monthlyRateMinor` is a manual rate) | Envelope budgeting | M | low | finance public API | finance |
| M4 | Habits: year grid, per-weekday stats, best streak, skip-with-reason, quantity habits (glasses of water) – **mostly built:** year grid `web/src/modules/habits/components/History.tsx` (`heatmap`), `perWeekday`, `longestRun`, quantity via `target` (`habits/logic.ts`, `schema.ts`); rest day `skipped` exists, a reason field not found | Motivation | M | low | – | PR #8 idea "medication and water" |
| M5 | Finance: split transactions, transfers between accounts, CSV/CAMT import mapping presets, net-worth chart – **partly built:** split `web/src/modules/finance/components/SplitEditor.tsx`, transfers `components/TransferEditor.tsx`; net-worth chart not found (only the month curve `balanceSeries.ts`), presets not checked | Bank-statement workflow | M–L | medium | `core/io` parsers | budgets |
| M6 | Invoices/Subscriptions: price-change history, "cancel by" reminder from notice period, yearly total – **built (subscriptions):** `web/src/modules/subscriptions/schema.ts` (`priceHistory`, `cancelNoticeDays`), `logic.ts` (`annualCost`, `totals`) | Unused-subscription insight | S–M | low | notifications | contracts |
| M7 | Notes: Markdown preview, checklists, backlinks, pin to dashboard | Notion/Obsidian basics | M | low | – | none |
| M8 | Contracts: document attachment, reminder before notice deadline | Completes the module | S (+K3 for files) | low | K3 | PR #8 "warranty and receipts" |
| M9 | Shopping: recipe → list, price memory, store sections | Daily use | M | low | pantry hand-over (PR #8) | **PR #8 pantry** |
| M10 | Journal / daily log with mood, prompts, month view | Popular companion to habits | M | low | – | PR #8 idea "journal" |
| M11 | ~~Finance balance widget: change since the end of last month, from QA round 7 G8 ([FINDINGS](qa/round-7/FINDINGS.md))~~ – done ([#1328](https://github.com/SGNemo/schweizer-taschenmesser/pull/1328)): the balance widget chip names its reference ("seit Ende <Monat>") and shows `balances(today) − balances(end of last month)` | See at a glance whether money grew | S | low | `finance/logic` (`balances`) | home overview tile (D2 design) |

## Tools (T)
| Id | Idea | Benefit | Effort | Risk | Conflicts |
|---|---|---|---|---|---|
| T1 | Countdown to dates, world clock done (PR #8 timezones) → pick only: **regex tester, colour picker/contrast, checksum diff, text diff** | Already on the PR #8 idea list (`docs/STATUS.md`) – coordinate before starting | – | – | **PR #8** |
| T2 | Unit converter: currencies with offline cache date shown, cooking units | Small gap | S | low | currency tool |
| T3 | Stopwatch/Pomodoro linked to timetrack entries | Ties tools to a module | S | low | **PR #8 timetrack** |

## Integrations (I)
| Id | Idea | Benefit | Effort | Risk | Depends on | Conflicts |
|---|---|---|---|---|---|---|
| I1 | CalDAV/CardDAV read (Nextcloud, iCloud) | Common self-hosted stack | L | medium (auth, recurrence edge cases) | connector framework | ICS connector |
| I2 | Importers: Google Tasks, Todoist CSV, Bitwarden/1Password CSV (vault already has Bitwarden), Apple Reminders export | Switching cost | M | low | importer framework | – |
| I3 | Google Drive sync adapter (stub exists) | Sync without own server | L | high (OAuth on Android, quota) | `googleDrive.stub.ts` | **sync – coordinate** |
| I4 | Webhooks / Home Assistant: expose today's agenda and due items as read-only JSON over the local API | Smart-home dashboards | S–M | medium (scope of the local API) | local API tokens | local API security rules |
| I5 | Share-target on Android for files (PDF receipts) | Capture from other apps | M | medium | share-intent plugin | PR #8 pdf tool |

## Design / UX (D)
| Id | Idea | Benefit | Effort | Risk | Conflicts |
|---|---|---|---|---|---|
| D1 | Keyboard shortcuts sheet (`?`), `j/k` list navigation, `n` new | Power users | S–M | low | palette |
| D2 | Onboarding "first minute": sample data toggle with one-click removal | Empty app feels alive | S | low | setup assistant |
| D3 | Widget skeletons everywhere, optimistic UI for toggles | Perceived speed | S | low | done partly (WidgetList) |
| D4 | Per-module accent (subtle, from a fixed set) | Orientation | S | low: contrast test extension | tokens |
| D5 | Print styles (shopping list, packing list, month calendar) | Paper still exists | S | low | none |
| D6 | Reduced-data mode: hide amounts on the dashboard until tapped ("privacy blur") | Shoulder surfing | S | low | none |
| D7 | Visual audit #17: check on a phone (820/412 px) that the bottom bar never covers the last list row (e.g. calendar month); the FAB goes with UI audit 4.0 package 0b-2 (rule 4), check it until then | Phone | S | low | UI audit 4.0 packages |
| D8 | Visual audit #18: settings category list at 412 px – right-aligned status ("Aus", "Nicht eingerichtet") collides with the chevron, descriptions wrap unevenly; re-check after settings v3.1 | Phone polish | S | low | settings |
| D9 | Readability Q16: performance spot check with seed `large` and the reading aid at 100 % (jsdom: 2 000 rows ≈ 7× render time) | Long lists | S | low | `core/text` |
| D10 | Gerätestatus on the phone: fold whole groups whose lines are all fine or plain facts into one row ("Netzwerk · alles gut", tap to open); groups with a line that needs a look or is missing stay open. After #1351 and #1359 `p412--device` reads 1252 px, the old 915 px budget needs this (rows are already at the 44 px floor). Needs new DE + EN strings, a test for both states, a FOCUS-GUIDELINES check, then a lower budget from a CI run | Phone: fewer rows to read when all is well | S–M | low | `device` module, stimulus budget |

## Security (S)
| Id | Idea | Benefit | Effort | Risk | Conflicts |
|---|---|---|---|---|---|
| S1 | Vault: password health (reused/weak via zxcvbn, already bundled), HIBP range check (k-anonymity, opt-in, via platform fetch), age – **health built:** `web/src/modules/accounts/{strength.ts,audit.ts}`, `components/AuditDialog.tsx` (reuse, age after `OLD_AFTER_DAYS`); HIBP check not found in the repo | Baseline in 2026 | M | low | **crypto/vault – read-only for other sessions; UI only** |
| S2 | Passkeys storage (WebAuthn credential export/import format when browsers ship it) | Future-proof | L | high (spec in flux) | vault format |
| S3 | App lock (PIN/biometric) for the whole app, not only the vault | Often asked | M | medium (Android back-stack) | secure-store plugin |
| S4 | Emergency access / vault sharing via encrypted export with a second passphrase | Family use | M | medium | vault backup format (unchanged) |
| S5 | Signed release provenance (SLSA attestation, `gh attestation verify`) | Trust in downloads | S | low | release workflow (do not weaken) |
| S6 | Authenticode certificate or Azure Trusted Signing for the exe | SmartScreen | S (money) | low | Sven |

## Platform (P)
| Id | Idea | Benefit | Effort | Risk | Conflicts |
|---|---|---|---|---|---|
| P1 | Android home-screen widget (agenda, quick add), Windows tray quick actions | Presence | L | medium (Kotlin widget provider) | quick-capture tray |
| P2 | Linux/macOS builds of the shell (Tauri already cross-platform) | Reach | M | low | release workflow matrix |
| P3 | Android: share target for text already exists → add `nemo://` deep links (decide the scheme, see `docs/features/quick-capture.md`) | Automation | S | low | identifiers policy |
| P4 | PWA: periodic background sync, badging API for due counts | Web parity | S | low | service worker |
| P5 | ~~Point `latest.json` at `Nemo-Portable.exe`, drop legacy asset copies~~ – done (next release after v0.3.1); optional: drop the legacy names from `PORTABLE_ASSETS` / `APK_ASSET_PAIRS` | Cleanup | S | low | updater |
| P6 | `windows` crate 0.61 → 0.62 (removes a duplicate crate family), Tauri plugin bumps in step | Build size/time | S | medium (Windows API changes) | verify in CI only |

## Module review 2026-10-01 (decided, see `docs/product/`)
Target picture B and packages 1–7 are in [`product/MODULE-PLAN.md`](product/MODULE-PLAN.md); prompts (archived) in [`archive/2026-10/MODULE-IMPLEMENTATION-PROMPT.md`](archive/2026-10/MODULE-IMPLEMENTATION-PROMPT.md). Consequences for this list:
- **Scheduled as packages (no longer open ideas):** K1 (package 2), M1 recurring tasks + someday (5), M7 notes checklists + pinned scratch note (1), D1 tool routes/palette/shortcuts (1), S1 password health (7), T1/T3 settled (tools 18 → 12, timer stays separate).
- **Retired modules (data kept until package 6):** news, ~~habits, timetrack~~ (both returned as new modules, reversal of the retirement: [decisions/ui-shell.md](decisions/ui-shell.md) (2026-11-03); `web/src/modules/habits`, `modules/timetrack`); replaced by merges: reminders → calendar, shopping + packing → lists, launcher → bookmarks favourites, birthdays + gifts → people, contracts → vault ("Unterlagen"), system → disk ("Dieser PC").
- **Stay ideas without date:** K3 attachments in sync/backup (receipts, photos – wanted, but after Unterlagen), M2 calendar drag/resize, M3 budget carry-over, M4 habit statistics (module is back, see M4), M9 recipes → list, M10 journal, news as an optional extension, Timer ↔ timetrack (module retired), vehicle log, medication/water, cleaning plan.

## Cleanup proposals 2026-10-03 (not built)
From the repo cleanup (report and improvements file removed 2026-11-10, git history). Effort S < 1 day, M 1–3 days. **P** = protected area (sync, vault, crypto, localapi): maintainer and a CHATS heads-up first. Copies of helpers: [howto/known-duplicates.md](howto/known-duplicates.md). PR order: 7, 8, 10 → 1, 2 → 3 → 5, 6, 4 → 9 → test tooling.
1. Typed row helpers in `core/db/repo.ts` / `tx.ts` instead of the `as unknown as` casts (8 + 1 today). M.
2. `logError(tag, e)` instead of the silent `.catch(() => undefined)`; done for resume/open-param/tray (#417), still open for disk, `core/sync/service.ts` chain, localapi, vault bridge (P). M.
3. `EditorActions` in `@/ui` for the Save/Cancel/Delete footer copied in ~9 module editors. M.
4. Split `server/src/app.ts` `buildApp` into route plugins (auth, ops, push, proxy); `store.ts` untouched. M.
5. Split `modules/disk/components/ScanView.tsx` (747 lines) into hooks and sub-views; delete path byte-identical. M.
6. Split `core/importer/OnboardingWizard.tsx` (755 lines) into step components + reducer. M.
7. ESLint `complexity` and `max-lines-per-function` as warnings. S.
8. Selectors instead of whole-store subscriptions (disk scan re-renders on every progress tick). S.
9. Shared `toHex` / base64 helpers in `core` (P for the sync, vault and backup copies). S–M.
10. `MS_PER_DAY` and one push-window constant in `core/time` (`push.ts` and `nativeSchedule.ts` define the 14-day window twice). S.
- Hooks out of `LocalApiSection`, `AiSection`/`ProviderCard`, `CommandPalette`, `BackupSection`, `FocusPage`, `SetupWizard` (local API behaviour byte-identical). M.
- `core/ai/testing.ts` imports modules from `core`: move to a fixtures folder, exempt it in the isolation lint. S.
- `core/platform/fakeDisk.ts`: confirm it stays out of the production bundle. S.
- Central `Window` augmentation instead of repeated `window as unknown as {…}`; one `getAudioContextCtor()` for `core/focus/announce.ts` and `tools/timer/engine.ts`. S.
- `Date.now()` in `core/ai/providers/claude.ts`, `platform/fakeLocalApi.ts`, `core/backup/verify.ts` → `now()`. S.
- `NotificationsStep.tsx` branches on `platform.kind === 'android'`: a capability flag instead. S, optional.
- Rust files over 600 lines (`disk.rs`, `tree.rs`, `drives.rs`): split `cfg(windows)`/`cfg(unix)`; `guard.rs` stays. M, leave for now.
- Find why `TIME_RE` in `modules/calendar/settings.ts` breaks the pantry e2e in CI only (load order; `madge --circular`). S–M.
- E2E flakes under load: `reminders.spec.ts`, `newmodules.spec.ts` (fixed timeouts?). S–M.
- Tests: shared `resetDb` helper; Vitest `isolate: false` for pure-logic folders (≈ 150 of 237 s is per-file setup); merge read-only `it`s in heavy jsdom files; logic-only e2e specs on `desktop-chrome` only (maintainer decision); outcome asserts instead of call counts in `services.test.ts`, `update/controller.test.ts`. M.
- P, report only: real 1.8 s sleep in `sync/startSync.test.ts`, KDF in vault tests, 70 000-iteration loop in `crypto.test.ts`.
- Hygiene: root `package.json`/lockfile (delete or workspaces) and the `@nemo/vault-core` alias in 5 configs; Inter font via package import in `ui/global.css`; `playwright*.config.ts` into `e2e/`; `.dockerignore` (docs, `src-tauri`, `extension`, `target`); user agent `Taschenmesser-Proxy/1` in `server/src/proxy.ts`; `core/net`/`core/text` single-file folders; `googleDrive.stub.ts` keep or delete; typed lookup for dynamic string keys (`backup.*Hint`, `disk.del.errors.*`, `disk.filter.*`); no coverage tool in the repo; docs name commands, not test counts. S each.
- Checked, unclear: `disk.del.errors.already-running`, `disk.filter.none_found`, `PageContainer .full`, ~20 classes in `ui/Patterns.module.css`, `FRONT_WIDGETS`, `LEGACY_HASHES`, `DEFAULT_FOCUS`, `SETUP_STATUSES`.

## Explicitly not planned
- Cloud accounts, telemetry, ads. Nemo stays local-first with an optional self-hosted server.
- AI features that see user data (the assistant only sees schemas). A "summarise my notes" feature would break that rule; if ever, only with a local model and an explicit switch.
- FinTS/PSD2 bank connections: regulatory and maintenance burden, see `docs/STATUS.md`.

## Ideas from the home/Dieser-PC round (2026-10-02, not built)
- Android: "Dieser Akku/Speicher" (battery, storage, RAM, network) as a mobile counterpart of Dieser PC (new Kotlin plugin command).
- Feed widget type once a feed module returns (headline with source and time, first entry highlighted).
- Disk history across restarts (device-local `_meta`, tiny, off by default), GPU load via PDH counters, battery health/cycles via the battery IOCTLs, program icons for the top processes.

## Ideas moved from STATUS (2026-10-01, not built)
- Datenträger: Sunburst-Ansicht, „Letzten Scan zwischenspeichern“ (lokal, standardmäßig aus), MFT-Schnellscan mit Adminrechten, Ordner frei wählen (Dialog), Android-Speicherübersicht (belegt/frei, ohne Scan/Löschen), eigene Aufräum-Regeln.
- Module: Fahrzeug (Tanken, Verbrauch, TÜV/Service), Journal/Tagebuch, Garantie-/Belegverwaltung mit Foto, Zwischenablage-Verlauf (Passwörter ausschließen), Text-Snippets, Autostart-Übersicht (nur Anzeige), Medikamenten-/Wasser-Erinnerung, Watchlist/Leseliste, Putzplan, Sparziele (Haushaltsbuch), Reise (Packlisten, Reisedokumente, Zeitzonen), Speedtest/WLAN-Name (Systeminfo).
- Werkzeuge: Farbwähler/Kontrast-Check, Datei-Prüfsumme + Text-Diff, WLAN-QR, Regex-Tester, Notenrechner, BMI/Kalorien (ohne Speicherung), Massen-Umbenennen, Bild-Farben extrahieren, PDF komprimieren.
- Zeiterfassung: Stundensätze/Beträge, Projektfarben.
- **Build-/CI-Tempo (Runde `chore/build-performance`, nicht umgesetzt; Zahlen in [`perf/BUILD-BASELINE-2026-10-01.md`](perf/BUILD-BASELINE-2026-10-01.md)):**
  - Vitest ohne Testisolation (`--no-isolate`): lokal 222 s → 27 s, aber 5 Tests brauchen eine leere, gemeinsame Dexie-Datenbank je Datei. Möglich für die reinen Logik-Tests oder mit einem DB-Reset je Datei; gibt die Isolation je Datei auf – Entscheidung nötig.
  - Der größte Rest der Unit-Testzeit ist Import: `core/db/db.ts` zieht alle Manifeste, jede Testdatei wertet ~1200 Module neu aus (73 % der Zeit). Leichtere Test-Einstiege wären eine Architekturänderung.
  - `retries: 1` in beiden Playwright-Konfigurationen (CI) kann instabile Tests verdecken. In den ausgewerteten Läufen wurde kein Test wiederholt; Empfehlung: auf 0 setzen und Auffälligkeiten beheben (Entscheidung).
  - E2E nur auf `develop`/nächtlich mit kleiner PR-Auswahl: seit dem Sharding nicht nötig (PR-Lauf ~ 5 Minuten) und würde die PR-Abdeckung senken.
  - Android: die aarch64-Rust-Bibliothek wird zweimal gebaut (erst von `tauri android build`, dann von Gradle, je ~1 Minute). Ursache klären, z. B. mit `cargo build -vv` die Fingerprints vergleichen.
  - `beforeBuildCommand: npm run build` führt im Windows- und Android-Job den Typecheck erneut aus (25–40 s). Bewusst belassen, damit Tag-Builds nie ohne Typprüfung entstehen.
  - Release-Profil (fat LTO, `opt-level = "s"`) macht den Windows-Build zu 7 Minuten. Eine Änderung würde das Artefakt verändern; ein schnelleres Profil nur für Trockenläufe würde nicht mehr das echte Artefakt prüfen.
  - Läufe von Feature-Branches starten ohne Rust-/Gradle-Cache (Cache-Scope je Branch): Trockenlauf des Release-Workflows besser von `develop` aus starten.
  - Rust `[profile.dev] debug = "line-tables-only"`: ~ 20 % kleineres `target`, aber keine Zeitersparnis bei den kleinen Crates und Debugger ohne Variablen – nicht gesetzt. Außerdem: apt-Cache-Action für die Tauri-Bibliotheken (~ 30 s, neue Abhängigkeit) und eine kürzere Paketliste, jeweils erst messen.

## Android Autofill service for the vault (planned follow-up PR, not built)
Feasibility note (2026-10). Until it exists: copy with the sensitive clipboard; entries saved through the browser extension arrive by the normal sync.
- **Approach:** a native `AutofillService` (Kotlin) in the existing `secure-store` plugin context (`web/src-tauri/plugins/`), declared in the generated Android manifest (the release workflow copies native files after `tauri android init`). It answers `onFillRequest` with datasets only while the vault is unlocked and asks for biometrics through the existing `BiometricPrompt` path; the user picks the system's autofill service in Android settings.
- **Data access:** the service must not hold a copy of the vault. Options: (a) the WebView app is the only decryptor and the service asks it through a bound service/IPC (fragile when the app is not running), (b) the DEK stays sealed in the Android keystore (already used for biometric unlock) and the service decrypts entries read from the same IndexedDB/SQLite store – needs a native reader for the encrypted entry format (`modules/accounts` AES-GCM, AAD `vaultId/entryId/1`) and for the Dexie storage. (b) is the realistic one; it needs a small Kotlin port of `core/crypto/aead.ts` plus test vectors shared with TypeScript.
- **Matching:** reuse the origin rules of `packages/vault-core/src/origin.ts` (domain vs host); Android gives `webDomain` or the app's package, so app-to-site links (Digital Asset Links) are out of scope for the first version (web fields only).
- **Risks:** Play/OEM autofill quirks, `FLAG_SECURE`/screenshot protection interplay, a second implementation of the vault format that must stay in step (contract tests), time-to-first-fill when the process was killed, saving new logins (`onSaveRequest`) would add a write path that must go through the same sync rules.
- **Effort:** roughly two PRs – (1) native decrypt + unlock + fill for web fields, (2) save/update and polish. Not started; needs a decision on option (b) first.

## Not chosen 2026-10 (planning round `docs/product/next/`, not built)
Six tasks were cut from 46 ideas ([product/next/01-ideas.md](product/next/01-ideas.md), prompts in product/next/prompts/ (removed 2026-11-10, in the git history)). The rest, with the round's verdict; numbers refer to that list. Already built since the round and therefore dropped: Google Tasks/Todoist (#231), Keep/Markdown (#230), weather, screenshot, shortcut map, Spotify, phone one-hand paths (#237).
- **Next round, good value:** 11 Android home-screen widget "Eingang" (L, hardware only; after capture-presence package 1), 38 test speed (`resetDb`, Vitest `isolate:false` for logic tests), 21/22 empty states with character + micro-transitions, 41 robust backup (folder choice + import validation V5), 44 small security leftovers (T2 CI manifest check, V4 clipboard flag, V10 CSV formula neutralisation, N11 server error handler), 27 comfort leftovers package 9 (K1, K7–K10, K15, K16 in [product/next/00-known-open.md](product/next/00-known-open.md)), 9 Android notification actions "Erledigt/Später".
- **Worth it, but after something else:** 5 export per module (ICS/CSV/Markdown/HTML – "a way back"; after the importers settle), 19 calmer month view (dots instead of chips), 20 dense badge rows in people/bookmarks (bookmarks done in #233; people open), 26 evening moment (one optional "Tag abschließen?" notification, off by default), 29 list templates and recent chips, 31 calendar tap-to-create + search, 33 budget drill-down and carry-over (M3), 34 cross-module links (route button, invoice → document).
- **Low value or not now:** 4 Google Tasks read connector (second sync path; import is enough), 6 KeePass/1Password/CXP import (CXP too young; Bitwarden CSV exists), 10 PWA badge (iOS/EU limits, small gain), 12 share target for files (wait for attachments K3), 13/14 share toast and clipboard hint (tiny), 18 phone week view 3 days (M for little daily gain), 23 haptics/sound (nice-to-have), 24 time-of-day accent (supporter goodie candidate), 30 palette verbs beyond 3–4 per module (decided against in comfort round), 32 ToDo bulk move (ToDo page just reworked), 40 `logError` instead of silent catch, 42 large-file splits, 43 docs refresh (STATUS/CHATS lag; do it in a docs-only chat), 45 password health (module plan package 7, unchanged), 46 X2/X4/V2 (Windows hardware only).
