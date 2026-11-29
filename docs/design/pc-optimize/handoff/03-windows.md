# Hand-off 03 – "Macht Windows selbst" (guided steps) and "Nur zum Ansehen"

Mockups `p2-optimize` (groups Windows, Ansehen), `p2-guided` (steps, checking, done). CONCEPT §3 rows A3, A5, G4, G5, F4, C3–C5, C7, R2, G6, D2, R1, R4; §5.

## Build

1. **Guided card** (`GuidedCard.tsx`): props `title`, `lead`, `steps` (≤ 3), `tool`, `onCheck`, `result`; states idle / checking / done (mockup). "Nachsehen" re-reads only its row.
2. **A3 machine autostart:** data from today's `disk_startup_list` (machine scope, read only) – no new read. Result line `opt.guide.machine.result(on, n)`; list of names with on/off words. Jump `Tool::StartupApps` (exists).
3. **G5 GPU scheduling:** guided card with steps; state only through a gated read `gpuScheduling` (HKLM, read only) – `NotChecked` until verified.
4. **Jumps:** `Tool::AppsFeatures`, `PrivacyGeneral`, `PrivacyDiagnostics`, `WindowsUpdate`, `DeviceSecurity` (drop if PO-3-1 fails) + `CareTool` union, tool test. Rows A5, G4, F4 (state via gated read `storageSense`), C3, C4, C5, C7, R2 in `#windows` with `opt.row.*`.
5. **Read-only group `#ansehen`:**
   - G6 gated read `memoryIntegrity` → `opt.row.vbs.text(on)`; no button that turns it off, ever (test asserts no control in the row).
   - D2: `system-info` `smbios.rs` keeps configured (0x20) and rated (0x15) apart in a new pair of optional fields (the existing folded `speed_mhz` stays for the device module); row shown only when `ramSpeed` is on `VERIFIED_READS`; equal → `opt.state.unknown`; lower → `opt.row.ram.slower`. Rust test on fixed SMBIOS bytes.
   - R1: driver date from the same class key `gpu.rs` reads (`DriverDate`, `REG_SZ` `M-D-YYYY`), parsed strictly to `YYYY-MM-DD`, shown via `core/i18n/format`; unparseable → row without date.
   - R4: one PDH query `\Processor Information(_Total)\% Processor Performance` on "Nachsehen" (no timer, no load); < 90 → `opt.row.clock.down`, else `normal`. Behind `cfg(windows)`; test of the threshold mapping only.
6. Tests: guided card states and live region (A11Y), no control in G6, D2 mapping, R1 parser (good, empty, garbage), jump list complete, e2e: guided "Nachsehen" shows the result from the fake.

## Not in this package

Any write; any change to `WRITABLE`; elevation of any kind; turning on a `VERIFIED_READS` entry without its hand test.

## Hand tests (MANUAL-TESTS)

PO-3-1 every new jump on Windows 10 and 11 (incl. `windowsdefender://devicesecurity/`); PO-3-2 gated reads `gpuScheduling`, `storageSense`, `memoryIntegrity`, `ramSpeed` against Windows' own pages; PO-3-3 machine autostart result after switching an entry in Windows with an admin account.
