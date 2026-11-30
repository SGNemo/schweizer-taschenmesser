# PC optimieren – packages and prompts

Concept: [CONCEPT](CONCEPT.md). Words: [COPY](COPY.md). Accessibility: [A11Y](A11Y.md). Hand-offs: `handoff/00-common.md` first, then the package's own. Every package is its own branch and PR from fresh `develop`, with a stop after it; the maintainer starts the next.

## Order

| # | Package | Branch | Needs | Review | Merges |
| --- | --- | --- | --- | --- | --- |
| 1 | Tab "Optimieren", Befund, since, today's content moved in, display read | `feat/pc-optimize-tab` | – | council | maintainer, when green |
| 2 | Gaming and power: gated reads, pointer precision, profile "Spielen" (+ "Akku") | `feat/pc-optimize-gaming` | 1 | council | maintainer, when green |
| 3 | "Macht Windows selbst" (guided steps, jumps) and "Nur zum Ansehen" | `feat/pc-optimize-windows` | 2 | council | maintainer, when green |
| M | Verified reads from hand tests, decisions, close the round | `feat/pc-optimize-verified-reads` | 1–3 + hand tests (PO-2-1 starts right after 2) | review loop | maintainer |

**Not side by side:** all three share `pc-tune/src/tools.rs`, `core/platform/optimize.ts` (+ tauri and fake), `src/optimize.rs`, `build.rs`, `capabilities/desktop.json`, `OptimizeTab.tsx`, `strings.ts` block `disk.opt`. Strictly 1 → 2 → 3 → M. No package needs new rights (way a): none carries "mergt Sven selbst"; every one runs `council` because it adds native commands (package 2 also a journal field).

## Common to every package {#common}

- Read root `CLAUDE.md`, `docs/rules/disk-pc-care.md`, `web/src-tauri/CLAUDE.md`, `web/src/modules/CLAUDE.md`, then `handoff/00-common.md` and your hand-off in full; they are the specification. Take every word from COPY.md literally (de and en); do not redesign; build against the mockups and put your screenshots beside them in the PR (1920 and 412, light and dark, invented data).
- Mandatory list: no free input (ids only); every write = `Journal::change`, test "change → journal → undo = value from before"; `git diff origin/develop -- '**/guard.rs'` empty and quoted in the PR; nothing runs at start, on a timer or in the background; no elevation, `reg.exe`, PowerShell, service, driver or policy write; `VERIFIED_READS` stays as the hand-off says; FOCUS checklist answered; `npm run check:i18n`.
- Add your paragraph to "As built" below.

## Prompt – package 1

```
Routing: Claude Code · PC optimieren 1 – Tab „Optimieren“, Befund, Seit-Vergleich · Opus
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text

Unbeaufsichtigt bis zum PR. Branch feat/pc-optimize-tab von frischem develop.
Spezifikation: docs/design/pc-optimize/PACKAGES.md#common, handoff/00-common.md, handoff/01-tab.md, CONCEPT §2–3, COPY, A11Y. Mockup: p2-optimize.

Pflicht: Reiter Laufwerke · Aufräumen · Optimieren · System · Verlauf; alte Links ?tab=startup/tweaks leiten um. Befund nach CONCEPT §2.1 (A1, F1, D1, P1; höchstens 4 Zeilen, erste Aktion primär, einklappbar device-local). Neuer Lesebefehl disk_display_modes (nur nowHz/maxHz des Hauptbildschirms). Abschnitt „Seit deiner ersten Änderung“ nur aus dem Journal. Autostart-Liste und die acht Einstellungen ziehen um (#start, #energie, #ruhiger), mit Bringt/Kostet/Für. Tool::DisplayAdvanced. e2e disk-optimize.spec.ts ersetzt disk-startup/disk-tweaks.

Nicht in diesem Paket: Profil, Spiele-Zeilen, Mausbeschleunigung, geführte Schritte, „Nur zum Ansehen“, jedes 3rd-Lesen.

Abnahme: je Schreib-Maßnahme ein Test „ändern → Journal → zurück = Ausgangswert“ (bestehende bleiben grün); kein Befehl nimmt Pfad, Schlüssel oder URI (Rust-Test über die Argumenttypen der optimize.rs-Befehle); Faltzustände in _meta nur boolesch (Test); guard.rs unverändert laut git diff; npm run check, npm test, npm run e2e, cargo test -p pc-tune -p system-info grün; Bilder im PR-Text; Handtests PO-1-* in MANUAL-TESTS.
Skills: council (höchstens 2 Runden), file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

## Prompt – package 2

```
Routing: Claude Code · PC optimieren 2 – Spielen, Mausbeschleunigung, Profil „Spielen“ · Opus
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text

