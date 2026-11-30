# Hand-off 01 – the tab "Optimieren", Befund, since, today's content moved in

Mockup `p2-optimize` (sections `befund`, `vergleich`, `liste` without the groups Spielen/Windows/Ansehen). CONCEPT §2, §3 rows A1, P1, D1, F1.

## Build

1. **Tabs:** `TABS = ['drives', 'tidy', 'optimize', 'system', 'history']`; `?tab=startup` → `optimize#start` (block open), `?tab=tweaks` → `optimize#ruhiger`. Label `disk.tabs.optimize`; drop `disk.tabs.startup`/`tweaks` keys only after no reference remains (`check:i18n`).
2. **Befund** (`Befund.tsx` + `logic/optimize.ts` `befundLines(input)`): input = startup list, drive list (`DriveInfo.isSystem`, fill, SSD or not), `displayModes`, active plan + plan list + `hasBattery`. Focus after "Ansehen"/"Aufräumen öffnen" per A11Y. Rules and order exactly CONCEPT §2.1; at most 4 lines; first action primary. Unit tests: each line on/off at its threshold (84 %/85 %; 60/60, 60/144; saver with/without battery; saver not listed → no line), order, `fine` list, all-fine text.
3. **New read** `disk_display_modes` (system-info): for the primary display, current `dmDisplayFrequency` and the highest frequency among `EnumDisplaySettingsW(…, i)` modes with the current width/height; returns `{ nowHz, maxHz }` or `null`. No device name, no other display data leaves Rust. Command in `COMMANDS` + capability. Rust test of the selection on a fixed mode list.
4. **Battery flag:** reuse `system-info` battery read (already in `health.rs`/device module) – a bool only.
5. **Since** (`Since.tsx`, `logic/optimize.ts` `sinceRows(history, startup, tweaks)`): autostart before/now; plan from a new field `TweakState.original` (only for `powerPlan`: the plan id from `originals`, and only if that plan is listed; `null` otherwise) vs active; hidden without an open entry; folded state device-local (boolean in `_meta`; test: the optimize `_meta` keys hold booleans only – no PC value, read or count). Unit tests incl. entries taken back and stale ones; a Rust test that no other `Undo` content reaches any view.
6. **Measures:** each group header a disclosure (open on the first visit, then remembered device-local); groups `#start` (autostart block: today's `StartupTab` content as a disclosure, closed), `#energie` (P1 row: today's plan control with Bringt/Kostet/Für), `#ruhiger` (today's seven settings with their existing texts + `opt.label.forRow.*`). Footer "Alle zurücksetzen" unchanged + `opt.resetHint`.
7. **Jump** `Tool::DisplayAdvanced` (`ms-settings:display-advanced`) in `tools.rs` + the `CareTool` union; the tool test compares arguments with an exact literal list. Add `min_build` per `Tool` and the command `disk_care_tools` (codes available on this build) now, so package 2 only adds rows.
8. Remove `StartupTab`/`TweaksTab` as tabs (their inner components may stay as sections); e2e `disk-optimize.spec.ts` covers: tab opens, old links redirect, Befund line → autostart block opens, plan change → toast → undo, fake data from `fakeDisk.ts`.

## Not in this package

Profile, gaming rows, G7, guided steps, read-only group, any `3rd` read, `VERIFIED_READS`.

## Hand tests (MANUAL-TESTS)

PO-1-1 Befund on a desktop with a 144 Hz display set to 60 Hz; PO-1-2 jump opens advanced display on Windows 10 and 11; PO-1-3 saver plan line on a desktop, absent on a laptop.
