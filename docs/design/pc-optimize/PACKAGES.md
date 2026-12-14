# PC optimieren – packages

Concept: [CONCEPT](CONCEPT.md). Words: [COPY](COPY.md). Accessibility: [A11Y](A11Y.md). Screenshots are in the PRs below.

## Order and state

| # | Package | PR | State |
| --- | --- | --- | --- |
| 1 | Tab "Optimieren", Befund, since, display read | SGNemo/schweizer-taschenmesser#1192 | merged |
| 2 | Gaming and power, pointer precision, profile "Spielen" (+ "Akku") | SGNemo/schweizer-taschenmesser#1195 | merged |
| 3 | "Macht Windows selbst" (guided steps) and "Nur zum Ansehen" | SGNemo/schweizer-taschenmesser#1205 | merged |
| M | Verified reads from the hand tests | `feat/pc-optimize-verified-reads` | waits on the maintainer's hand tests PO-2-1 and PO-3-2 |

## Remaining – package M (only after the hand tests)

The decisions and the clean-up are done; the STATUS line says "Handtests offen" (SGNemo/schweizer-taschenmesser#1208). Clicks "bereit zum Spielen" (FOCUS 8) were counted in SGNemo/schweizer-taschenmesser#1195: about 18 before, about 8 after. What is left needs results from a real Windows PC, which no chat can produce:

1. The maintainer reports which rows of PO-2-1 (`gameMode`, `capture`, `windowed`) and PO-3-2 (`gpuScheduling`, `storageSense`, `memoryIntegrity`, `ramSpeed`) passed on Windows 10 **and** 11 (`docs/MANUAL-TESTS.md`).
2. Only those ids go into `VERIFIED_READS` in `web/src-tauri/crates/pc-tune/src/reads.rs`, one line each with the test id in a comment, one test each. Nothing else changes in product code.
3. Change note in `.changes/` (de + en: which states are now shown); then a `docs(status)` PR moves the round to "Abgeschlossene Runden".

```
Routing: Claude Code · PC optimieren M – geprüfte Lesewerte freischalten · Opus
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text

Unbeaufsichtigt bis zum PR. Branch feat/pc-optimize-verified-reads von frischem develop.
Bestandene Handtests (von Sven): <hier die Ids eintragen, z. B. gameMode, capture>.
Spezifikation: docs/design/pc-optimize/PACKAGES.md "Remaining – package M", CONCEPT §1 (Reads), docs/rules/disk-pc-care.md.
Pflicht: VERIFIED_READS nur um die genannten Ids (Test-Id im Kommentar, ein Test je Id); den Pin `VERIFIED_READS.is_empty()` in reads.rs durch die genaue Liste ersetzen; im Kommentar von GuidedCard.tsx den Verweis auf das gelöschte Mockup durch „CONCEPT §5“ ersetzen; sonst kein Produktcode; Änderungsnotiz de + en; Absatz unter „As built“. Trifft eine Zeile nur mit einem anderen Wert als dem in reads.rs (z. B. capture: GameDVR_Enabled statt AppCaptureEnabled): nicht freischalten, im PR-Text und in den Notizen nennen (eigenes Paket).
Nicht in diesem Paket: neue Lesewerte, Schreibpfade, Texte außer der Notiz.
Abnahme: cargo test -p taschenmesser-pc-tune -p taschenmesser-system-info, npm test, npm run e2e (disk-optimize), check:docs grün; guard.rs unverändert laut git diff.
Skills: review loop, file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

## As built

(each package adds one paragraph: PR link, what differs from CONCEPT and why, hand tests listed)

- **1 (`feat/pc-optimize-tab`):** as handed off, with these differences: the battery flag is its own read `disk_has_battery` (`Option<bool>` from `GetSystemPowerStatus`; P1 only on `Some(false)`, unknown shows neither line nor "passt"); `Tool::min_build` is 10240 for every tool except `StartupApps` (17134); the "Alle Maßnahmen" heading and the sr-only first column of the since table use two keys COPY lacks (`opt.measures.title`, `opt.since.what`); the axe runs (light/dark, 1920 and Pixel 7) live in `e2e/disk-optimize.spec.ts`, since `a11y.spec.ts` lists no desktop-only page. Hand tests PO-1-1..3.
- **2 (`feat/pc-optimize-gaming`):** as handed off, with these differences: capture reads `Software\Microsoft\Windows\CurrentVersion\GameDVR` `AppCaptureEnabled` (the per-user Game Bar capture switch below `HKCU\Software`; `System\GameConfigStore` `GameDVR_Enabled` is a copy Windows does not always keep in step – PO-2-1 compares both and `HistoricalCaptureEnabled`), its policy pair is `HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR` `AllowGameDVR`; `set_as` takes a profile only for the power plan and only to that profile's plan (else `bad-target`); an unknown `profile` in the journal file reads as none, so the file is never set aside for it (the command argument still refuses it); G7 "on" writes the triple from before the first change when it had acceleration on, else `6,10,1`; key collisions with COPY: `opt.preview.fine` stays "Schon so", the items are `opt.preview.fineItem.*`; `opt.profile.play.desc(steps)` takes the list of available steps from the new `opt.profile.play.step.*` (COPY's "(nur die auf diesem Windows verfügbaren)" as behaviour); the unverified Game Mode is a fourth Windows step, so the card says "1 Änderung · 4 Hinweise"; shared `Dialog` gained `describedBy`/`focusTitle`, `Button` a `ref`; the fake's plan names live in `core/platform/fakePlans.ts` (allow-listed literal data). Not done: the package-1 follow-up "drop the Aktiv: line" (the state line sits outside the select's local choice and seven e2e checks read it – not trivial). Hand tests PO-2-1..4.
- **3 (`feat/pc-optimize-windows`):** as handed off, with these differences: `Tool::DeviceSecurity` is dropped until a row uses it (G6 has no control at all, test), so the tool test's prefix check has no exception; the other new tools are on the first Windows 10 (10240). Gated reads: `gpuScheduling` (HKLM `SYSTEM\CurrentControlSet\Control\GraphicsDrivers` `HwSchMode` 2/1), `storageSense` (HKCU `…\StorageSense\Parameters\StoragePolicy` `01`, policy `AllowStorageSenseGlobal`), `memoryIntegrity` (HKLM `…\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity` `Enabled`, policy `HypervisorEnforcedCodeIntegrity`); `ramSpeed` is `pc_tune::reads::RAM_SPEED`, checked in `disk_opt_ram_speed` before the SMBIOS read, and D2 says nothing below SMBIOS 3.1.1 (speeds were MHz). New read commands `disk_opt_ram_speed`, `disk_opt_driver`, `disk_opt_clock` (no arguments); the PDH read lives in `system-info/src/clock.rs` (feature `Win32_System_Performance`, `PDH_FMT_NOCAP100`, Cargo.lock unchanged) and runs on the async command's thread. `RamModule.configured_mts`/`rated_mts` and `Gpu.driver_date` are `serde(skip)`, so the device page's data is unchanged. The G5 card shows from build 19041 (Windows 10 2004). After council round 1: the note of `#windows` makes no "checks afterwards" promise; unverified rows show no state, G6 and D2 are hidden until verified; `#ansehen` starts folded; A3 lists the machine entries (on/off from `disk.startup.on`/`off`) from the start, the result line comes after "Nachsehen", which re-reads only `disk_startup_list`; every row's and card's "Nachsehen" is named `opt.checkLabel(title)` (new key), the Befund's stays plain; "Alle zurücksetzen" and the restore-point line sit after `#ansehen` (passed into `TweakGroups` as `after`, so the focus targets stay). `WRITABLE` is pinned by a test. Hand tests PO-3-1..3.