Unbeaufsichtigt bis zum PR. Branch feat/pc-optimize-gaming von frischem develop (Paket 1 ist gemergt).
Spezifikation: PACKAGES.md#common, handoff/00-common.md, handoff/02-gaming.md, CONCEPT §3–4 und §6, COPY, A11Y. Mockups: p2-optimize (Spielen, Profil), p2-preview, p2-journal.

Pflicht: reads.rs mit VERIFIED_READS = [] (ungeprüfte Werte werden nicht gelesen, Zustand „Nemo kann das nicht nachsehen“); Mausbeschleunigung über SPI_GETMOUSE/SPI_SETMOUSE mit strengem Undo-Parser (PC2-Klasse) unter „Ruhiger“; Sprünge GraphicsSettings, GamingCaptures, GameMode, Notifications; Gruppe #spielen; Profil „Spielen“ = ein Journal-Eintrag (Energiesparplan) mit dem neuen Feld profile (geschlossenes Enum play|battery; das vorhandene label bleibt Anzeigename), Vorschau mit Fallback ohne „Höchstleistung“, „Profil zurücknehmen“ mit beiden Ablehnungsfällen; „Akku“ nur mit Akku und Sparplan. Keine Journal-Version.

Nicht in diesem Paket: geführte Schritte, „Nur zum Ansehen“, A3, G5, G6, D2, R1, R4; kein Eintrag in VERIFIED_READS.

Abnahme: Test „ändern → Journal → zurück = Ausgangswert“ für Mausbeschleunigung und für das Profil; manipulierte Undo-Werte und unbekannte profile-Werte werden vor jedem Schreiben abgelehnt; alte Journal-Dateien ohne das Feld laden; keine freie Eingabe erreichbar; guard.rs unverändert laut git diff; Rollen/Fokus der Vorschau nach A11Y; alle Checks grün; Handtests PO-2-* in MANUAL-TESTS.
Skills: council (höchstens 2 Runden), file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

## Prompt – package 3

```
Routing: Claude Code · PC optimieren 3 – „Macht Windows selbst“ und „Nur zum Ansehen“ · Opus
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text

Unbeaufsichtigt bis zum PR. Branch feat/pc-optimize-windows von frischem develop (Paket 2 ist gemergt).
Spezifikation: PACKAGES.md#common, handoff/00-common.md, handoff/03-windows.md, CONCEPT §3 und §5, COPY, A11Y. Mockups: p2-optimize (Windows, Ansehen), p2-guided.

Pflicht: GuidedCard (Schritte, „In Windows öffnen“, „Nachsehen“, Ergebnis als Statusmeldung) für Autostart aller Konten (vorhandene Lesung) und GPU-Planung; Sprünge AppsFeatures, PrivacyGeneral, PrivacyDiagnostics, WindowsUpdate (DeviceSecurity gestrichen, siehe „As built“); „Nur zum Ansehen“: Speicherintegrität (ohne jeden Schalter), RAM-Takt aus SMBIOS getrennt (configured/rated), Treiberdatum aus dem Klassenschlüssel (kein WMI), Prozessortakt mit einer PDH-Abfrage auf „Nachsehen“. Neue gelesene Werte nur über VERIFIED_READS (bleibt leer).

Nicht in diesem Paket: jedes Schreiben, WRITABLE, Administratorrechte in jeder Form.

Abnahme: kein Schreibpfad neu (Test über WRITABLE unverändert); keine freie Eingabe; guard.rs unverändert laut git diff; G6-Zeile ohne Bedienelement (Test); Parser-Tests für Treiberdatum und SMBIOS; alle Checks grün; Handtests PO-3-* in MANUAL-TESTS.
Skills: council (höchstens 2 Runden), file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

## Prompt – package M

```
Routing: Claude Code · PC optimieren M – geprüfte Lesewerte, Entscheidungen, Runde schließen · Opus
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text

