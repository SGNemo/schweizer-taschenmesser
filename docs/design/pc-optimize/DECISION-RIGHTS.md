# PC optimieren – administrator rights: three ways (decision template)

Leitsatz 6: administrator rights are the maintainer's decision. This page describes the ways; only the chosen one is built. Catalogue rows (`A3`, `G5` …): [CATALOG](CATALOG.md). Today's boundary: [rules/disk-pc-care.md](../../rules/disk-pc-care.md) ("never … elevation").

**What all three keep:** closed list, no free input (no path, command, key or service name from the web view), one journal, undo = value from before, "Alle zurücksetzen" complete (under b: except a line whose Windows prompt was declined, named as such), nothing at start or on a schedule, `guard.rs` and the delete rules untouched, no speed promise.

## (a) As today – own settings only, plus jumps

Nemo writes only per-user values (`HKCU\Software`, documented per-user APIs) and switches among existing power plans (the one existing per-machine exception). Everything else: a jump into the exact Windows page and a read-back afterwards ("Nemo sieht nach: jetzt aus").

- **Gain:** the whole goal-shaped page, the profile "Spielen", the check ("Befund", incl. refresh rate D1; memory speed D2 under "Nur zum Ansehen" only if hand-tested), before/after (M1, M2 from the journal; free space on the drive card), pointer precision G7 as a write. Real levers Nemo can switch itself without admin: A1, P1, F1/F2. Real levers that stay a jump: A3 (admin), and G2, G3, G4, P2 (values not documented by Microsoft, or outside `HKCU\Software`).
- **Attack surface:** unchanged against [LAUNCH-REVIEW B6](../../security/LAUNCH-REVIEW-2026-11.md) – no elevation, writes only at listed keys. New: `Tool` enum variants for the jumps (no new command; `tools.rs` `every_tool_is_a_fixed_windows_program_without_a_shell` still holds), new read commands (D1, R1, R4 and the hand-tested `3rd` read-backs) – each in `build.rs` `COMMANDS` + `capabilities/desktop.json`, "nur Windows" elsewhere; G7's undo holds three numbers and accepts only Windows' documented ranges (PC2 class).
- **Effort:** small–medium; no rule change (before/after comes from the journal, nothing new is stored).
- **Release process:** nothing.

## (b) Windows prompt per single action, for a fixed list

Like (a), plus a short list that Windows confirms itself (UAC) each time: machine-wide autostart entries on/off (A3), GPU scheduling (G5), reading boot time (M4). Never VBS (G6), services, Microsoft tasks, policies or drivers. **Needs a Microsoft page or a rule exception:** neither the HKLM `StartupApproved` value nor `HwSchMode` is named on a Microsoft page found so far, so both fail today's admission rule even with rights; (b) is real only once such a page is found or the maintainer allows the exception.

