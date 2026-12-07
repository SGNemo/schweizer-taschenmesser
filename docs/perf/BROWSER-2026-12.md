# Browser: open, navigation, tab switch, event flood (2026-12)

Trigger: the built-in browser felt slow (and unintuitive). Task: measure, prove the cause, fix, record before/after. Branch `feat/browser-speed-start`; decision in [modules-desktop-net](../decisions/modules-desktop-net.md).

> **OPEN (not forgotten): Windows measurement of the native request filter.** The section "Update 2026-12-07" at the end has the plan; hand test BR-R8 in [windows/browser.md](../manual-tests/windows/browser.md) tracks it. Until numbers exist, `browser_win.rs` keeps `*` and uncapped `Blocked` events on purpose. Delete this note when the numbers are in the table below.

## How to repeat

```
cd web
npm run measure:browser -- <out.json>
```

- Script `web/scripts/perf/measure-browser.mjs`: minified e2e build, CDP CPU throttling 1× and 4×, medians of 5 runs.
- History of 0 / 2 000 / 20 000 rows; desktop 1280×800 and the Android page at 390×844.
- Before = `develop`, after = final commit `a202beb23`.
- Only the Nemo side is measured: tabs are the e2e stand-in (`web/src/core/platform/fakeBrowser.ts`). Page load and scrolling of a real page happen in the native WebView2 view and could not be measured in the Linux container (see "Not measured: native side").

## Causes (proved)

1. Every module open and every history write read the whole history table (`historyRepo.active().toArray()`, primary-key walk, no limit, tombstones included); every navigation wrote twice, so it read the table twice. Never pruned. Cost linear in history size.
2. The same walk returned rows in UUID order, so "Zuletzt besucht" was not newest-first (0 of 5 runs showed the pages just visited).
3. Titles landed on the previous page's history row (race in `remember()`; 45 of 50 rows wrong with the stand-in).
4. The page subscribed to the whole tab store: one full page commit per native event (`blocked` unbounded, `seen` up to 200) and per `setBounds`.
5. Duplicate native calls: `show` twice per tab switch and first open, `configure` twice per module open.
6. On Android the desktop page's queries ran before handing over, so the history was read twice.

Not a cause: route chunk (7 KB gzip), tab switch (25 ms at 4×), scrolling of Nemo's lists (no dropped frames).

## Before → after (median ms, CPU 4×; final state)

| pass, history rows | open ready  | open settled | rows read at open | navigation settled | rows read per navigation | `show` per tab switch |
| ------------------ | ----------- | ------------ | ----------------- | ------------------ | ------------------------ | --------------------- |
| desktop, 0         | 274 → 276   | 579 → 569    | 0 → 0             | 55 → 40            | 12 → 0                   | 2 → 1                 |
| desktop, 2 000     | 524 → 409   | 583 → 613    | 2 000 → 111       | 326 → 39           | 4 012 → 0                | 2 → 1                 |
| desktop, 20 000    | 2 141 → 318 | 2 163 → 548  | 20 000 → 111      | 2 610 → 43         | 40 012 → 0               | 2 → 1                 |
| phone, 0           | 211 → 197   | 542 → 533    | 0 → 0             | –                  | –                        | –                     |
| phone, 2 000       | 530 → 255   | 588 → 531    | 4 000 → 111       | –                  | –                        | –                     |
| phone, 20 000      | 2 868 → 312 | 2 934 → 539  | 40 000 → 111      | –                  | –                        | –                     |

**Event flood** (vitest + `React.Profiler`, 200 `seen` + 300 `blocked`, one task per event; measured after package A, not re-run on the final state): 500 commits / 523 ms → 0 commits; tab switch 2 → 1 commit; one navigation 6 → 2 commits; `configure` at open 2 → 1.

**Bundle of the route** (gzip): js 7.2 → 11.2 KB, css 1.2 → 2.4 KB (new UI: side panel, start view, tiles).

**Variance:** run-to-run variance in the container is about ±60 ms on "open ready" (desktop 2 000 measured 290–409 in back-to-back runs). Small differences at 0 rows are noise; the gain grows with the history size.

## Fixes (all in `web/src/modules/browser/`)

- `lib/history.ts`: `newestVisits` reads through the `createdAt` index with a limit; `distinctByUrl`; `clearHistory` in one `removeMany` with undo scope `browser.history`; `tidyHistory` purges tombstones older than 10 min along the index and first calls `forgetUndo`.
- `tabsStore.ts`: history writes chained per tab (fixes the title race); `blocked`/`seen` flushed once per frame; `setBounds` silent when equal.
- `routes/BrowserPage.tsx`: thin platform switch (Android no longer runs the desktop queries).
- `routes/DesktopBrowser.tsx`: narrow selectors; `show`/`configure` deduplicated; parts in `components/`.

## Not measured: native side

`web/src-tauri/src/browser_win.rs:43-45` registers `WebResourceRequested` for `*` and all contexts, so every request of every tab crosses into the host process and waits for `decide_request` (`web/src-tauri/src/browser.rs:725`, global mutex, linear list scan); every blocked request sends one IPC event (no cap). Whether this is what makes real pages feel slow needs a measurement on Windows. Nothing was changed there; follow-up: measure on a Windows PC as its own package (hand tests in [windows/browser.md](../manual-tests/windows/browser.md), BR-R1–BR-R7).

### Update 2026-12-07: decision cost measured (Linux), round trip still open

Measured in a Linux container (no WebView2 there): `cargo run --release --example bench_blocks` in `web/src-tauri/crates/browser-filter`, 50 user rules, a mix of first-party, CDN, tracker and unknown hosts, 2 000 000 decisions.

| What | Value |
| --- | --- |
| `Blocker::blocks` (list scan, `format!` of the address, lower-casing) | about 284 ns per request |
| a page with 2 000 requests | about 0.6 ms of list work in total |

So the linear list is not what makes a page slow. The global mutex is held for the same ~0.3 µs plus one clone of the page URL; contention would need thousands of requests per millisecond. What stays unmeasured is the WebView2 round trip (browser process, host UI thread handler, back), plus one IPC event per blocked request. That needs a Windows PC.

**Decision:** the `*` filter is not narrowed and the `Blocked` events are not capped yet. `*` is what lets B2 (the app's own hosts are never reachable from a page) hold for every subresource, and a cap on `Blocked` changes the counter the page shows (`tabsStore` adds one per event), so both need a number from Windows first.

**To measure on Windows (portable exe, one profile):**
1. Pick three pages: a long article (Wikipedia), a news front page with many trackers, a plain static page.
2. For each: open it in the Nemo browser and in Edge (same machine, cache cleared, same network). Take the time until "Loading" ends (Nemo) / the load event (Edge DevTools, Performance tab) and the main-thread time while scrolling the page top to bottom (Edge/WebView2 DevTools: `msedge --remote-debugging-port=9222` with the exe's `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS`).
3. Repeat with the blocker switched off in the browser menu (the filter stays registered, only the decision changes) and with the filter patched out (build with the `AddWebResourceRequestedFilter` call removed). The gap between the two is the round trip.
4. Only if the filtered run is clearly slower (more than about 10 % load time on the tracker-heavy page): narrow the filter to the contexts that matter (document, subdocument, script, image, XHR/fetch) and cap `Blocked` events with an exact count in one event.

Hand test BR-R4 in [windows/browser.md](../manual-tests/windows/browser.md) covers the subjective check.

