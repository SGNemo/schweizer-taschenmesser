# Browser module: results and remaining work (handoff, delete before the PR)

Branch `feat/browser-speed-start`. Task: (A) the browser is too slow: measure, prove the cause, fix, before/after values into the PR; (B) the browser is unintuitive: visual start page, tidy bar and tabs, the rest into a menu; desktop and Android.

## A. Speed

### Method
`npm run measure:browser -- <out.json>` in `web/` (`web/scripts/perf/measure-browser.mjs`; minified e2e build, CDP CPU 1× and 4×, medians of 5 runs, history of 0 / 2 000 / 20 000 rows, desktop 1280×800 and the Android page at 390×844). Summaries: `before.summary.json` (develop), `after.summary.json` (final commit `a202beb23`); `table.py` prints the comparison.
Only the Nemo side is measured: tabs are the e2e stand-in (`web/src/core/platform/fakeBrowser.ts`). Page load and scrolling of a real page happen in the native WebView2 view and could not be measured in the Linux container.

### Cause (proved)
1. Every module open and every history write read the whole history table (`historyRepo.active().toArray()`, primary-key walk, no limit, tombstones included); every navigation wrote twice, so it read the table twice. Never pruned. Cost linear in history size.
2. The same walk returned rows in UUID order, so "Zuletzt besucht" was not newest-first (0 of 5 runs showed the pages just visited).
3. Titles landed on the previous page's history row (race in `remember()`; 45 of 50 rows wrong with the stand-in).
4. The page subscribed to the whole tab store: one full page commit per native event (`blocked` unbounded, `seen` up to 200) and per `setBounds`.
5. Duplicate native calls: `show` twice per tab switch and first open, `configure` twice per module open.
6. On Android the desktop page's queries ran before handing over, so the history was read twice.
Not a cause: route chunk (7 KB gzip), tab switch (25 ms at 4×), scrolling of Nemo's lists (no dropped frames).

### Before → after (median ms, CPU 4×; final state)
| pass, history rows | open ready | open settled | rows read at open | navigation settled | rows read per navigation | `show` per tab switch |
|---|---|---|---|---|---|---|
| desktop, 0 | 274 → 276 | 579 → 569 | 0 → 0 | 55 → 40 | 12 → 0 | 2 → 1 |
| desktop, 2 000 | 524 → 409 | 583 → 613 | 2 000 → 111 | 326 → 39 | 4 012 → 0 | 2 → 1 |
| desktop, 20 000 | 2 141 → 318 | 2 163 → 548 | 20 000 → 111 | 2 610 → 43 | 40 012 → 0 | 2 → 1 |
| phone, 0 | 211 → 197 | 542 → 533 | 0 → 0 | – | – | – |
| phone, 2 000 | 530 → 255 | 588 → 531 | 4 000 → 111 | – | – | – |
| phone, 20 000 | 2 868 → 312 | 2 934 → 539 | 40 000 → 111 | – | – | – |

Event flood (vitest + `React.Profiler`, 200 `seen` + 300 `blocked`, one task per event; `flood/`, measured after package A, not re-run on the final state): 500 commits / 523 ms → 0 commits; tab switch 2 → 1 commit; one navigation 6 → 2 commits; `configure` at open 2 → 1.
Bundle of the route (gzip): js 7.2 → 11.2 KB, css 1.2 → 2.4 KB (new UI).
Run-to-run variance in the container is about ±60 ms on "open ready" (see the back-to-back runs B1 vs B2 in the session; desktop 2 000 measured 290–409).

### Fixes (all in `web/src/modules/browser/`)
`lib/history.ts` (`newestVisits` through the `createdAt` index with a limit, `distinctByUrl`, `clearHistory` in one `removeMany` with undo scope `browser.history`, `tidyHistory` purges tombstones older than 10 min along the index and first calls `forgetUndo`), `tabsStore.ts` (history writes chained per tab, `blocked`/`seen` flushed once per frame, `setBounds` silent when equal), `routes/BrowserPage.tsx` (thin platform switch), `routes/DesktopBrowser.tsx` (narrow selectors, `show`/`configure` deduplicated), parts in `components/`.

### Not measured, not touched: native side
`web/src-tauri/src/browser_win.rs:43-45` registers `WebResourceRequested` for `*` and all contexts, so every request of every tab crosses into the host process and waits for `decide_request` (`web/src-tauri/src/browser.rs:725`, global mutex, linear list scan); every blocked request sends one IPC event (no cap). Whether this is what makes real pages feel slow needs a measurement on Windows. That would be the "larger rebuild" the maintainer wants to be asked about; nothing was changed there.

## B. Usability

### Decision
Two variants were sketched; chosen: **side panel beside the page**. Reason: a tab's page is a native view above the DOM, so a popover would force hiding the page on every menu click; zoom, blocker ("fremde Server auf dieser Seite") and bookmarks need the page in view. Price: the page reflows when the panel opens (existing ResizeObserver placement; needs a hand test on Windows).