- **Mechanism (only described):** a second small program `nemo-elevated.exe` from its own crate (`crates/pc-tune-elevated`), started through `ShellExecuteExW` verb `runas`. Arguments: an action id from its compiled-in list and one of three fixed states – on, off, remove the value (for an undo where no value existed before; never a value taken from the journal); for A3 also the entry name, which the helper accepts only if that exact value name stands in HKLM `Run`/`Run32` right now (length-bounded) and then writes only the 12-byte `StartupApproved` shape. Results only as an exit code (a `runas` child's stdout cannot be read by the unelevated app): a fixed set of status codes; for M4 (a read of event 100) one bounded number, the boot time in ms clamped to 0–600 000, anything else = error. The app reads the new state back itself. The before-value is read and journalled by the app without rights. No admin right is ever kept; no service, no scheduled task, no "always allow". Undo and "Alle zurücksetzen" of HKLM lines go through the helper, one prompt per line; a declined prompt leaves that line open and says so.
- **Gain:** A3 – the one admin row with a real effect (vendor updaters starting with every account); boot time as a before/after figure; G5 for frame generation users. Everything else in the catalogue needs no admin.
- **Attack surface (against the security review):**
  1. **Unsigned prompt.** The binaries carry no Authenticode certificate ([decisions/distribution](../../decisions/distribution.md)); the UAC dialog shows "Unbekannter Herausgeber" in yellow. Users learn to say yes to unknown prompts – the habit attackers rely on.
  2. **Swapped helper.** The portable exe often lives in Downloads, a folder every user process can write. Malware running as the user replaces `nemo-elevated.exe`; the user approves the familiar Nemo prompt; the swapped program runs as admin (privilege gain by deception). Same class as PC1 (bare names next to the exe). Mitigation would need the helper embedded in the main exe and written to a protected place – which itself needs admin – or a hash check that a swap between check and start defeats.
  3. **Confused deputy.** Any user process can start the helper with valid arguments; UAC still asks, so no silent gain, but the prompt looks like Nemo's.
  4. **Journal tampering** (PC2 class) would reach HKLM: the user-writable journal chooses which entry the helper touches on undo, so the helper re-checks the name against HKLM `Run` and writes only the listed shapes (the 12-byte `StartupApproved` on/off, or removes the value).
  5. **DLL planting.** An elevated program started from Downloads loads non-system DLLs from its own folder first: a planted DLL runs as admin even when the exe is hash-checked or signed. Closing it needs `SetDefaultDllDirectories` / delay-load hardening **and** a protected install location – signing alone does not make (b) safe for the portable exe.
  6. **Entry names as input.** A3 needs a name from the web view; the exact-match rule above keeps it from being free input, but it is the one place where the web view names a machine-wide object.
- **Effort:** large: new crate and binary, bundling for installer and portable exe, Windows CI, a council review, hand tests on a standard and an admin account, a rule change in `disk-pc-care.md` and root `CLAUDE.md` (maintainer merges).
- **Release process:** the helper must be in the release assets and the artefact audit; a trustworthy prompt needs Authenticode signing of both exes (certificate, secret in the release-signing environment, #542 not yet decided). This page only describes it; nothing in signing is touched.

## (c) No system-wide changes at all, guided steps instead

Nemo writes only per-user values; the power plan also moves to Windows (Windows 11's power mode is per machine). For every system-wide measure a guided card: 1–3 numbered steps in Nemo's words, "In Windows öffnen", then "Nachsehen" reads the state back.

- **Gain:** the clearest boundary ("Nemo ändert nur dein Konto"), the guidance helps on a managed or shared PC. Loses the power-plan switch in profiles (one click becomes a jump).
- **Attack surface:** smallest; `PowerSetActiveScheme` stays only to undo old entries, no new switch.
- **Effort:** small–medium, same as (a) plus step texts; removing an existing feature needs a migration note in "Verlauf" (old power-plan entries stay undoable).
- **Release process:** nothing.

## Comparison

| | a | b | c |
| --- | --- | --- | --- |
| Real levers Nemo switches itself | A1, P1, F1/F2 (+ G7, taste) | + A3, G5 | A1, F1/F2 (+ G7) |
| Main jumps (read-back where hand-tested) | A3, P2, G1–G5, G8, D1, F4, C3–C5 | P2, G1–G4, G8, D1, F4, C3–C5 | the same plus P1, with steps |
| Boot time before/after | no | yes | no |
| New attack surface | none | elevated helper: unsigned prompt, swapped helper, confused deputy, journal, DLL planting, entry names | less than today |
| Effort | S–M | L | S–M |
| Depends on release signing | no | yes, to be trustworthy | no |

**Recommendation: (a), with the guided steps of (c) for the admin rows.** In plain words: Nemo never asks for administrator rights; vendor updaters in the machine-wide autostart and the start time stay one click into Windows, with Nemo's steps and a check afterwards. (b) buys one real lever (A3) and one figure (M4) for an elevated helper that, unsigned and next to a portable exe, is a step down in safety. Revisit (b) only with release signing **and** an installed (not portable) helper location.
