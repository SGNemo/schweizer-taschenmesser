# Performance reports

| File                                                               | Date       | What                                                                                                                                                                                      |
| ------------------------------------------------------------------ | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [BUILD-BASELINE-2026-10-01.md](BUILD-BASELINE-2026-10-01.md)       | 2026-10-01 | CI/test/build timings before and after; open speed-up options are in [../ROADMAP.md](../ROADMAP.md) ("Build-/CI-Tempo")                                                                   |
| [COLD-START-2026-10.md](COLD-START-2026-10.md)                     | 2026-10-31 | critical path, precache and cold start before/after (lazy boundaries, precache without tools/chat/dictionaries), bundle budget                                                            |
| [WEATHER-SCENES-2026-11.md](WEATHER-SCENES-2026-11.md)             | 2026-11-26 | weather scene: elements and bytes, motion and rest on the main thread (desktop and phone, CPU ×4), bundle, layout shift, hidden page; `e2e/perf/weather-scene.spec.ts`                    |
| [DATA-BASELINE-2026-11-03.md](DATA-BASELINE-2026-11-03.md)         | 2026-11-03 | data layer with 33k rows (20k bookings): start, modules, search, backup, sync; ranked time sinks; `npm run measure:data` / `measure:micro`                                                |
| [CI-BASELINE-2-2026-11-04.md](CI-BASELINE-2-2026-11-04.md)         | 2026-11-04 | CI/Release/Dev-Preview wall clock, critical path, caches and plan for round 2                                                                                                             |
| [MAIN-THREAD-COMMANDS-2026-11.md](MAIN-THREAD-COMMANDS-2026-11.md) | 2026-11-10 | every Tauri command: sync or async, can it block the main thread (yes / no / unchecked), what moved off it (UI audit 0a-4)                                                                |
| [CI-2026-11.md](CI-2026-11.md)                                     | 2026-11-10 | CI round 3: wait and run time per job over 1000 runs, push → green, runner load, waste, flaky tests by file:line, levers; repeat with `node scripts/ci/measure.mjs`                       |
| [CI-2026-11-PACKAGES.md](CI-2026-11-PACKAGES.md)                   | 2026-11-10 | hand-over prompts for the larger CI levers (order, model, what only the maintainer can do)                                                                                                |
| [CLICK-TO-CONTENT-2026-11.md](CLICK-TO-CONTENT-2026-11.md)         | 2026-11-13 | click to first and finished content per route, settings, library, overview and entry dialogs (desktop/phone, CPU 4×/6×), causes per large item, start bundle; `npm run measure:click`     |
| [FINANCE-MAIL-2026-11.md](FINANCE-MAIL-2026-11.md)                 | 2026-11-14 | finance and mail: times 4×/6×, layout/style time, DOM size, function profile, lever experiments (Recharts is the cost), levers per page                                                   |
| [FEEL-2026-12.md](FEEL-2026-12.md)                                 | 2026-12-06 | start, fullscreen, window resize, module switch and scroll (desktop/phone, CPU 1×/4×); cause of the slow fullscreen, kept and discarded experiments, open points; `npm run measure:feel`  |
| [BROWSER-2026-12.md](BROWSER-2026-12.md)                           | 2026-12-07 | browser: open, navigation and tab switch with 0/2 000/20 000 history rows (desktop/phone, CPU 1×/4×), event flood, six proved causes; native side not measured; `npm run measure:browser` |

## State 2026-12-08: what a person feels (lab)

Headless Chromium, seeded `medium` data, 4 cores, medians (feel: 5 runs, click: 3 runs), develop `da5a98bf3`. Repeat: `FEEL_ONLY=start,module-switch,scroll,type,idle npm run measure:feel` and `npm run measure:click`.