### Built
- Row 1: tabs scroll, "+" and "⋯" pinned; an inactive tab shows its × on hover/focus only (none on coarse pointers). Row 2 (back, forward, reload, address, star) only when a page is open; loading line (`components/LoadingLine.tsx`).
- `components/SidePanel.tsx` + `BrowserMenu.tsx`: groups "Diese Seite" / "Browser"; bookmarks, history, blocker, clear-data as sub views; on the phone query the panel replaces the page. Tab overview and reader stay full-area.
- `components/StartPage.tsx`, `SiteTile.tsx`, `SiteMedia.tsx`: hero field, bookmark and recent tiles with a picture area (preview picture or monogram plate in the module hue), shared with the tab cards; used by desktop and Android (`routes/ExternalBrowser.tsx`: "Zuletzt geöffnet" line with bookmark button, "Lesezeichen verwalten").
- Preview pictures: `lib/previews.ts`, new device-local collection `browser.preview` (schema version 42, v41 in `schema-history.json`); only while the existing setting `tabPreview` is on (default off, now also on Android, label „Vorschaubilder für Tabs und Kacheln“); `og:image` via `fetchPublic`, re-encoded to ≤ 320×200 WebP ≤ 40 KB, at most 80 rows; purged when the setting is off and (non-bookmarks) when the history is cleared. Not in backups or sync (local collection). A plain favicon was not possible: `fetchPublic` kind `image` refuses `.ico`, and that rule is mirrored in the server proxy.
- The hint „Kein vollwertiger Browser …“ is a quiet line at the foot of the start view (setting = off switch), no longer a banner over every page.

### Design critique of the first state (done) and of the interim result (done informally)
Before: page started at ~320 px of 800; menu replaced the page with 10 flat rows; "Neuer Tab" scrolled away at ≥ 5 tabs; no loading feedback; tiles were grey letters; Android was text rows.
Open after the last look at the final screenshots: on the 390 px phone the two-column tiles are large (4 tiles above the fold; consider three columns); in dark mode the plate tint is faint; row 1 is nearly empty on the start view without tabs. The formal `design:design-critique` on the result is still owed.

## Remaining steps (in order)
1. **Tests (Sonnet):** side panel (focus moves in, Esc returns it to "⋯", `aria-expanded`, phone query hides the page → `show:null`), start view (exactly one field labelled „Adresse oder Suchbegriff“ at any time, tiles open, reopen offer), tab strip (pinned "+"/"⋯", × on inactive tabs), loading line, Android page (last-opened line, manage list), previews (off = no fetch and no table read, never private, concurrency 2). Port `flood/browser.flood.tsx` (to run it in place from `web/`: symlink `node_modules` → `web/node_modules` next to it, then `npx vitest run -c ../.claude/handoff/browser/flood/flood.config.ts --silent=false`) into `web/src/modules/browser/__tests__/` as a guard: 500 events → 0 commits of the page, one `show` per tab switch, one `configure` per open. Add `/browser` to `web/e2e/a11y.spec.ts` (module rule) and extend the axe audits in `web/e2e/browser.spec.ts` to the panel states.
2. **Stimulus budget:** `web/e2e/stimulus-budget.json` values for `d1920--browser` change (buttons, icons); take the new values from the CI job summary (`docs/howto/ci-stimulus-budget.md`), do not guess.
3. **Small decision, recommended yes:** „Browserdaten löschen“ says it deletes the cache; let it also purge the preview pictures (`lib/previews.ts`).
4. **`design:design-critique`** on fresh screenshots (in `web/`: `npm run build:e2e`, serve `dist/` on port 4180 (`npx vite preview --port 4180`), then `OUT=<dir>/ node ../.claude/handoff/browser/shots.mjs`; `DSF=2` for PR pictures, `ONLY=<regex>` for single shots; the script rewrites the stand-in's page titles and inserts generated pictures; check how it expects the server before relying on it); fix what it finds through an Opus subagent.
5. **Docs:** one bullet in `docs/decisions/modules-desktop-net.md` (side panel because of the native view; history through the index and purge; previews opt-in and cached; hint moved); perf report `docs/perf/BROWSER-2026-12.md` + row in `docs/perf/README.md` (tables above, method, native part not measured); hand test for Windows in `docs/manual-tests/` (panel opens beside a real page, loading line, tab switch, scrolling a real page, 8 tabs); `docs/user/modules.md` + `.de.md` only if they describe the old menu.
6. **`review loop`**, then change note (`nemo-note`, Sonnet, German + English, user view), `nemo-done`, merge `develop` once, delete `.claude/handoff/`, PR against `develop` with the before/after table, `web/scripts/ratchet.mjs --pr <n>` only informs, do not merge; `full stop`.

## Questions for the maintainer (with recommendation)
1. Native request filter: measure on a Windows PC whether real pages load slowly because every request passes the host (own follow-up package). Recommendation: yes, as its own package after this PR.
2. Preview pictures default: stay off (each tile's page is loaded once more without cookies). Recommendation: keep off, mention the switch in the change note.
3. The hint about online banking now only on the start view. Recommendation: accept; it no longer costs a row over every page.
4. Cleared history is really deleted after 10 minutes; a later "Rückgängig" says it is no longer possible. Recommendation: accept.
