# PC optimieren – what "Dieser PC" can do today, and why it feels like little

Brief (maintainer, 2026-11-29): "PC optimieren hat nicht genug zum wirklichen Optimieren." The PC is used for work and for gaming. Design round only, no product code. Catalogue: [CATALOG](CATALOG.md); rights: [DECISION-RIGHTS](DECISION-RIGHTS.md).

## What exists (code inventory, 2026-11-29)

Module "Dieser PC" (`disk`), six tabs (`web/src/modules/disk/routes/DrivesPage.tsx:28`, labels `web/src/strings.ts` `disk.tabs`):

| Tab | Does | Changes something? |
| --- | --- | --- |
| Laufwerke | drive cards, scan (treemap, filters, duplicates, Steam games), health (`IOCTL_STORAGE_PREDICT_FAILURE`, temperature), TRIM state under "Details" | deletes only via node ids → plan → `guard.rs` → recycle bin |
| Aufräumen | four categories: user temp (≥ 7 days), browser caches (Chrome, Edge, Brave, Firefox; not while running), crash reports, old downloads (≥ 90 days, never preselected); "Macht Windows selbst": recycle bin, storage settings | same delete path |
| Autostart | HKCU Run + startup folder switchable (`StartupApproved`, as Task Manager does); HKLM Run read-only with a jump to `ms-settings:startupapps`; no startup cost, only a pointer to Task Manager | one 12-byte value per entry |
| Windows-Einstellungen | 8 settings: animations, window contents while dragging, pointer sonar, file extensions, hidden files, advertising ID, app-launch tracking, power plan; "Alle zurücksetzen", "Computerschutz öffnen" | SPI / `SHGetSetSettings` / two HKCU values / `PowerSetActiveScheme` |
| System | CPU, RAM, GPU + driver, displays with Hz, SMBIOS, processes, Task Manager button; CPU temperature "nur mit Administratorrechten oder Zusatztreibern" | no |
| Verlauf | journal with "Rückgängig" | undo only |

Foundation that holds (`web/src-tauri/crates/pc-tune`): one journal (`<app local data>/pc-care/journal.json`, 300 entries, `originals` never trimmed, written before the change, atomic), a registry seam that writes only the four listed places below `HKCU\Software` (`reg.rs` `WRITABLE`), undo refused when Windows changed the value since, undo values ≤ 64 bytes (PC2). Nine Tauri commands in `src/optimize.rs`. Tests per change kind ("change → undo = original", e.g. `tweaks.rs` `a_flag_and_the_power_plan_are_switched_and_taken_back`, `startup.rs` `off_on_and_undo_restore_exactly_what_was_there`). Security review B6: closed catalogue, HKCU only, no elevation, `guard.rs` unchanged.

Existing reads worth reusing: `system-info` `gaming.rs` (full-screen / D3D state, feeds "Zock-Modus"), `gpu.rs` (adapter, driver version), `health.rs` (battery wear, unexpected shutdowns, shown in Gerätestatus). Tools exist that no UI calls yet: `powerSettings` (`ms-settings:powersleep`), `diskCleanup` (`cleanmgr.exe`).

## Why it feels like little (critique)

1. **Sorted by mechanism, not by goal.** The tabs answer "which Windows API" (Autostart, Windows-Einstellungen), not "what do I want" (faster start, smoother game, longer battery). Nothing says where to begin; there is no "Optimieren" anywhere in the UI.
2. **The catalogue is mostly comfort, not speed.** Of the eight settings only the power plan changes performance; animations and window dragging have no speed effect expected on current GPUs (no measurement found, [CATALOG](CATALOG.md) C6). File extensions, hidden files and pointer sonar are useful, but not optimising.
3. **Nothing for gaming.** Game Mode, background recording (Game DVR), per-app GPU choice, refresh rate below what the monitor can, windowed-game optimisation, "do not disturb while gaming" – all per-user settings Windows offers – are absent. Game Mode was rejected only because the value name was not documented.
4. **Autostart without a price tag.** The list shows on/off but not which entry costs start time; the user has to open Task Manager to decide. Machine-wide entries (often vendor updaters, the heaviest ones) are read-only without guidance.
5. **No proof.** There is no before/after: the user cannot see that a change did anything. That invites placebo thinking – the opposite of the round's first rule.
6. **One-by-one only.** Every setting is its own decision; "make it ready for gaming" takes ten clicks in two tabs and knowledge of what belongs together.
7. **What Windows does itself is hidden.** Storage Sense, background apps, notifications and focus, driver and update state: mostly a jump would be enough, but there is no jump.

What is right and stays: the journal, the closed list, the honest texts ("Nötig ist das nicht", no speed promise), "Macht Windows selbst", the delete path. The round adds measures and a goal-shaped entry; it does not loosen a rule.

## Stimulus budget

Today six tabs. Proposal (mockups): "Autostart" and "Windows-Einstellungen" merge into one tab **"Optimieren"** (profiles on top, measures grouped by goal, autostart as one group), so the tab count drops to five: Laufwerke · Aufräumen · Optimieren · System · Verlauf (FOCUS checklist 9: what goes – two tabs become one).

## What the app can measure itself

Before/after comes from what is already there; nothing new is stored, nothing leaves the device, nothing runs at start or on a schedule. Details: [CATALOG](CATALOG.md) "Measuring".

| Figure | How, without admin |
| --- | --- |
| Autostart entries on, before/now | "before" from the journal's values from before; "now" from the list |
| Power plan before/now | journal `originals` |
| Free space on the system drive | the drive card; "before" only while the app runs (session memory) |
| Time to a usable desktop | needs admin (event 100) – not shown under way a, said in one line |

Memory in use and process counts are deliberately not shown: they are noisy (Nemo's own web view, standby cache, updates), and "lower" does not mean "faster" – the reading RAM boosters sell.