| What                                                                             | CPU 1×              | CPU 4×                                                                                       |
| -------------------------------------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------- |
| Start: first frame / overview grid built / settled                               | 92 / 1387 / 2212 ms | 268 / 4964 / 8726 ms                                                                         |
| Start on the phone size: same three                                              | 93 / 1166 / 1627 ms | 274 / 4882 / 6834 ms                                                                         |
| Module switch (calendar, to-dos, finance): first frame / settled                 | 18–41 / 427–441 ms  | 29–51 / 704–816 ms                                                                           |
| Back to the overview: first frame / settled                                      | 87 / 379 ms         | 23 / 1561 ms                                                                                 |
| Click to content, module pages, 1st visit: first / done                          | 25–111 / 65–370 ms  | 118–533 / 268–1957 ms                                                                        |
| Click to content, 2nd visit: done                                                | 28–185 ms           | 232–665 ms                                                                                   |
| First overview after a reload (click): done                                      | 638 ms              | 2046 ms                                                                                      |
| Library, 1st click: first                                                        | 341 ms              | 572 ms                                                                                       |
| Entry dialogs (to-dos, finance)                                                  | 25–26 ms            | 106–149 ms                                                                                   |
| Scroll (overview, finance, to-dos, mail, settings): frame p95, frames over 33 ms | 17–19 ms, none      | 19–31 ms, 0–5 per 60 steps (phone: single frames up to 247 ms in mail)                       |
| Typing, per character: median / p95                                              | 24–31 / 32–33 ms    | 25–35 / 35–74 ms; finance search 135 ms (phone 166 ms), 69 components rendered per character |
| Idle, 10 s: script / React commits / long tasks                                  | 5–10 ms / 0 / 0     | 12–22 ms / 0 / 0                                                                             |

Reading:

- Most of the measured savings of the last weeks were taken at CPU 4× and on rare actions (fullscreen, resize, sidebar). Unthrottled, the same scenarios moved by 20–40 ms.
- Unthrottled, the frequent actions are quick in the lab: a module's heading is there 25–110 ms after the click, scrolling drops no frame, a typed character takes about two frames, and the idle app does nothing. What is left in the lab is the start: 1.4 s until the overview grid is built, 2.2 s until it is quiet.
- So what is still felt must come from what the lab does not see: the real WebView2 window (every file through Tauri's asset protocol: 189 files at start plus about 300 widget files; GPU raster; display scaling), the real amount of data (the lab uses `medium`), the window being shown before the first paint, and the deliberate holds and fades.
- The first step is therefore a measurement on the maintainer's PC (next section); it decides the order of ranks 3 to 6 and 14. Done on 2026-12-23, see "The real window, 2026-12-23".

## Measuring the real window (Dev-Preview)

The Dev-Preview has a measuring mode (`web/src/core/measure`, `web/src/layout/measure`): Einstellungen → Entwickler → Messung, or Strg+Umschalt+F8, or the command palette. Start it, use the app, stop it: the result is plain text in the clipboard (a dialog shows it too). It holds times, module ids and script file names only; nothing is sent anywhere.

A useful run (about two minutes), paste the text into a chat:

1. "Neu laden und Start messen": the start from a page reload (not a process cold start).
2. "Messung starten", then: open five modules from the sidebar and go back to the overview each time; scroll the overview and one long list; type a word into the command palette and into a search field; maximise and restore the window twice; fold and unfold the sidebar; stop.

What the text answers:

- FRAMES per category (resize, navigation, scroll, typing, idle): frame times and dropped frames at the display's real refresh rate.
- MAIN THREAD: long tasks and long animation frames with script, style/layout and forced-layout time; "dropped frames without a long animation frame" are stalls the page's script did not cause (paint, raster, GPU, system).
- RESIZE: number of resize events per maximise or drag, and the time until the window is quiet (FEEL open point 5).
- MODULES: from the click to the painted heading and to quiet, first and later visits.
- Header: WebView2 version, display scaling, GPU renderer, page-start times, number of files loaded before the recording.

**Page arrival variants (package D).** Einstellungen → Entwickler → Seitenwechsel switches, on this device only, the page crossfade (120 ms linear = the default, 60 ms ease-out, none) and the first-read hold of weather and music (on/off; off = the late layout from the first frame). Release builds always use the default. In the lab: `FEEL_ARRIVAL=<linear120|out60|none>,<hold|nohold>` for `measure:feel` and the seed specs; `AB_ENV_BEFORE` / `AB_ENV_AFTER` let `measure:feel:ab` compare two variants on one build (metrics `visible50` / `visible`: page opacity ≥ 0.5 / ≥ 0.95 with the heading there and nothing held); frame series: `npm run measure:arrival`.

## The real window, 2026-12-23

One recording of 120 s with the measuring mode (app 1.3.0, develop `29bfad09`, WebView2 159, 2560×1369 at 144 Hz, 12 cores, RX 9070, reduced motion on, 23 active modules).

- **Page start is quick:** first paint 180 ms, the last of 227 scripts done at 587 ms, no file during the recording took longer than 4 ms. The asset protocol is not a bottleneck there, so ranks 4 and 6 are not worth their risk. Not covered: the time from the double click to the start of the page.
- **Frames:** p95 7.1 ms, p99 7.1 ms; 14 of 17,186 frames took longer than 3× the refresh time. Scrolling p95 7.1 ms, two frames of 48.7 and 27.7 ms (settings).
- **Modules:** heading 14–105 ms after the click, quiet after 26–173 ms; weather 1048 ms.
- **Resize** (chat, not the overview): longest frame 21.5 ms. Not comparable with the recording in [FEEL](FEEL-2026-12.md) (overview, another graphics card).
- **One stall:** 257 ms on the first visit to weather, without script, style or layout in its long animation frame. Lab check at the same window size with reduced motion (software raster, CPU 1×, two scenes, two runs each): longest gap 67 ms, no raster task over 10 ms, 50 ms without the scene. So the lab does not reproduce it; the graphics side (first use of its shaders) is a guess. Seen once; look again only if it comes back on later visits.

## Open points, ranked (2026-12-08)

One list for every open point from the reports above, the notes of earlier chats and today's measurement. Order: expected felt gain against effort and risk. "Lab" numbers are unthrottled / CPU 4×. Not ranked here because another chat owns them: resize and the overview's build-up (FEEL open points 1, 2, 7, 8, 9), the browser's native side (BROWSER). `FEEL_LATENCY=<ms>` adds a latency per request to a feel run (a rough stand-in for the asset protocol).

| #   | Point                                                                                                                                                                                 | Expected felt gain                                                                                                                                                        | Effort                                  | Risk                                                                    | Evidence                                                                                                    | Next                                                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 1   | Measure the real WebView2 window                                                                                                                                                      | none by itself; decides ranks 3–6 and 14                                                                                                                                  | 10 minutes of the maintainer            | none                                                                    | nothing of the real window has ever been measured (FEEL open point 5)                                       | done 2026-12-23 (section above)                                                |
| 2   | Settings chunk on the start path: a chunk-group pattern matched `pages/settings/legacyRoutes.tsx`, which the router imports statically                                                | start, every launch: 79 of 189 files and 251 of 986 KB gzip leave the start path; in the lab small, in WebView2 probably more (22 ms of start per ms of per-file latency) | S                                       | low                                                                     | `vite.config.ts` settings group; `npm run check:bundle` 185 requests / 960 KB against a budget of 109 / 747 | done in this PR (numbers below)                                                |
| 3   | About 300 lazy widget files are fetched before the overview grid is built; the grid is ready about 15 ms after the last one arrives                                                   | high: the largest single part of the start (1.4 s / 5.0 s)                                                                                                                | M                                       | medium (chunking; the overview belongs to another chat)                 | start breakdown: files still starting at 1.5 s; preload helper resolves 14 684 dependencies                 | package A, together with the overview chat                                     |
| 4   | One start chunk instead of 189 files                                                                                                                                                  | lab: first frame 104 → 70 ms / 322 → 136 ms, grid built 5274 → 4484 ms at 4×, unclear at 1×; in WebView2 possibly much more                                               | S–M (prototype exists)                  | medium (module evaluation order, e2e not run on it, 70 more lazy files) | prototype: 8 requests / 718 KB gzip, budget ok                                                              | closed 2026-12-23: scripts done at 587 ms in the real window                   |
| 5   | Work before the first render: `main.tsx` awaits platform, language, safe mode, panic import, `checkDb` (one read per table, about 80, one after another) and the fresh-start decision | 50–100 ms earlier first frame (128 / 229 ms today between scripts ready and the first render)                                                                             | S                                       | medium (database health check and safe mode gate the start)             | `main.tsx:43-60`, `core/db/health.ts:34-36`                                                                 | package C                                                                      |
| 6   | The window is shown before the page has painted (Tauri shows it right after building it)                                                                                              | no empty window at start; not measured                                                                                                                                    | S–M (Rust and one signal from the page) | low–medium                                                              | `web/src-tauri/src/lib.rs:109,134-135`                                                                      | closed 2026-12-23: first paint at 180 ms                                       |
| 7   | Vite's preload helper resolves every dependency of every lazy import                                                                                                                  | 71 ms / 504 ms of the start                                                                                                                                               | S                                       | low–medium                                                              | CPU profile of the start; falls to about 40 % with rank 4                                                   | package B                                                                      |
| 8   | Library pages were not preloaded when idle                                                                                                                                            | first click on the library 341 ms instead of 25–110 ms                                                                                                                    | XS                                      | low                                                                     | `router.tsx` `preloadWhenIdle`                                                                              | done in this PR (numbers below)                                                |
| 9   | Page arrival is slowed on purpose: 120 ms linear crossfade on every page, first-read hold up to 600 ms, figure hold 1000 ms                                                           | every page change feels up to 120 ms later than measured; the holds rarely bind unthrottled                                                                               | XS                                      | look and calm: a design decision                                        | `PageContainer.module.css:12`, `core/status/settled.ts:15`, `layout/figureHold.ts:7`                        | package D: decision PR `docs/page-arrival-decision` (waits for the maintainer) |
| 10  | The lab's data set is `medium`; the real database may be far larger                                                                                                                   | unknown; could explain the whole gap                                                                                                                                      | S (measurement)                         | none                                                                    | DATA-BASELINE: shell-wide sources scanned whole tables at 33 000 rows                                       | package E                                                                      |
| 11  | First visit of the planner (370 / 1957 ms), notes (361 / 590 ms), calendar and finance at 4× (0.66–0.9 s)                                                                             | small on a PC, clear on a phone                                                                                                                                           | M                                       | low                                                                     | click to content today                                                                                      | package F                                                                      |
| 12  | Finance bookings search renders 69 components per character                                                                                                                           | none on a fast PC; 135–166 ms per character at 4×                                                                                                                         | S                                       | low                                                                     | typing today                                                                                                | package G                                                                      |
| 13  | Command palette: filter, settings search and intent parsing run on every character                                                                                                    | small (74 ms p95 at 4×)                                                                                                                                                   | S                                       | low                                                                     | `CommandPalette.tsx:430-623`                                                                                | package G                                                                      |
| 14  | Scrolling in the real window                                                                                                                                                          | unknown: the lab drops no frame unthrottled; phones at 4× show single frames of 75–247 ms (mail, overview, to-dos)                                                        | M                                       | medium                                                                  | scroll today; `content-visibility` was tried and discarded (FEEL)                                           | closed 2026-12-23: p95 7.1 ms                                                  |
| 15  | The bundle budget only warned: the start path was 28 % over budget for weeks                                                                                                          | none directly; stops the next regression                                                                                                                                  | S                                       | process decision                                                        | `check:bundle`, `scripts/bundle-budget.json`                                                                | done in this PR (numbers below)                                                |
| 16  | 41 Tauri commands still run on the main thread on purpose; the Windows hand test is open                                                                                              | unknown                                                                                                                                                                   | hand test                               | none                                                                    | MAIN-THREAD-COMMANDS, MT-H1–MT-H7                                                                           | maintainer; rank 1 shows such stalls as dropped frames without script          |
| 17  | IndexedDB at start: 566 requests on 81 stores (`_meta` 140, `_settings` 89)                                                                                                           | low: a cache for these reads was tried and saved requests but no time (FEEL)                                                                                              | –                                       | –                                                                       | answers FEEL open point 3                                                                                   | closed unless a profile says otherwise                                         |
| 18  | Idle work (scenes, clocks, timers)                                                                                                                                                    | none: 0 commits, 0 long tasks, 5–22 ms script in 10 s                                                                                                                     | –                                       | –                                                                       | idle today                                                                                                  | closed                                                                         |
| 19  | Settings as slow on the 2nd visit as on the 1st; finance 2nd visit                                                                                                                    | low: today 102 / 500 ms and 74 / 391 ms                                                                                                                                   | –                                       | –                                                                       | click to content today                                                                                      | closed                                                                         |
| 20  | `e2e/perf/clickProbe.ts` counts pending requests below zero with cursors (FEEL open point 6)                                                                                          | none (tooling)                                                                                                                                                            | XS                                      | none                                                                    | FEEL                                                                                                        | with the next change of the probe                                              |

No separate collection of theories from an earlier chat was found in the notes repository, in branches or in pull requests; this list replaces it.

## Done 2026-12-08 (ranks 2 and 8)

Before = `f6c18af32`, after = this change; headless Chromium, seeded `medium`, median (min–max) in ms; start: `FEEL_ONLY=start npm run measure:feel:ab`, alternating runs.

Start path (`npm run check:bundle`, production build):

|        | critical requests | critical gzip | precache              |
| ------ | ----------------- | ------------- | --------------------- |
| before | 185               | 960.1 KB      | 788 files / 8059.1 KB |
| after  | 107               | 737.0 KB      | 782 files / 8046.5 KB |

Back inside the budget (109 requests, 747 KB) without re-baselining. `web/scripts/lib/chunkGroups.ts` holds the chunk groups; its test pins that `legacyRoutes.tsx` stays out of the settings group.

Start:

| Series                                                 | Build  | First frame   | Grid built       | Settled          | Task             |
| ------------------------------------------------------ | ------ | ------------- | ---------------- | ---------------- | ---------------- |
| CPU 1×, 15 rounds                                      | before | 100 (76–120)  | 1394 (1067–1609) | 2152 (1628–2462) | 923 (642–1195)   |
|                                                        | after  | 98 (73–140)   | 1370 (1037–1719) | 1957 (1626–2424) | 927 (493–1172)   |
| CPU 4×, 15 rounds                                      | before | 326 (187–410) | 4941 (3641–5649) | 8347 (6402–9990) | 4407 (2524–6442) |
|                                                        | after  | 208 (159–369) | 4981 (4429–5464) | 8364 (6979–9543) | 4816 (3364–6412) |
| CPU 1× + 5 ms per request (`FEEL_LATENCY=5`), 7 rounds | before | 86 (77–113)   | 1396 (1147–1653) | 1931 (1719–2326) | 833 (677–973)    |
|                                                        | after  | 81 (70–91)    | 1161 (1059–1335) | 1759 (1586–1992) | 855 (579–1012)   |

Reading: in the lab the start itself hardly moves unthrottled (settled −9 %), at 4× only the first frame is earlier (−36 %); grid built and task time are within the spread (task +9 % at 4×, probably the idle preloads starting earlier). With 5 ms added per request, the closest the lab gets to Tauri's asset protocol, the grid is built 17 % earlier. Whether the real window gains more is for the measuring mode to show. The start's main cost stays the overview's build-up and its about 300 widget files (rank 3).

Library, first click (first / done):

|            | 1st visit before → after | 2nd visit before → after |
| ---------- | ------------------------ | ------------------------ |
| desktop 1× | 335/335 → 42/42          | 33/33 → 35/35            |
| desktop 4× | 488/488 → 229/229        | 188/296 → 200/336        |
| phone 1×   | 330/330 → 39/39          | 31/31 → 31/31            |
| phone 4×   | 454/454 → 290/290        | 158/181 → 133/141        |

`ModuleLibrary`, `ToolLibrary`, `LibraryDetail` and `ModelsHub` are preloaded when idle (`web/src/router.tsx`); all four are in the precache.

## Done 2026-12-09 (rank 15)

The bundle budget blocks pull requests.

- Blocks: on pull requests, CI job "Web static" runs `node scripts/check-bundle.mjs --enforce` on the production build; on push to develop/main, nightly and dispatch the same job only warns. Critical path (`criticalRequests`, `criticalGzip`) over `web/scripts/bundle-budget.json` (+5 %) fails. Precache numbers stay a warning; `npm run check` and `npm run check:bundle` still only warn.
- Intended increase: `npm run check:bundle -- --baseline --reason "<why>"`, commit and push the JSON, add PR label `bundle-budget`. Raising without the label or without a new `reason` fails; the label never passes an over-budget build; lowering needs neither. Labels are read live; labelling starts no run, so if the label came after the push, re-run the job "Web static" (no empty push).
- Leak proof: the state before #1418, as measured at `4b9e04fcc`, fails with exit 1: critical gzip 960.3 KB over the limit 746.8 KB (+28.6 %), critical requests 185 over 109 (+69.7 %).
- Spread: over the 19 ordinary merges #1408–#1430 (without #1418) the file count never changed; gzip moved by a median of 155 B, at most +2115 B (#1411), net +3.9 KB; three builds of one commit were byte-identical.
- The E2E build (`--mode e2e`) is 18.6–19.6 KB gzip larger on the critical path than production, so CI no longer measures it.
- Re-baselined: 107 files, 737.7 KB gzip, limits 112 files / 774.5 KB.

## Done 2026-12-22 (reads in one go)

`repo.active().toArray()` (about 600 callers) was a Dexie collection with a filter, and Dexie reads such a collection
with a cursor: one round trip to the database per row. `core/db/live.ts` asks for all rows at once (`getAll`) and drops
the tombstones afterwards; `checkDb` reads one row of all 73 tables in one transaction instead of 73.

`xl` data (34 000 rows), desktop, CPU 1×, unminified seeded build, three starts each, time until the last database read
is answered:

|                                       | before               | after                |
| ------------------------------------- | -------------------- | -------------------- |
| Start on the overview                 | 6.14 / 5.89 / 5.89 s | 2.96 / 3.13 / 3.13 s |
| Start on finance                      | 6.56 / 6.78 / 6.66 s | 2.94 / 2.75 / 3.07 s |
| Rows read, overview / finance         | 170 431 / 230 873    | 97 848 / 78 898      |
| Sum of long tasks, overview / finance | 0.73 / 0.88 s        | 0.95 / 1.01 s        |

The long tasks grow a little: rows arrive in one block, and Dexie's live-query cache clones each result.

`medium` data, `feel-ab` start, 3 rounds: settled 2716 (2303–2992) → 2306 (1915–2316) ms, script 450 → 325 ms.
The health check alone, raw IndexedDB, 73 stores, median of 9: 32 → 3 ms at 1×, 83 → 8 ms at 4×; the first render waits
for it (rank 5).

Follow-up the same day: "does this module hold entries?" (`moduleHasEntries`, asked twice at every start) stops at the
first live row instead of counting the whole table. Tried and discarded: all widget files of `src/modules/*/widgets` in
one chunk (rank 3): settled 1872 → 1887 ms (7 rounds), with `FEEL_LATENCY=5` 2002 → 1971 ms (5 rounds), both noise.

## Packages (one chat each)

Each block is a ready prompt. Common part for all: `Repo schweizer-taschenmesser, own branch from develop, PR into develop, do not merge. Read docs/perf/README.md (ranked list) first. Before/after with npm run measure:feel:ab (15 alternating runs, CPU 1× and 4×) in the PR.`

**R, `perf/real-window-readout`** (rank 1): Input: the pasted text(s) of the measuring mode from the maintainer's PC. Compare with the lab state in docs/perf/README.md: which category drops frames, are there dropped frames without a long animation frame (paint, raster, GPU), how many resize events does a maximise send, how long do modules take against the lab, how many files load at start. Re-rank the list, name the next package, change no code.

**A, `perf/start-widget-files`** (rank 3): About 300 lazy widget files are fetched before the overview grid is built. Find out which widgets the default overview needs, load their code in one or a few chunks and start fetching it in parallel with the boot instead of after the first render. Agree the split with the chat that owns web/src/home first. Target: grid built at least 25 % earlier at 1× and 4×; `check:bundle` budget stays ok.

**B, `perf/start-one-chunk`** (ranks 4, 7): Prototype patch `chunks-prototype.patch` in the notes repository (notes/claude-perf-feel-measure): one chunk group for the static import closure of each HTML entry (8 requests instead of 189, 718 KB gzip). Check module evaluation order, run the whole e2e set, measure the start with 15 alternating runs and with `FEEL_LATENCY=5`; decide with the real-window numbers of package R. Also trim Vite's preload helper (`build.modulePreload.resolveDependencies`) if it still shows in the profile.

**C, `perf/boot-first-frame`** (ranks 5, 6): Shorten the time before the first render: `checkDb` in one read transaction or after the first frame without weakening the safe-mode gate (read web/src/main.tsx and core/db/health.ts, keep every test of the health check green); show the Tauri window when the page has painted or give it the theme's background colour natively (web/src-tauri/src/lib.rs). Measure first frame with the measuring mode's reload start too.

**D, `docs/page-arrival-decision`** (rank 9): Decision PR, no behaviour change before the maintainer answers: record a short video or frame series of a module switch with the 120 ms crossfade, with 60 ms ease-out and without, and of the first-read hold; propose one option with its effect on layout shift guards and on the calm look (FOCUS-GUIDELINES).

**E, `test/perf-feel-large-data`** (rank 10): Run the feel and click measurements with the large seed (33 000 rows, see DATA-BASELINE) at CPU 1× and add the table to docs/perf/README.md; name every scenario that is more than 1.5 times slower than with `medium` and its cause (CPU profile).

**F, `perf/planner-first-visit`** (rank 11): First visit of the planner: 370 ms unthrottled, 1957 ms at 4× until quiet. Profile with `CLICK_PROFILE=fn` on an unminified build, fix the largest cause, lower the guard ceiling if one exists.

**G, `perf/typing-finance-palette`** (ranks 12, 13): Typing: the finance bookings search renders 69 components per character (135–166 ms at 4×), the command palette 28. Keep the input itself synchronous and defer the list (`useDeferredValue` or memoised rows); measure with `FEEL_ONLY=type`. Target: p95 under 50 ms per character at 4× in both.
