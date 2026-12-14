# Gotchas, sandbox notes, ignore rules

Moved unchanged from CLAUDE.md. Index: [HOW-TO](../HOW-TO.md).

## Gotchas
- Tauri on Windows: a plain `#[tauri::command]` runs on the main thread. Never create a window or webview there (`add_child`, `WebviewBuilder`, `WebviewWindowBuilder::build`): WebView2 deadlocks and the whole app stops answering. Use `#[tauri::command(async)]`.
- `pkill -f "<pattern>"` inside a shell command also matches that shell's own command line (exit 144, shell dies). Start servers with `&` + `echo $! > file` and `kill $(cat file)`; for `vite preview` the `[v]ite preview` trick works only when the pattern is not repeated elsewhere in the same command.
- Multi-device E2E lives in `e2e/sync/` (own config, `workers: 1`, shared server) and is ignored by `playwright.config.ts`. Helpers wait on IndexedDB (`_outbox` count) instead of UI state; use client-side navigation while a context is offline (a `goto` would fail).
- Tests that need "another device" create a second `TaschenmesserDB` (unit) or a second browser context (E2E); `MemoryServer` (`core/sync/testing.ts`, tests only) mirrors the server rule.
- Do not leave your own `vite preview` running on :4173 – Playwright reuses that port (`reuseExistingServer`) and would test a stale build. Stop it (`pkill -f "[v]ite preview"`) before `npm run e2e`.
- Async bus handlers (finance booking) finish *after* the UI action; E2E waits for their effect (e.g. poll IndexedDB) before navigating.
- E2E: a write is finished when the dialog that saved it has closed – wait for that (and for the UI to reflect it) before `goto`/`reload`. Fix the date with `page.clock.setFixedTime(...)`; `page.clock.install` + `fastForward` drives the notification scheduler; after `runFor` wait until a check covering the new time has finished (`advance` in `e2e/reminders.spec.ts`), a check still reading IndexedDB makes the next ones skip. dnd-kit keyboard steps: wait for the live region (`[id^="DndLiveRegion"]`) between key presses.
- A unit test with a fixed date (seed `today`, timestamps like `1_800_000_000_000`) against code that measures from `now()` (a 30-day window, "still upcoming") breaks once the real date passes it: pin the clock with `setNow(() => …)` from `core/time/now.ts` (`setNow()` in `afterEach`). Check with `vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime(<a later date>)`.
- Unit tests run in the `node` environment; a test that needs a DOM starts with `// @vitest-environment jsdom` (docs/HOW-TO.md → Tests & checks).
- Vitest inlines `dexie` + `dexie-react-hooks` (`vitest.config.ts`); otherwise two Dexie copies break `useLiveQuery`.
- TypeScript is pinned to 6.0.x (typescript-eslint supports `<6.1`); `baseUrl` is not used (paths are relative).
- Controlled checkboxes update after an async DB write: in E2E use `click()` + `expect(...).toBeChecked()` instead of `check()` (Playwright's `check()` fails with "did not change its state").
- `web-push` always speaks HTTPS (even for tests); test the request with `generateRequestDetails` instead of a local HTTP server.
- E2E for the assistant: the Anthropic API is mocked with `page.route('https://api.anthropic.com/v1/messages')` (answer the CORS preflight `OPTIONS` yourself and add `access-control-allow-*` headers); test data is written straight into IndexedDB with envelope fields, so the app must have opened the DB once (`page.goto('/')`) first.
- The SDK's own retries slow error tests down: `createClaudeProvider({ maxRetries: 0 })` in unit tests.
- No secrets in the repo. API keys go through `getPlatform().secrets` (encrypted, local only); other tokens to the local `_secrets` table at runtime only.

## Events between modules
The event bus has no memory and the app renders before the module services run (each service is a dynamic import, started one after the other). An event emitted before the subscriber exists reaches nobody. When a page hands work to another module, `await whenServicesSettled()` (`core/modules/servicesReady.ts`) before `bus.emit`, and confirm to the user only after `emit` resolved. Test it with delayed chunks (`page.route('**/assets/*.js', …)`), see `e2e/newmodules.spec.ts`.

## Sandbox
A Chromium is pre-installed at `/opt/pw-browsers/chromium`; `playwright.config.ts` and `gen-icons.mjs` pick it up automatically (override with `PW_CHROMIUM_PATH`). Never run `playwright install` there.

## Ignore rules
`.ignore` (repo root) keeps lockfiles, generated files, build output, icons and screenshots out of ripgrep/fd scans; `.gitignore` files cover build folders and secrets. Read excluded files explicitly when you need them.

- **`liveQuery` needs an `async` function.** Dexie keeps read tracking across `await` only when the function it is given is a native `async` function. A plain wrapper `() => asyncFn()` compiles and runs, but the query never re-runs when the data changes (silent). Wrap with `async () => …` (see `core/modules/sharedQuery.ts`); check in the browser, not only in Node (`e2e/now-strip.spec.ts`). A native `await import()` of a chunk that is still loading drops the tracking as well: load lazy modules before the query starts (`useSharedLiveQuery` `prepare`).
- **A window key listener belongs in `useLayoutEffect`.** A passive `useEffect` runs a moment after paint, and React flushes pending ones only before events that pass its own root listener; a `window` (capture) listener runs first, so a key pressed as the view appears is lost, and a test that presses right after `findByRole` fails now and then under load. Register it (and update its handler ref) in `useLayoutEffect`, as `modules/mail/useMailKeys.ts` does; regression test in `mail.find.test.tsx`.
