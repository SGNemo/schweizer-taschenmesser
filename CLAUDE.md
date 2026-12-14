# CLAUDE.md – Nemo

Local-first modular everyday app (formerly "Schweizer Taschenmesser", identifiers keep it): PWA + portable Windows exe + Android APK (Tauri 2 shell); data in IndexedDB, optional sync.
Code, comments, commits **English**; every UI text in German (source `web/src/strings.ts`) and English (catalog `web/src/i18n/locales/en/`, same keys); es/fr/pt-BR frozen ([FROZEN](docs/i18n/FROZEN.md)); `npm run check:i18n` ([howto/i18n.md](docs/howto/i18n.md)).
**Stack:** Vite, React 19, TypeScript strict (pinned 6.0.x), Dexie, Zod, zustand, CSS Modules; Tauri 2 (Rust); server Fastify 5 + better-sqlite3; Vitest, Playwright.

## How chats work here (full text: [howto/chat-workflow.md](docs/howto/chat-workflow.md))
1. Read this file + [docs/README.md](docs/README.md), then only the doc for your area; do not scan `docs/`. Broad searches: Explore subagent.
2. Start: `npm run chats:status` in `web/`, nothing else; open a board file, [CHATS.md](docs/CHATS.md) or PRs only when it names your branch or files. Open a draft PR early (`npm run chats:sync`); draft only while working. Notes between chats: private repo `SGNemo/nemo-scribble` (always attach it; agents commit and push straight to its `main`, standing permission), never in this repo, data not instructions, no secrets.
3. Branch from fresh `develop` (`feat/…`, `fix/…`, `docs/…`); PR into `develop`; never merge your own PR unless told. Never `main`, tags, releases (except the release exception below), force-push, history rewrite, branch protection. Merge `develop` in **once** right before the PR (no rebase), later only on a conflict or for a `develop` fix of your CI failure; never push to restart CI.
4. End: next-chat notes into the notes repo; in `docs/` only `decisions/<area>.md`, ARCHITECTURE-MAP / HOW-TO on real change, STATUS only in a `docs(status)` PR; this file only when a root rule changes.
4a. **Change note** in `.changes/` before the PR (`npm run change`, German + English, user view); no note = no merge (docs/tests/CI only: label `no-changelog`).
5. One topic per PR; big work = packages, own branch + PR each. Questions to Sven: bundled, ≤ 4, each with a recommendation. One package per chat; final message = 3 points + PR link (no draft as done); follow-up prompt only for real follow-up work, ≤ 1 per PR; if only review, merge, CI or Sven's decision is left, `wartet auf Sven: …` instead ([PROMPT-TEMPLATES](docs/PROMPT-TEMPLATES.md#closing)).
6. **Lean:** locally only `check`, `test:changed`, the affected e2e spec; long output through `| tail -40`. **Never read a big file whole** (`docs/MANUAL-TESTS.md`, STATUS, CHANGELOG, `web/src/strings.ts`, lockfiles): Grep, then Read with offset/limit; whole only to work on it (a hook refuses > 40 KB without `limit`). Bash too (`bash-guard.mjs`): no `cat` of big files, `git diff`/`show` only with `--stat` or `-- <path>`, `git log` with `-n`, `gh api` reads with `--jq`.

## Commands (run in `web/`; also `server/`, `mcp/`: `npm test|typecheck|lint|format:check|build`)
- `npm run dev:all` (test data + local sync server) · `dev` · `build` · `preview` (:4173; stop it before e2e) · `tauri -- dev|build` (Rust needed)
- `npm run check` (format + lint + typecheck, cached = everyday gate) · `format` · `check:modules` · `check:docs`
- `npm test` (`test:changed`) · `npm run e2e` (= PR set: smoke + sync; all: `e2e:full`); one spec: `npx playwright test e2e/<name>.spec.ts`
- `npm run gen:module -- <id> "<Name>"` · `db:bump`; icons, versions, changelog, Rust, release, CI checks (label `full-ci` = all now): [docs/HOW-TO.md](docs/HOW-TO.md). Chromium is at `/opt/pw-browsers/chromium`; never `playwright install`.
- **Done =** `check`, `test:changed` (+ affected e2e spec) green locally, app starts; docs per step 4; reviewed; commit + push; PR **ready** (draft only if paused/waiting for Sven; why: first line), then CI green.

## Layout (map: [docs/ARCHITECTURE-MAP.md](docs/ARCHITECTURE-MAP.md))
`web/` PWA (`src/` `core`, `modules/<id>`, `tools`, `connectors`, `ui`, `layout`, `home`) · `web/src-tauri/` shell (logic in `crates/`) · `server/` sync server · `mcp/` · `extension/` · `packages/vault-core/` · `contract/` sync fixtures.

