# Hand-off 02 – gaming and power, pointer precision, the profile

Mockups `p2-optimize` (group Spielen, profile card), `p2-preview` (dialog, fallback, toast), `p2-journal`. CONCEPT §3 rows G1–G3, G7, G8, P2; §4; §6.

## Build

1. **Gated reads (`3rd`)** in `pc-tune` (`reads.rs`, new): a closed table `READS`: id → hive (`User` | `Machine`), fixed key, fixed value name, optional fixed policy pair. Package 2 rows: `gameMode`, `capture`, `windowed` (User). `pub const VERIFIED_READS: &[&str] = &[];` – a read not in the list returns `NotChecked` without touching the registry. States `On | Off | Unknown | Managed | NotChecked`. Command `disk_opt_reads` returns `{ id, state }[]`; never a key or value. Tests: every key ASCII, no `..`, on an explicit allow-list (User: `Software\…`, `System\GameConfigStore`; Machine: the keys package 3 names); only the seam's read methods (`get`, `machine_get`) are called; missing value or unexpected type → `Unknown`; `Managed` only from the row's listed policy pair; unlisted id → `NotChecked`. Package 3 only adds rows.
2. **G7 pointer precision:** new mechanism `Mouse` in `tweaks.rs` with id `pointerPrecision`, code `spi:mouse`, three numbers (CONCEPT §3). Touch points: new `Effects` methods `mouse()`/`set_mouse()` (+ `MemEffects` seed), its own branch in `apply_other` before `Flag::from_code(what)`, its own `SM_REMOTESESSION` check (today inside `WinEffects::flag`). Undo parser strict (three integers in range, else refused before any write). Tests: off → journal → undo = the exact triple; a tampered `previous` ("1,2", "99,0,0", "a,b,c", 65 bytes) is refused and nothing is written; a current triple outside the range → `cannotCheck`, no write; changed in Windows since → undo `ChangedElsewhere`; hidden in a remote desktop session. Row in `#ruhiger` (not Spielen).
3. **Jumps:** `Tool::GraphicsSettings`, `GamingCaptures`, `GameMode`, `Notifications` (+ `CareTool` union, exact-literal tool test); `GraphicsSettings` (G3) and `Notifications` for G8 carry `min_build = 22000`, so `disk_care_tools` leaves them out on Windows 10 and the rows hide.
4. **Group `#spielen`:** rows capture, gameMode, windowed, refresh (D1 row; data from package 1's read), dnd – texts `opt.row.*`, states `opt.state.*`; "Nachsehen" only on verified rows.
5. **Profile "Spielen"** (`Profiles.tsx`, `ProfilePreview.tsx`, `logic/optimize.ts` `profilePlan(id, state)`): plan per CONCEPT §4 incl. fallback; apply = existing `setTweak('powerPlan', HIGH_GUID)` with a new optional argument `profile: 'play' | 'battery'` (Rust: closed serde enum `Profile`), stored in a **new** entry field `profile: Option<Profile>` (`#[serde(default, skip_serializing_if = "Option::is_none")]`); the existing `label` (display name) stays as it is. `EntryView`/`CareEntry` gain `profile` and, for `powerPlan` entries only, `from`/`to` plan ids. Card line + "Profil zurücknehmen" = `undo(entryId)`; map the two refusals to `opt.profile.undoStale` / `undoNewer`; after success also `opt.profile.undoneWindows`. "Akku" card only with battery and a listed saver plan.
6. **Journal view:** an entry with a `profile` shows `opt.journal.profile(name)` + from → to; G7 entries `opt.journal.pointer`.
7. Tests: `profilePlan` (high plan listed / not listed / already active; battery profile hidden on desktop; unverified G1 becomes a Windows step), preview roles and focus return (A11Y), apply → toast → undo, `profile` round-trips, an old journal file without the field still loads, an unknown profile value fails to deserialize before any change (Rust), e2e preview → apply → Verlauf shows the profile line → "Profil zurücknehmen".

## Not in this package

Guided cards, read-only group, A3, G5, G6, D2, R1, R4; switching any `3rd` read on (that is a one-line follow-up per row after its hand test).

## Hand tests (MANUAL-TESTS)

PO-2-1 each `3rd` value against the Windows switch on Windows 10 and 11 (on, off, never touched) – result decides the `VERIFIED_READS` line; PO-2-2 G7 off/on/undo with the mouse settings dialog open; PO-2-3 profile on a PC with and without "Höchstleistung"; PO-2-4 each jump opens the right page.
