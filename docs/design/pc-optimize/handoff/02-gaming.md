# Hand-off 02 – gaming and power, pointer precision, the profile

Mockups `p2-optimize` (group Spielen, profile card), `p2-preview` (dialog, fallback, toast), `p2-journal`. CONCEPT §3 rows G1–G3, G7, G8, P2; §4; §6.

## Build

1. **Gated reads (`3rd`)** in `pc-tune` (`reads.rs`, new): `gameMode`, `capture`, `windowed`, each returning `On | Off | Unknown | Managed` from a fixed key/value pair named only in Rust. `pub const VERIFIED_READS: &[&str] = &[];` – a read not in the list returns `NotChecked` without touching the registry. Command `disk_opt_reads` returns `{ id, state }[]` for the fixed ids; never a key or value. Tests: every id on the list maps to a pair below `HKCU\Software` or `HKCU\System` (read only), missing value → `Unknown`, unexpected type → `Unknown`, a value under a `Policies` path → `Managed`, unlisted id → `NotChecked`.
2. **G7 pointer precision:** new `Flag`-like mechanism `Mouse` in `tweaks.rs` with id `pointerPrecision`, code `spi:mouse`, three numbers (CONCEPT §3). Undo parser strict (three integers in range, else refused before any write). Tests: off → journal → undo = the exact triple; a tampered `previous` ("1,2", "99,0,0", "a,b,c", 65 bytes) is refused and nothing is written; hidden in a remote desktop session like the other SPI flags. Row in `#ruhiger` (not Spielen).
3. **Jumps:** `Tool::GraphicsSettings`, `GamingCaptures`, `GameMode`, `Notifications` (+ `CareTool` union, tool test). G3/G8 rows hidden on Windows builds < 22000 (`windows_build` already in `tweaks.rs`).
4. **Group `#spielen`:** rows capture, gameMode, windowed, refresh (moved from pkg 1's Befund data), dnd – texts `opt.row.*`, states `opt.state.*`.
5. **Profile "Spielen"** (`Profiles.tsx`, `ProfilePreview.tsx`, `logic/optimize.ts` `profilePlan(id, state)`): plan per CONCEPT §4 incl. fallback; apply = existing `setTweak('powerPlan', HIGH_GUID)` with an optional `label: 'profile:play'` passed to the command and stored on the journal entry (`Entry.label: Option<String>`, serde default, allowed values `profile:play`, `profile:battery` only – anything else refused). Card line + "Profil zurücknehmen" = `undo(entryId)`; map the two refusals to `opt.profile.undoStale` / `undoNewer`. "Akku" card only with battery and a listed saver plan.
6. **Journal view:** an entry with a label shows `opt.journal.profile(name)` + from → to; G7 entries `opt.journal.pointer`.
7. Tests: `profilePlan` (high plan listed / not listed / already active; battery profile hidden on desktop), preview roles and focus return (A11Y), apply → toast → undo, label round-trips and a foreign label is refused (Rust), e2e preview → apply → Verlauf shows the profile line → "Profil zurücknehmen".

## Not in this package

Guided cards, read-only group, A3, G5, G6, D2, R1, R4; switching any `3rd` read on (that is a one-line follow-up per row after its hand test).

## Hand tests (MANUAL-TESTS)

PO-2-1 each `3rd` value against the Windows switch on Windows 10 and 11 (on, off, never touched) – result decides the `VERIFIED_READS` line; PO-2-2 G7 off/on/undo with the mouse settings dialog open; PO-2-3 profile on a PC with and without "Höchstleistung"; PO-2-4 each jump opens the right page.
