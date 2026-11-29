# PC optimieren – concept (binding)

Maintainer's answer to the stop (2026-11-29, "ok"): rights **way a plus c's guided steps** for the admin rows; order of groups **1 → 2 → 3**; profiles **yes, "Spielen" only** ("Akku" on a laptop with a power-saving plan). Words: [COPY](COPY.md) (key in `code`). Accessibility: [A11Y](A11Y.md). Packages: [PACKAGES](PACKAGES.md). Row ids: [CATALOG](CATALOG.md). Mockups: `mockups/p2-*`.

## 1. Boundaries (every package)

- Rule [rules/disk-pc-care.md](../../rules/disk-pc-care.md) unchanged: no elevation, `reg.exe`, PowerShell, services, drivers or policies; registry writes only through the `Registry` seam at `WRITABLE`; documented APIs otherwise; nothing at start or on a schedule; `guard.rs` and the delete path untouched (`git diff origin/develop -- '**/guard.rs'` empty in every PR).
- **No free input:** every command takes an id from a closed list (tweak id, `Tool` variant, startup entry id that came from Nemo's own list). No path, key, value name, command or URI crosses from the web view.
- **One journal:** every write is one `Journal::change` with the value from before; "Rückgängig", "Profil zurücknehmen" and "Alle zurücksetzen" replay it; no journal version change in this round.
- **Reads:** once when the tab opens and on "Nachsehen"; no timer, no polling, nothing stored (only the journal is a file). A read of a value Microsoft does not document (`3rd`) shows nothing until its row is on the compiled list `VERIFIED_READS` (empty at first; one line per row after its hand test passes on Windows 10 and 11, MANUAL-TESTS id). Until then the row shows `opt.state.cannotCheck`.
- **Linux/macOS:** the tab shows `opt.onlyWindows`; commands answer `unsupported`.
- **Managed PC:** a value set by policy (the read sees a `Policies` key for it, or Windows reports the setting as locked) shows `opt.state.managed` and offers no write.
- **Second account:** everything is per user except the power plan; the preview and the row say `opt.power.allAccounts`.

## 2. The tab "Optimieren" (package 1)

Route `/disk?tab=optimize`; tabs Laufwerke · Aufräumen · **Optimieren** · System · Verlauf. Old links `?tab=startup` and `?tab=tweaks` open "Optimieren" at the matching group (`#start`, `#ruhiger`). Sections in this order, each a `ListSurface` with a small header:

1. **Befund** (`opt.befund.*`): at most 4 lines, in this order, each only when it applies:
   - A1 `opt.befund.autostart(n)` when ≥ 1 user entry is on → primary button `opt.befund.autostartAction` (scrolls to and opens the autostart block).
   - F1 `opt.befund.driveFull(drive, pct)` when the **system** drive is ≥ 85 % full → `opt.befund.driveAction` (tab Aufräumen).
   - D1 `opt.befund.refresh(now, max)` when the primary display's current rate < the highest rate offered at the current resolution (`EnumDisplaySettingsW` over all modes, same `DEVMODE` width/height) → `opt.befund.refreshAction` (jump, `Tool::DisplayAdvanced`).
   - P1 `opt.befund.saver` when the active plan is the power-saver plan GUID `a1841308-3541-4fab-bc81-f71556f20b4a` **and** the PC has no battery → `opt.befund.saverAction` (W: Balanced `381b4222-…`, only if listed).
   - The first line's button is the primary button; all others secondary.
   - Closing line `opt.befund.fine(list)` names what was checked and is fine (from the same reads); with no line at all: `opt.befund.allFine`.
   - Header meta `opt.befund.readAt(time)` and link `opt.check` ("Nachsehen").
   - The section can be folded; the folded state is device-local (`_meta`, never synced) – FOCUS item 2.
2. **Profile** (package 2): the card "Spielen" (§4); "Akku" only on a PC with a battery and a listed power-saver plan.
3. **Seit deiner ersten Änderung** (`opt.since.*`): rows only for what the journal knows: autostart entries on (count before = now + entries Nemo switched off and not taken back − entries Nemo switched on), the power plan (`originals` vs active). Hidden while the journal has no open entry. Starts folded after the first visit. Footer `opt.since.noBoot`.
4. **Alle Maßnahmen**: groups `#start`, `#spielen` (pkg 2), `#energie`, `#ruhiger`, `#windows` (pkg 3), `#ansehen` (pkg 3). Each row: title, `Bringt:`, `Kostet:`, chip `Für: …` (`opt.row.<id>.*`), state, one control. Footer: "Alle zurücksetzen" (today's `disk.tweaks.resetAll`, scope unchanged: the settings, not autostart entries) with `opt.resetHint`, which says so.

Package 1 moves today's content: autostart list (collapsible block in `#start`, closed by default, today's `StartupTab` inside), the eight settings (P1 in `#energie`; animations, dragging, pointer sonar, file extensions, hidden files, advertising ID, app-launch tracking in `#ruhiger`). The tabs "Autostart" and "Windows-Einstellungen" and their routes go; e2e specs `disk-startup.spec.ts`, `disk-tweaks.spec.ts` move to the new tab.

## 3. Measures, exactly

| Row | Pkg | Change (closed list) | Journal entry | Way back | Preview / row text |
| --- | --- | --- | --- | --- | --- |
| A1 | 1 | today: `StartupApproved` 12 bytes | `Startup`, today | today | `opt.row.autostart.*` |
| P1 | 1 | today: `PowerSetActiveScheme` among listed plans | `Tweak powerPlan`, today | today; profile button = undo of this entry | `opt.row.plan.*`, `opt.power.allAccounts` |
| D1 | 1 | read only: current vs highest rate | – | – | `opt.row.refresh.*`; state `opt.state.hz(now,max)` |
| F1 | 1 | read only (drive card data) | – | – | Befund only |
| G7 | 2 | `SPI_GETMOUSE` / `SPI_SETMOUSE` (`[threshold1, threshold2, acceleration]`): off = `[0,0,0]`, on = Windows' default `[6,10,1]` if no value from before | `Tweak pointerPrecision`, `Undo::Other{what:"spi:mouse", previous:"t1,t2,acc", written}`; parser accepts exactly three integers 0–20 (thresholds) and 0–2 (acceleration), anything else refused before any write (PC2 class) | journal | `opt.row.pointer.*`; not offered in a remote desktop session (as the other SPI flags) |
| G1 | 2 | read `3rd` (gated) | – | – | `opt.row.gameMode.*` |
| G2 | 2 | read `3rd` (gated) + jump `Tool::GamingCaptures` | – | Windows' switch | `opt.row.capture.*` |
| G3 | 2 | read `3rd` (gated) + jump `Tool::GraphicsSettings` | – | Windows' switch | `opt.row.windowed.*` |
| G8 | 2 | jump `Tool::Notifications` only | – | Windows' switch | `opt.row.dnd.*`, state `opt.state.cannotCheck` |
| P2 | 2 | jump `Tool::PowerSettings` (exists) | – | Windows | used only as the profile fallback |
| A3 | 3 | read HKLM `Run`/`Run32` + HKLM `StartupApproved` (today) → guided card | – | Windows | `opt.guide.machine.*` |
| A5, G4, G5, F4, C3, C4, C5, C7, R2 | 3 | jump only (`Tool` variants below) | – | Windows | `opt.row.<id>.*` |
| G6 | 3 | read `3rd` (gated): memory integrity on/off | – | – | `opt.row.vbs.*`, never a button to turn it off |
| D2 | 3 | read SMBIOS type 17 configured (0x20) and rated (0x15) separately; gated like a `3rd` read | – | – | equal = `opt.state.unknown`; lower = `opt.row.ram.slower(now, rated)` |
| R1 | 3 | driver date from the same class key `gpu.rs` reads (`DriverDate`) | – | – | `opt.row.driver.text(version, date)` |
| R4 | 3 | one PDH read of `% Processor Performance` on "Nachsehen" | – | – | `opt.row.clock.*`, calm text, no colour |

New `Tool` variants (fixed `ms-settings:` URIs, opened by full path as today; the test `every_tool_is_a_fixed_windows_program_without_a_shell` extends to them): `DisplayAdvanced` (`ms-settings:display-advanced`), `GraphicsSettings` (`ms-settings:display-advancedgraphics`), `GamingCaptures` (`ms-settings:gaming-gamedvr`), `GameMode` (`ms-settings:gaming-gamemode`), `Notifications` (`ms-settings:notifications`), `AppsFeatures` (`ms-settings:appsfeatures`), `PrivacyGeneral` (`ms-settings:privacy-general`), `PrivacyDiagnostics` (`ms-settings:privacy-feedback`), `WindowsUpdate` (`ms-settings:windowsupdate`), `DeviceSecurity` (`windowsdefender://devicesecurity/`, check in package 3; else drop the jump). Each URI is checked on Windows 10 and 11 in its package (MANUAL-TESTS).

## 4. Profile "Spielen" (package 2)

- Card: `opt.profile.play.*`; meta `opt.profile.counts(changes, hints)`; button "Vorschau".
- Preview (dialog ≤ 560 px, phone: bottom sheet): group `opt.preview.nemo` – P1 to the plan named "Höchstleistung" (GUID `8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c`) if listed, checkbox on, `from → to`, `opt.power.allAccounts`; group `opt.preview.windows` – numbered G2, G3, G8 with "Öffnen" and the state (`opt.state.*`); group `opt.preview.fine` – what already fits (G1 on, plan already high). Primary `opt.preview.apply(n)`; with nothing to change the primary is `opt.preview.done`.
- **Fallback:** no "Höchstleistung" plan listed → the Nemo group becomes one line `opt.preview.noHighPlan` with "Öffnen" (`Tool::PowerSettings`).
- Applying = one `Journal::change` of P1 with the label `profile:play` (an extra optional field `label` on the entry, serde default; no version change). Toast `opt.profile.applied(n)` with "Rückgängig".
- Card line after applying: `opt.profile.lastApplied(time)` + link `opt.profile.undo` ("Profil zurücknehmen") = undo of that entry, today's rules: if refused because changed in Windows → `opt.profile.undoStale`; because changed again in Nemo → `opt.profile.undoNewer`.
- Never part of it: G7, animations, autostart, VBS, anything `–` in the catalogue. Nothing switches by itself; no game detection.
- **Akku** (laptop, battery present, power-saver plan listed): P1 → power saver; Windows steps A5, G2. Same mechanics, label `profile:battery`.

## 5. Guided steps (package 3)

Card pattern (`p2-guided`): title, lead, numbered steps (≤ 3), primary "In Windows öffnen", secondary "Nachsehen" (re-reads only this row), result line. Used for A3 (`opt.guide.machine.*`, list of machine entries with on/off from today's read) and G5 (`opt.guide.gpuSched.*`, read of its state only if gated-verified, else steps without result). No step text says "Administrator" without saying Windows asks itself.

## 6. Verlauf

Today's tab; a profile entry shows `opt.journal.profile(name)` and the line `from → to`, button "Profil zurücknehmen"; G7 entries `opt.journal.pointer(on)`. Stale entries keep today's text.

## 7. Edge cases

| Case | Behaviour |
| --- | --- |
| Laptop | Befund P1 line not shown on battery-powered PCs (a saver plan can be intended); "Akku" profile shown; P1 row `Für` text mentions battery |
| Desktop without plans beyond Balanced (Modern Standby) | P1 row hidden as today (one plan); profile shows the fallback |
| Remote desktop session | SPI rows (incl. G7) hidden as today |
| Several displays | D1 checks the primary display only; row text names "Hauptbildschirm" |
| Read fails / not verified | `opt.state.cannotCheck`; never "aus" |
| Policy-managed value | `opt.state.managed`, no write, no jump label change |
| Journal unreadable | today's behaviour (no change offered) |
| Windows 10 | G3 and G8 rows hidden where the page does not exist (jump check fails at build-time list per build number ≥ 22000 for G3/G8) |
