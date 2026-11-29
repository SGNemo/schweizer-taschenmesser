# Hand-off 03 – "Macht Windows selbst" (guided steps) and "Nur zum Ansehen"

Mockups `p2-optimize` (groups Windows, Ansehen), `p2-guided` (steps, checking, done). CONCEPT §3 rows A3, A5, G4, G5, F4, C3–C5, C7, R2, G6, D2, R1, R4; §5.

## Build

1. **Guided card** (`GuidedCard.tsx`): props `title`, `lead`, `steps` (≤ 3), `tool`, `onCheck?`, `result`; states idle / checking / done (mockup). "Nachsehen" re-reads only its row and is absent without `onCheck`; "In Windows öffnen" is secondary inside "Alle Maßnahmen".
2. **A3 machine autostart:** data from today's `disk_startup_list` (machine scope, read only) – no new read. Result line `opt.guide.machine.result(on, n)`; list of names with on/off words. Jump `Tool::StartupApps` (exists).
3. **G5 GPU scheduling:** guided card with `opt.guide.gpuSched.steps`; state only through a gated read `gpuScheduling` (new `READS` row, Machine hive, read only) – `NotChecked` and no "Nachsehen" until `gpuScheduling` is on `VERIFIED_READS`; after that "Nachsehen" plus a result line (`opt.state.on`/`off`). Its jump is `Tool::GraphicsSettings`; the Windows label in step 2 is checked in PO-3-1.
4. **Jumps:** `Tool::PrivacyGeneral`, `PrivacyDiagnostics`, `WindowsUpdate`, `DeviceSecurity` (drop if PO-3-1 fails) + `CareTool` union; the prefix check stays with the exact literal `windowsdefender://devicesecurity/` as its only exception – no `windowsdefender:` prefix. Rows and their tools in `#windows` with `opt.row.*`: A5, C7 `AppsFeatures`; G4 `GraphicsSettings`; F4 `StorageSettings` (state via gated read `storageSense`); C3 `PrivacyGeneral`; C4 `PrivacyDiagnostics`; C5 `Notifications`; R2 `WindowsUpdate`.
5. **Read-only group `#ansehen`:**
   - G6 gated read `memoryIntegrity` (new `READS` row, Machine hive) → `opt.row.vbs.text(on)`; no button that turns it off, ever (test asserts no control in the row).
   - D2: `system-info` `smbios.rs` keeps configured (0x20) and rated (0x15) apart in a new pair of optional fields (the existing folded `speed_mhz` stays for the device module); row shown only when `ramSpeed` is on `VERIFIED_READS` – the one id there without a `READS` row, a named exception in the test (checked in `src/optimize.rs` before calling `system-info`, no crate dependency); equal → `opt.row.ram.equal(now)`; lower → `opt.row.ram.slower`. Rust test on fixed SMBIOS bytes.
   - R1: driver date read next to `DriverVersion` in `crates/system-info/src/platform.rs` (`RegistryAdapter`, display class key), value `DriverDate` (`REG_SZ` `M-D-YYYY`), parsed by a pure function to `YYYY-MM-DD` (testable off Windows), shown via `core/i18n/format`; unparseable → `opt.row.driver.versionOnly(version)`.
   - R4: before the first click the row says `opt.row.clock.idle`; on "Nachsehen" only: open a PDH query for `\Processor Information(_Total)\% Processor Performance`, take two samples about 1 s apart on a worker thread, close the query – nothing stays open, no timer, no load; < 90 → `opt.row.clock.down`, else `normal`. Behind `cfg(windows)`; test of the threshold mapping only.
6. Tests: guided card states and live region (A11Y), no control in G6, D2 mapping, R1 parser (good, empty, garbage), jump list complete, e2e: guided "Nachsehen" shows the result from the fake.

## Not in this package

Any write; any change to `WRITABLE`; elevation of any kind; turning on a `VERIFIED_READS` entry without its hand test.

## Hand tests (MANUAL-TESTS)

PO-3-1 every new jump on Windows 10 and 11 (incl. `windowsdefender://devicesecurity/`); PO-3-2 gated reads `gpuScheduling`, `storageSense`, `memoryIntegrity`, `ramSpeed` against Windows' own pages; PO-3-3 machine autostart result after switching an entry in Windows with an admin account.