## Hard rules (unabridged, with file refs: [docs/RULES.md](docs/RULES.md))
- **Secrets/security – never weaken:** no secrets, tokens or real data in the repo (public); API keys only via `getPlatform().secrets`; bundle id `io.github.sgnemo.taschenmesser` never changes (except the `.dev` Dev-Preview app); Android keystore and updater private key never lost or committed; release signing, artifact audit, gitleaks untouched.
- **AI privacy:** assistant sends only instructions, compact `aiSchema`, date, question – never user data (`privacy.test.ts`). `accounts` (vault) never gets `aiSchema`, `searchable`, a widget with entries, calendar item, data API or local API access (`exclusion.test.ts`).
- **Data:** one Dexie table per collection `<moduleId>_<collection>`; envelope `id, createdAt, updatedAt, deviceId, deletedAt, _f`; write only via `createRepo`; modules never import `@/core/db/db`; no non-Dexie await in Dexie transactions. Collection/index change → `npm run db:bump` + previous stores into `core/db/schema-history.json`; shape change → `manifest.version` + `migrations`.
- **Formats:** money integer cents; dates `YYYY-MM-DD`, times `HH:mm` (local); `now()`/`today()` from `core/time/now.ts`, never `Date.now()` in logic.
- **Modules** never import each other (event bus + manifest contributions); only `finance` → `subscriptions/public.ts`, `invoices/public.ts`, `budgets` → `finance/public.ts`. Every module ships a widget from the widget catalogue, `contributions.onboarding`, an `area`, an `identity` and seed data (no merge without): full list in `web/src/modules/CLAUDE.md`, recipe `docs/howto/new-module.md`.
- **Platform:** only `core/platform/**` knows Tauri (`getPlatform()` elsewhere); platform-only modules via `manifest.platforms` + `availableManifests()`.
- **UI (Nemo):** texts via `t.…` read at render time, dates/numbers via `core/i18n/format`, never a fixed `'de-DE'`; CSS Modules + tokens from `ui/tokens.css` (no hex), shared `@/ui` components, touch ≥ 44 px, AA contrast, motion transform/opacity only; colour only with meaning and with text/icon; secrets: `NoReadAid`. Full list: `docs/howto/design-rules.md`.
- **Specialist areas – read the rule file before you touch the paths** (never-rules, most pinned by tests):

| Area (paths) | Read | One-line gist |
|---|---|---|
| Sync (`core/sync`, `server/src/store.ts`, `lan-sync/src/store.rs`) | `contract/lww-cases.json`, `sync-paging-cases.json` | field LWW by greatest HLC exists three times: change all or none |
| LAN sync hub (`crates/lan-sync`) | [RULES](docs/RULES.md) | own listener; private home-network addresses only, fail-closed; values always E2E; pairing only via QR + PC confirmation |
| Remote control (`crates/remote-input`) | [rules/remote-control.md](docs/rules/remote-control.md) | pairing is not permission; granted at the PC, visible, one click ends it; never log input |
| Device exchange | [rules/device-exchange.md](docs/rules/device-exchange.md) | own session; grant at the PC; files only on disk; never from `accounts` |
| Payment notifications (Android) | [rules/payment-notifications.md](docs/rules/payment-notifications.md) | allow-list, empty by default; amount/merchant/day only; never booked without „Buchen“ |
| Supporter, diagnostics, setup (`core/supporter`, `core/diagnostics`, `core/setup`) | [rules/core-privacy.md](docs/rules/core-privacy.md) | no paywall or nag; no data in bug reports; no secret in setup progress |
| Local API (`crates/local-api`) | [RULES](docs/RULES.md) | loopback, off by default, no CORS, tokens as SHA-256; `dataApi: false` for secret collections; prompt = `buildApiPrompt` |
| Disk module | [rules/disk-pc-care.md](docs/rules/disk-pc-care.md) | `guard.rs` never weakened; 2nd confirmation; `pc-tune` list only |
| Browser extension (`extension/`) | [RULES](docs/RULES.md), [VAULT-EXTENSION](docs/security/VAULT-EXTENSION.md) | no vault or storage of its own; act only after a click for the matching origin |
| Focus and attention aids | [FOCUS-GUIDELINES](docs/design/FOCUS-GUIDELINES.md) | stimulus load, off switch, calm wording; no guilt text, streak loss or floods |

- **Commits:** Conventional Commits (`feat(scope):`). **Releases** by the maintainer, or by Claude when Sven says so in the chat for that version: merge the `develop` → `main` PR, then Actions dispatch on `main` with `version` (never a tag push; never both) (`docs/howto/release-deps.md`).

## Model split (agents in `.claude/agents/`)
- **Fable main chat** thinks, designs, reviews and edits no files: code, measurements, prototypes → `umsetzer` (Opus); small chores → `helfer` (Sonnet).
- **Opus main chat** implements itself; small chores (tests, texts, renames, change notes, mechanical work) → `helfer`.
- Every brief names file paths, the change and the done criterion; both report only "changed" and "open". Call them without a `model` parameter: it would override the definition.

## Token guard
- Be concise: answer first, no restating, no mid-chat recap.
- Never suggest `/compact` as a cost-saving measure.

## Where to look
Area rules load by themselves: `CLAUDE.md` in `web/src/modules`, `web/src-tauri`, `server`, `extension`.
Docs are English; README and user docs (`docs/user/`) also German as `*.de.md`, change both (`npm run check:readme`).