Unbeaufsichtigt bis zum PR. Branch feat/pc-optimize-verified-reads von frischem develop, nachdem 1–3 gemergt sind und Sven die Handtests PO-* gemeldet hat.
Spezifikation: handoff/0M-close.md.
Pflicht: VERIFIED_READS nur um bestandene Zeilen (Test-ID im Kommentar, ein Test je Zeile); Klicks „bereit zum Spielen“ vorher/nachher; Bullets in docs/decisions/features-disk.md; Arbeitsdokumente löschen wie dort beschrieben; STATUS-Zeile im eigenen docs(status)-PR.
Abnahme: kein anderer Produktcode; je freigeschaltete Zeile ein Test; cargo test -p pc-tune -p system-info, npm test, check:docs grün; Änderungsnotiz in .changes/ (de + en: welche Zustände jetzt angezeigt werden); guard.rs unverändert.
Skills: review loop, file-pr, babysit-pr, leaving-pr-comments. Full stop.
```

## As built

(each package adds one paragraph: PR link, what differs from the hand-off and why, hand tests listed)

- **1 (`feat/pc-optimize-tab`):** as handed off, with these differences: the battery flag is its own read `disk_has_battery` (`Option<bool>` from `GetSystemPowerStatus`; P1 only on `Some(false)`, unknown shows neither line nor "passt"); `Tool::min_build` is 10240 for every tool except `StartupApps` (17134); the "Alle Maßnahmen" heading and the sr-only first column of the since table use two keys COPY lacks (`opt.measures.title`, `opt.since.what`); the axe runs (light/dark, 1920 and Pixel 7) live in `e2e/disk-optimize.spec.ts`, since `a11y.spec.ts` lists no desktop-only page. Hand tests PO-1-1..3.
- **2 (`feat/pc-optimize-gaming`):** as handed off, with these differences: capture reads `Software\Microsoft\Windows\CurrentVersion\GameDVR` `AppCaptureEnabled` (the per-user Game Bar capture switch below `HKCU\Software`; `System\GameConfigStore` `GameDVR_Enabled` is a copy Windows does not always keep in step – PO-2-1 compares both and `HistoricalCaptureEnabled`), its policy pair is `HKLM\SOFTWARE\Policies\Microsoft\Windows\GameDVR` `AllowGameDVR`; `set_as` takes a profile only for the power plan and only to that profile's plan (else `bad-target`); an unknown `profile` in the journal file reads as none, so the file is never set aside for it (the command argument still refuses it); G7 "on" writes the triple from before the first change when it had acceleration on, else `6,10,1`; key collisions with COPY: `opt.preview.fine` stays "Schon so", the items are `opt.preview.fineItem.*`; `opt.profile.play.desc(steps)` takes the list of available steps from the new `opt.profile.play.step.*` (COPY's "(nur die auf diesem Windows verfügbaren)" as behaviour); the unverified Game Mode is a fourth Windows step, so the card says "1 Änderung · 4 Hinweise"; shared `Dialog` gained `describedBy`/`focusTitle`, `Button` a `ref`; the fake's plan names live in `core/platform/fakePlans.ts` (allow-listed literal data). Not done: the package-1 follow-up "drop the Aktiv: line" (the state line sits outside the select's local choice and seven e2e checks read it – not trivial). Hand tests PO-2-1..4.
- **3 (`feat/pc-optimize-windows`):** as handed off, with these differences: `Tool::DeviceSecurity` is dropped until a row uses it (G6 has no control at all, test), so the tool test's prefix check has no exception; the other new tools are on the first Windows 10 (10240). Gated reads: `gpuScheduling` (HKLM `SYSTEM\CurrentControlSet\Control\GraphicsDrivers` `HwSchMode` 2/1), `storageSense` (HKCU `…\StorageSense\Parameters\StoragePolicy` `01`, policy `AllowStorageSenseGlobal`), `memoryIntegrity` (HKLM `…\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity` `Enabled`, policy `HypervisorEnforcedCodeIntegrity`); `ramSpeed` is `pc_tune::reads::RAM_SPEED`, checked in `disk_opt_ram_speed` before the SMBIOS read, and D2 says nothing below SMBIOS 3.1.1 (speeds were MHz). New read commands `disk_opt_ram_speed`, `disk_opt_driver`, `disk_opt_clock` (no arguments); the PDH read lives in `system-info/src/clock.rs` (feature `Win32_System_Performance`, `PDH_FMT_NOCAP100`, Cargo.lock unchanged) and runs on the async command's thread. `RamModule.configured_mts`/`rated_mts` and `Gpu.driver_date` are `serde(skip)`, so the device page's data is unchanged. The G5 card shows from build 19041 (Windows 10 2004). After council round 1: the note of `#windows` makes no "checks afterwards" promise; unverified rows show no state, G6 and D2 are hidden until verified; `#ansehen` starts folded; A3 lists the machine entries (on/off from `disk.startup.on`/`off`) from the start, the result line comes after "Nachsehen", which re-reads only `disk_startup_list`; every row's and card's "Nachsehen" is named `opt.checkLabel(title)` (new key), the Befund's stays plain; "Alle zurücksetzen" and the restore-point line sit after `#ansehen` (passed into `TweakGroups` as `after`, so the focus targets stay). `WRITABLE` is pinned by a test. Hand tests PO-3-1..3.
