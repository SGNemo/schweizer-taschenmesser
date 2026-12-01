# Device exchange – packages (prompts)

> **Built (packages 1a–4, as of 2026-12-01);** package R (rule line) and the close are done in the PR from `docs/exchange-close`. The prompts below stay as an archive – do not run them again. Open: hand tests AX5–AX15 ([MANUAL-TESTS](../../MANUAL-TESTS.md)), then maturity `preview` → `stable` as its own small PR.

Decisions: [CONCEPT.md](CONCEPT.md) §11 and [`docs/decisions/core-device-exchange.md`](../../decisions/core-device-exchange.md). One package = one chat, one branch, one PR against `develop`; paste one prompt per chat. Order R ∥ 1a → 1b → 2 → 3 → 4, a stop after each. **Never parallel to an open LAN-sync or remote-control package or PR** (`crates/lan-sync`, `src/lan_*.rs`, `src/remote*.rs` are shared); check `npm run chats:status` and the notes repo (`rounds/`, `board/`) first and write a heads-up there.

| #   | Package                            | Branch                      | Scope                                                                                                                                                                                                                                                                                                                                                                                                                             | Hotspots to announce                                                                                | Skills                                                 |
| --- | ---------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| R   | Rule line                          | `docs/device-exchange-rule` | root `CLAUDE.md` one line, new `docs/rules/device-exchange.md`, index line in `docs/RULES.md`; Sven merges; does not block 1a (the packages already follow the proposal)                                                                                                                                                                                                                                                          | root `CLAUDE.md`, `docs/RULES.md`                                                                   | `review-loop`, `full stop`                             |
| 1a  | Hub: exchange session, items       | `feat/exchange-hub`         | `crates/lan-sync` only: mode 4, `exchange/` (wire, gate, session), trust field `exchange`, item outbox trait, duplex client `transport/exchange_client.rs`, rule tests – all testable on Linux                                                                                                                                                                                                                                    | `crates/lan-sync`                                                                                   | `council`, `full stop`                                 |
| 1b  | Module with text and links         | `feat/exchange-module`      | shell `src/exchange.rs` (PC: grant commands, outbox file) + `src/exchange_client.rs` (phone), `build.rs`, capabilities, seam `exchange` + fake, module `exchange` (page, cards text/link, widget, seed, settings, first-run step, privacy test, `BLOCKED_MODULES`), signature `handoff`, de/en                                                                                                                                    | `core/platform/types.ts`, `core/platform/tauri/index.ts`, capabilities, `strings.ts`, `ui/identity` | `council`, `full stop`                                 |
| 2   | Files and images                   | `feat/exchange-files`       | transport loop: unasked frames not capped by the 200 ms tick (+ input-latency test), offer/accept/chunk/end/resume, receiver folder (Rust folder dialog), name cleaning (extend `crates/downloader/src/name.rs` or move it to a shared crate), `Zone.Identifier`, risk class, accept limit, free-space check, thumbnails, PC drop + Rust file dialog, phone picker + app storage + _Teilen_/_Speichern unter_; device measurement | `crates/lan-sync` (incl. `transport/mod.rs`), `core/platform`, `Cargo.toml`/lock                    | `council`, `full stop`                                 |
| 3   | Share target and „An Handy senden“ | `feat/exchange-share`       | `plugins/share-intent` (`image/*`, `*/*`, `SEND_MULTIPLE`, copy to cache), `pages/ShareTarget.tsx` („An PC senden“), `core/exchange/send.ts` (event), one menu entry in Merkliste, Notizen, Browser                                                                                                                                                                                                                               | `plugins/share-intent`, `router.tsx`, `core/events`                                                 | `council`, `full stop`                                 |
| 4   | Clipboard, several files, polish   | `feat/exchange-polish`      | _Zwischenablage senden_ (sensitive check), multi-select/drag several, retention cleanup, notification per burst, widget, user docs de/en, maturity                                                                                                                                                                                                                                                                                | `strings.ts`                                                                                        | `review-loop` (`council` if a rule moves), `full stop` |

Each package: own branch from fresh `develop`, PR against `develop`, `.changes/` note (DE/EN; R: label `no-changelog`), decisions in `docs/decisions/core-device-exchange.md`, the focus checklist (1–9) answered in the PR text, hand tests added to `docs/MANUAL-TESTS.md` (ids `AX…`; the channel cannot be proven on a real phone in CI). 1a cannot be tried by hand (no client UI yet): proven by Rust tests; 1b carries its hand tests. Council: Guardian (permission, file safety, never run, AI separation, logging) is mandatory in every package.

### Prompt – package R: rule line (`docs/device-exchange-rule`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Hard-Rule-Zeile (Paket R, nur Doku) · Opus

# Aufgabe: Austausch – Regelzeile und Volltext
Lies docs/design/device-exchange/CONCEPT.md §6 (Vorschlag) und docs/rules/remote-control.md (Form).
## Pflichtliste
- Root `CLAUDE.md`: die Zeile aus CONCEPT §6, kurz wie die anderen (check:docs Startbudget halten).
- `docs/rules/device-exchange.md`: Volltext (Modus 4, Heimnetz, Freigabe am PC, Standard aus, nie über das Netz setzbar; Dateien nur auf der Platte, Pfade nur in Rust, kein Befehl nimmt einen Pfad; Namen bereinigt, nie öffnen/ausführen, Risiko-Liste; Zwischenablage nur auf Tipp, nie automatisch schreiben; kein aiSchema/searchable/dataApi; nie Inhalte, Namen, Größen loggen).
- `docs/RULES.md` eine Indexzeile; Entscheidungs-Bullet.
## Abnahme
check:docs grün; Label no-changelog; Sven merged.
## Skills
review-loop (eine Runde), file-pr, babysit-pr. Full stop.
```

### Prompt – package 1a: hub – exchange session (`feat/exchange-hub`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Austausch-Sitzung im LAN-Hub (Paket 1a) · Opus

# Aufgabe: Austausch – Modus 4, Nachrichten und Links im Hub (nur crates/lan-sync)
Lies CONCEPT.md §4 und §6, docs/RULES.md „LAN sync“, docs/rules/remote-control.md (Muster), crates/lan-sync/src/{noise,hub,input,trust,transport} und tests/rules.rs.
## Pflichtliste
- `MODE_EXCHANGE = 4` (frame.rs, `Mode`), Kappe 256 → 65 535 nach dem ersten authentisierten Rahmen (wie heute jede Sitzung); `handle_first_on` bekommt `home` und prüft je Modus (Modus 3 `home && input`, Modus 4 `home && exchange`), sonst authentisiertes `unknown-device`.
- Heimnetz-Verlust (`Router::set_binds`) schließt Austausch-Sitzungen wie Eingabe-Sitzungen (Regeltest); eine neue Austausch-Sitzung desselben Geräts ersetzt die alte.
- `src/exchange/`: Wire (Tags 0x30–0x3f, binär, Längen geprüft, UTF-8 geprüft; in 1a nur open/opened/refused/item/ack/ping, die Datei-Tags reserviert), Gate (Modul am PC an, Freigabe `exchange {on, paused}` in trust.json, Rate 300/h), Sitzung (Eingang → Trait `ExchangeInbox::store` – `ack` erst nach erfolgreichem Speichern; Ausgang aus Trait `ExchangeOutbox` je Gerät, erst nach `ack` entfernt; in 1a geht je Takt ein Eintrag hinaus, ≈ 5/s – genug für Nachrichten; die Schleife ändert Paket 2).
- Router: eigener Zweig `Kind::Exchange` (sonst fiele Modus 4 auf den Sync-Zweig `_ => Kind::Session`) und `raise_cap`-Zweig in `noise/mod.rs`; Handy-Client schickt `ping` alle ≤ 60 s, solange die Seite offen ist oder eine Übergabe läuft (der Leerlauf-Timer des Hubs zählt nur eingehende Rahmen).
- `SessionRegistry`: Schließen je Gerät nur für Modus 4 (Austausch pausieren); Kopplung lösen schließt wie heute alle.
- Duplex-Client `transport/exchange_client.rs` (Leser-Thread, `ping` alle 60 s), auf allen Zielen kompiliert; Hub-Teile nur Desktop.
- Regeltests: Tags getrennt (Sync/Input/Austausch), keine Netz-Nachricht erreicht einen Setter, kein Logging, Hub-Module auf Mobile ausgeschlossen.
## Nicht in diesem Paket
Shell, Web, Dateien.
## Abnahme
cargo fmt/clippy/test für lan-sync grün; Windows-Check; Entscheidungs-Bullet; .changes (unsichtbar → kurz „Vorbereitung“) oder no-changelog mit Begründung.
## Skills
council (Guardian Pflicht: Freigabe, nie über das Netz setzbar, Logging; Architect: keine Vermischung mit Sync/Input), file-pr, babysit-pr. Full stop.
```

### Prompt – package 1b: module with text and links (`feat/exchange-module`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Modul mit Nachrichten und Links (Paket 1b) · Opus

# Aufgabe: Austausch – Modul, Shell-Anbindung, Text und Links
Lies CONCEPT.md §2, §3, §5–7, docs/howto/new-module.md, web/src/modules/CLAUDE.md, MODULE-IDENTITY.md (4.0), FOCUS-GUIDELINES.md; Muster: modules/remote, src/remote.rs, src/remote_client.rs, core/platform/tauri/remote*.ts.
## Pflichtliste
- Shell PC `src/exchange.rs`: Inbox/Outbox aus 1a als Dateien in App-Daten (`exchange/inbox.json`, `outbox.json`; Zustellung gehört Rust), Befehle `exchange_status`, `exchange_send`, `exchange_take_inbox` (Web übernimmt nach Dexie und bestätigt je id), `exchange_set_device` und `exchange_set_enabled` (nur Desktop; jede Erweiterung über den nativen Dialog aus `src/remote.rs`, abgelehnt während einer Maus/Tastatur-Sitzung), Events an die Web-Ansicht; Handy `src/exchange_client.rs` (öffnet, wenn keine Sitzung offen ist: Start/Vordergrund/WLAN-Wechsel/60 s; hält die Sitzung offen, solange die Seite sichtbar ist; eigene Inbox wie der PC). build.rs, capabilities, tests/commands.rs.
- Seam `exchange` in core/platform (types, tauri, web = nicht verfügbar) + Fake für e2e.
- Modul `exchange`: platforms desktop+android, area system, identity teal/ocean, head standard, widget status, Signatur `handoff`; Tabelle `exchange_items` local: true (db:bump), Aufbewahrung 30 Tage fest (Aufräumen beim Start in 1b, damit die Fußzeile „Karten bleiben 30 Tage“ stimmt); Seite mit Karten Text/Link, Feld + Senden (die `PageAction` „Datei“ kommt mit Paket 2), Zustände und Leer-/Ablehnungs-Texte aus CONCEPT §2 (feste Sätze für „dein PC“ / „dein Handy“), Live-Region; Ersteinrichtung am PC (nur bei genau einem gekoppelten Gerät vorausgewählt, nativer Dialog); Seed; Einstellungen über Registry; kein aiSchema/searchable, dataApi false, `BLOCKED_MODULES`; privacy.test.ts.
- de/en Texte; Nutzer-Doku folgt in Paket 4.
## Abnahme
check, test, e2e (Fake: Text hin und her, Warteschlange, Handy-Viewport), check:modules, check:i18n; Handtests AX1–AX4 in MANUAL-TESTS; Screenshots im PR.
## Skills
council (Guardian Pflicht: KI-Trennung, keine Pfade/Inhalte im Log; Architect: Plattform-Naht; Advocate: „an mich selbst schicken“, ruhige Zustände), design:design-critique, design:ux-copy, file-pr, babysit-pr. Full stop.
```

### Prompt – package 2: files and images (`feat/exchange-files`)

Built in four PRs (decision in `docs/decisions/core-device-exchange-files.md`): **2a** file records + received names (`crates/lan-sync`), **2b-1** transport loop and session flow (`crates/lan-sync`), **2b-2** receiver store on disk and the phone's side, **2c** shell commands, dialogs, thumbnails, module cards.

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Dateien und Bilder (Paket 2) · Opus

# Aufgabe: Austausch – Dateien in Blöcken, Ablageordner, Sicherheit beim Empfang
Lies CONCEPT.md §4–6 und proto/ (Messung, Namensregeln, Risiko-Liste); crates/downloader/src/name.rs.
## Pflichtliste
- Transport-Schleife (`transport/mod.rs:508`, heute ein ungefragter Rahmen je 200-ms-Durchlauf ≈ 0,3 MB/s): ungefragte Rahmen schreiben, solange die Verbindung welche hat und der Socket sie nimmt; Regressionstest, dass die Latenz der Eingabe-Sitzung gleich bleibt.
- Wire offer/accept/wait/refuse/chunk/end/result/cancel; eine Übertragung je Sitzung; Hash beim Schreiben, Fortsetzen aus `.nemo-incoming/<peer>-<hex(id)>.part` (24 h, nur dasselbe Gerät), die Prüfsumme des Angebots ist die maßgebliche Prüfung (auch PC → Handy per Referenz), nie überschreiben, Größen-/Speicher-/Annahme-Grenzen (100 MB je Datei, 1 GB je Gerät und Tag, fest); Test: PC → Handy-Übertragung länger als der Leerlauf-Timeout kommt an.
- Namen bereinigen (alle Fälle aus proto/run.mjs + Windows), eindeutig, Erlaubnis-Liste für „Öffnen“ (ohne Archive `zip`/`7z`; alles andere nur „Im Ordner zeigen“), Verknüpfungs- und Theme-Typen (`url lnk scf library-ms searchconnector-ms … theme themepack`) mit angehängtem `_` entschärfen – geprüft am fertigen, gekürzten Namen; Tageszähler 1 GB je Gerät in Rust (App-Daten, Rücksetzen um Mitternacht; zählt geschriebene `.part`-Bytes, auch abgebrochene; Test), „Alle n annehmen“ auf der Gruppenzeile, eindeutiger Name hält 120 Byte auch mit „ (n)“, Link-„Öffnen“ nur `http(s)`, Windows `Zone.Identifier` (ZoneId 3; scheitert das Schreiben → Klasse „andere“); Pfade nur in Rust, kein Befehl nimmt einen Pfad (Rust-Dateidialog, natives Drag & Drop), Ordnerwahl per Rust-Dialog, Standard Downloads/Nemo, Autostart-Ordner abgelehnt.
- Rust-Befehle per Token: Im Ordner zeigen, Öffnen (prüft die Klasse), Teilen, Speichern unter (nie Bytes durch JS; `platform.saveFile` passt nicht).
- Handy: Picker, App-Speicher (Deckel 2 GB); Vorschaubilder in Rust auf dem Empfänger mit Decoder-Grenzen (≤ 40 MP, ≤ 16 384 px, erstes Bild) als kleine Datei im App-Cache (nie IndexedDB, nie SVG/HEIC); Bundle-Größe des Decoders messen, sonst ohne Vorschau.
- Karten Bild/Datei mit Fortschritt, Abbrechen, „Annehmen“; `PageAction` „Datei“; „andere“ Dateien ohne Öffnen, mit Warnzeile.
- Messung auf echtem Handy + PC (MB/s, Touchpad-Latenz während Übertragung) als MANUAL-TESTS-Zeile; CONCEPT §10 ergänzen.
## Abnahme
cargo + web checks, e2e mit Fake (Drop, Fortschritt, Abbrechen, gefährliche Datei), Handtests AX5–AX9.
## Skills
council (Guardian Pflicht: Datei-Sicherheit, nie ausführen, Pfade; Architect: Speicherort außerhalb der DB), file-pr, babysit-pr. Full stop.
```

**As built 2b-2** (`feat/exchange-store`): the disk store `crates/lan-sync` `exchange::store::DiskFiles` on both sides (parts in `.nemo-incoming`, hash while writing, resume ≤ 24 h, the offer's hash decides, create-new placement, `Zone.Identifier` else „andere“, fixed limits with the day count in the app data, free space, phone cap 2 GB, `Downloads/Nemo` with startup/system folders refused), a `Session` number on every `ExchangeFiles` call (newest wins), the phone's worker `exchange::device` (receives, sends from cache tokens, pings during transfers), `FEATURE_FILES` offered on both sides, the seam lists files by token (`files`, `onFile`, `sendFile`). Nothing a user can start yet – that is 2c. Decisions: `docs/decisions/core-device-exchange-files.md` (package 2b-2).

**As built 2c** (`feat/exchange-files-ui`): commands by token on both sides (pick, answer, withdraw, forget, resend, open – `plain` checked in Rust –, reveal, share, save-as, preview, folder), the drop through WebView2's `postMessageWithAdditionalObjects` (the main window keeps `dragDropEnabled: false`), the phone's picker/share/save in the new plugin `plugins/exchange-files` (no command of its own), previews by the new crate `crates/thumbs` (+381 KiB), the receive folder in `exchange/settings.json`, file cards with calm states, `PageAction` „Datei“, e2e with the fake. Left for 3: the measurements and hand tests on real devices (AX-T1, AX5–AX9, AX-F1–F3), the first APK and Windows build with this code. Decisions: `docs/decisions/core-device-exchange-files.md` (package 2c).

#### Prompt – 2c (`feat/exchange-files-ui`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Dateien, Paket 2c (Befehle per Token, Dialoge, Karten) · Opus

# Aufgabe: Austausch Paket 2c – Dateien sichtbar und bedienbar: Befehle per Token, Ordnerwahl, Picker und Drag & Drop, Vorschaubilder, Karten
Branch `feat/exchange-files-ui` von frischem `develop`. Nie parallel zu einem offenen PR in `crates/lan-sync`, `src/lan_*.rs`, `src/remote*.rs`, `src/exchange*.rs` oder `crates/remote-input` (vorher `npm run chats:status`; gibt es einen, Hinweis ins Board und warten).

Lies zuerst: docs/design/device-exchange/CONCEPT.md §5–7 und §10, docs/decisions/core-device-exchange-files.md (2b-1 und 2b-2 ganz, beide „For 2c“), docs/rules/ zu LAN-Sync/Austausch, `crates/lan-sync/src/exchange/store.rs` (Kopf, `DiskFiles`, `FileView`, `FileState`, `folder_refused`), `exchange/device.rs`, Shell `src/exchange.rs`, `src/exchange_client.rs`, `src/exchange_files.rs`, Web `core/platform/types.ts` (`ExchangeFile`, `ExchangeService.files/onFile/sendFile`), `core/platform/fakeExchange.ts`, Modul `modules/exchange` (Seite, Karten Text/Link, `services.ts`), docs/design/FOCUS-GUIDELINES.md. Wo dieser Prompt vom gebauten Stand abweicht, gilt der gebaute Stand.

## Schnitt (fest)
- 2a, 2b-1 und 2b-2 sind gemergt: Datensätze, Namen, Transport, Geräte-Client, Ablage auf der Platte (`DiskFiles`), Tageszähler, `Zone.Identifier`, Handy-Worker, `FEATURE_FILES` auf beiden Seiten.
- **2c (dieser Chat):** alles, was der Nutzer sieht und tippt: Befehle per Token, Ordnerwahl, Picker und Drag & Drop, Vorschaubilder, Karten Bild/Datei, `PageAction` „Datei“, _Annehmen_, Texte, Messung und Handtests.
- **3 (nächster Chat):** Teilen-Ziel am Handy und „An Handy senden“ aus Modulen.

## Pflichtliste
- Rust-Befehle per Token (PC in `desktop.json`, Handy in `mobile.json`, `build.rs`, `tests/commands.rs`): _Im Ordner zeigen_, _Öffnen_ (prüft `risk == plain` **in Rust**, nie für „andere“), _Teilen_ (Handy, Share-Sheet aus Kotlin), _Speichern unter_ (Handy, System-Dialog). Pfad nur über `DiskFiles::path_of(token)` (in: nur `done`); kein Befehl nimmt oder liefert einen Pfad; nie Bytes durch JS (`platform.saveFile` passt nicht).
- _Annehmen_ / _Ablehnen_: Befehl auf `DiskFiles::answer(token, yes)` (PC und Handy); eine Antwort nach Sitzungsende gilt für das nächste Angebot derselben Datei (gebaut). Gruppenzeile „Alle n annehmen“ nur, wenn mehrere fragen.
- PC senden: Datei per Rust-Dateidialog oder Tauris nativem Drag-&-Drop-Event → `DiskFiles::queue(peer, path, None)` (hasht: nicht auf dem Haupt-Thread), Rückgabe Token; Zurückziehen `DiskFiles::withdraw(token)`. Handy senden: Picker in Kotlin kopiert nach `<cache>/exchange-out/<32 hex>` plus `<token>.name` → `exchange_client_send_file(token)` (gebaut), der Worker bietet sofort an (`DeviceFiles::kick`).
- Ordnerwahl am PC: Rust-Ordnerdialog → `store::folder_refused(dir, &exchange_files::forbidden_folders(..))` (vorher kanonisieren; Links abweisen) → `DiskFiles::set_folder`; gespeichert gerätelokal in `exchange/settings.json`, nie synchronisiert; Test, dass Autostart-/Systemordner abgelehnt werden.
- Vorschaubilder in Rust auf dem Empfänger (JPEG/PNG/WebP/GIF ≤ 20 MB, ≤ 40 MP, ≤ 16 384 px, erstes Bild, nie SVG/HEIC) als kleine Datei im App-Cache, per Token als Bytes auf Anfrage; Bundle-Größe des Decoders messen, sonst ohne Vorschau (CONCEPT §5).
- Karten Bild/Datei: Liste aus `files()` (PC `exchange_status().files`, Handy `exchange_client_files`), Fortschritt aus `exchange://file` (PC) bzw. Sitzungs-Event `file` (Handy, kommt auch nach `closed`); nach `closed` einmal `files()` lesen. Zustände ruhig formulieren: `paused` „Pausiert – geht weiter, sobald <das andere Gerät> wieder da ist“ (je Seite benannt), `full` und `refused`/`full` = „Kein Platz auf <Gerät>“, `declined` und `refused`/`declined` = „Nicht angenommen“, `refused`/`too-large` und `rejected` je eine ruhige Zeile, `refused`/`not-granted` mit nächstem Schritt („Am PC: Austausch → Einschalten“), ausgehend `queued` wie die Textkarten („Geht raus, sobald …“), ausgehendes `waiting` ruhig und mit einem Klick zurückziehbar (gemischte Versionen 2b-2/2c), `withdrawn` verschwindet still, `asking` mit `large`/`daily`, `failed` + `changed`/`expired`, `mismatch`; keine Uhrzeit versprechen (`at` ist der Eintrag, nicht das Ablaufen). Name in der Mitte kürzen, Endung immer sichtbar; ein angehängtes `_` erklären; „andere“ nur _Im Ordner zeigen_ plus Warnzeile („Diese Datei öffnet Nemo nicht. Öffne sie nur, wenn du sie selbst geschickt hast.“). Texte aus „For 2c“ (2b-1): Stundengrenze ruhig, „Startet, sobald die laufende Datei da ist.“
- Karte entfernen = `DiskFiles::forget(tokens)` (nur beendete Karten; die Datei im Ordner bleibt); nächster Schritt einer beendeten ausgehenden Karte „Nochmal senden“ (neu einreihen; gibt `queue` `Unreadable`, ruhig „Die Datei ist nicht mehr da – wähle sie nochmal aus“ und den Picker öffnen; am Handy löscht `forget` auch die Kopie in `exchange-out` samt `.name`), einer eingehenden nur „Entfernen“; über 500 Einträge fallen die ältesten beendeten still weg.
- `PageAction` „Datei“ (Handy: Plus öffnet den Picker); Karten aus `@/ui`, Tokens, ≥ 44 px, AA; Fokus-Checkliste 1–9 im PR.
- Ersatzwort „Datei“/„File“ am PC folgt der Sprache (heute beim Öffnen des Stores gelesen) – in `texts.rs` ziehen oder `ShellHost::set_lang` bei Sprachwechsel.
- Fake (`fakeExchange.ts`) um die neuen Befehle erweitern; e2e mit Fake: Drop, Fortschritt, Abbrechen, gefährliche Datei, _Annehmen_, Pausiert, Fragt (groß/Tagesgrenze), Wartet + Zurückziehen, Zurückgezogen verschwindet.
- Messung auf echtem Handy + PC (MB/s, Touchpad-Latenz während einer Übertragung, AX-T1); Handtests AX5–AX9 in MANUAL-TESTS anlegen und abhaken (AX5 Bildkarte mit Vorschau, AX6 Dateikarte, AX7 „andere“ mit Warnzeile, AX8 _Annehmen_ plus „Alle n annehmen“, AX9 gemischte Versionen 2b-2/2c mit „Wartet auf <Gerät>“ und Zurückziehen mit einem Klick) sowie AX-F1–AX-F3; CONCEPT §10 ergänzen.
- Freigabe: 2c muss auf beiden Seiten (Portable/Installer und APK) im selben Release stehen (Entscheidung 2b-2, „Release note“).

## Abnahme
`cargo test`/`clippy` für `crates/lan-sync` und die Shell (Windows-Teile per `cargo check --target x86_64-pc-windows-msvc` soweit möglich, sonst CI-Windows-Job); in `web/` `npm run check`, `test`, `e2e` grün; `check:i18n`; `check:modules`. Neue Texte in `strings.ts` und im englischen Katalog.

## Docs
Ein Bullet „package 2c“ in `docs/decisions/core-device-exchange-files.md`, darunter **For 3:** was Paket 3 wissen muss (Cache-Token-Format, Befehle, Events). Einen kurzen „As built 2c“-Absatz unter „Prompt – package 2“ in PACKAGES.md. Änderungsnotiz in `.changes/` (de + en, Nutzersicht: Dateien und Bilder zwischen Handy und PC). Notizen für den nächsten Chat ins Notizen-Repo (`notes/claude-device-exchange.md`).

## Skills
council (Guardian Pflicht: Datei-Sicherheit, nie ausführen, Pfade, Öffnen nur Erlaubnis-Liste; Advocate: Karten, ruhige Texte, Fokus-Regeln), design:ux-copy, file-pr, babysit-pr. Full stop.

## Ende: Prompt für das nächste Paket
Gib als letzten Teil deiner Schlussnachricht den fertigen Prompt für **Paket 3** (`feat/exchange-share`) aus. Er soll im selben Format stehen wie dieser (Kopfzeilen Git/Routing, Lies zuerst, Schnitt, Pflichtliste, Abnahme, Docs, Skills) und auf dem gebauten Stand von 2c beruhen: echte Funktionsnamen, Tokens und Events; was in 2c liegen blieb, kommt in die Pflichtliste. Grundlage ist „Prompt – package 3“ in PACKAGES.md (an den gebauten Stand angepasst) plus „For 3“ aus den Entscheidungen. Schreib denselben Prompt auch in PACKAGES.md unter „Prompt – package 3“ als „Prompt – 3 (as built)“.
Hänge an den Prompt für Paket 3 wörtlich denselben Abschnitt „Ende: Prompt für das nächste Paket“ an, mit dem Ziel „Paket 4“ (`feat/exchange-polish`; Vorlage „Prompt – package 4“ in PACKAGES.md, an den gebauten Stand angepasst). Paket 4 erzeugt zuletzt den Prompt für den Abschluss der Runde: Regelzeile R prüfen, STATUS-Zeile als eigener `docs(status)`-PR, README der Runde auf „built“, Arbeitsdokumente aufräumen, CHATS-Zeile entfernen.
```

### Prompt – package 3: share target and „An Handy senden“ (`feat/exchange-share`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Teilen-Ziel und „An Handy senden“ (Paket 3) · Opus

# Aufgabe: Austausch – aus anderen Apps und Modulen senden
Lies CONCEPT.md §2, §7; plugins/share-intent, pages/ShareTarget.tsx, core/events.
## Pflichtliste
- share-intent: ACTION_SEND/SEND_MULTIPLE für image/* und */*, Kotlin kopiert in den Cache (Größe begrenzt), Rust bekommt Tokens; Text bleibt wie heute.
- ShareTarget: „An PC senden“ zuerst, wenn Austausch an und PC gekoppelt.
- `core/exchange/send.ts` (canSendToDevice, sendToDevice → Event), Modul abonniert in services; je ein Menüeintrag in Merkliste, Notizen, Browser („An dein Handy senden“ / „An Svens Handy senden“, bei mehreren Geräten „An Gerät senden …“ mit Auswahl); nie aus `accounts` (Prüfung in `accounts/__tests__/exclusion.test.ts`); keine Modul-Importe, kein Manifest-Vertrag geändert.
- „Als ToDo / Als Notiz“ auf Textkarten über die bestehenden Schnellerfassungsziele.
## Abnahme
check, test, e2e (Handy-Viewport Teilen, Menüeintrag), Handtests AX10–AX12.
## Skills
council (Guardian Pflicht; Advocate: Teilen-Ziel in 3 Taps), design:ux-copy, file-pr, babysit-pr. Full stop.
```

**As built 3** (`feat/exchange-share`): the share target holds shared images and files (any type the bank intake does not own, `SEND_MULTIPLE`, ≤ 20, other apps' `content://` only) as URIs in memory; „An deinen PC senden“ is the one command `exchange_client_send_shared` – Rust names the folder and the room, Kotlin's `copyShared` (Rust only, no permission) copies at the tap, Rust queues; no copy without a record, so no drop command; the page sees only counts. Text/links go first through `exchange.sendRequested` (`core/exchange/send.ts`: targets published by the module's service, `sendToDeviceItems` for the „⋯“ menus of notes, bookmarks and the browser; several devices under „An Gerät senden …“). „Als ToDo / Als Notiz“ on text cards via `saveCapture`. Kotlin rule tests 13 green; the APK, Windows build and the hand tests AX5–AX12, AX-T1, AX-F1–F3 are still open (Sven). Decisions: `docs/decisions/core-device-exchange-share.md`.

#### Prompt – 3 (as built)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Teilen-Ziel und „An Handy senden“ (Paket 3) · Opus

# Aufgabe: Austausch Paket 3 – aus anderen Apps und aus Modulen senden: Teilen-Ziel am Handy, „An PC senden“, „An Handy senden“
Branch `feat/exchange-share` von frischem `develop`. Nie parallel zu einem offenen PR in `crates/lan-sync`, `src/lan_*.rs`, `src/remote*.rs`, `src/exchange*.rs`, `plugins/share-intent`, `plugins/exchange-files` oder `crates/remote-input` (vorher `npm run chats:status`; gibt es einen, Hinweis ins Board und warten).

Lies zuerst: docs/design/device-exchange/CONCEPT.md §2 und §7, docs/decisions/core-device-exchange-files.md (Bullet „package 2c“ ganz, dazu **For 3**), docs/rules/remote-control.md (Muster „nie Dateien“), `plugins/share-intent` (Kotlin `ShareIntentPlugin.kt`, `IntakeRules.kt`, Rust `mobile.rs`), `plugins/exchange-files` (Kotlin `ExchangeFilesPlugin.copy` als Vorlage für das Kopieren), Shell `src/exchange_client.rs` (`exchange_client_send_file`, `exchange_client_pick`, `kick`), `src/exchange_files.rs` (`CACHE_OUT`, `cached`, `is_token`, `forget`), Web `pages/ShareTarget.tsx`, `core/platform/types.ts` (`ExchangeService`: `sendFile`, `pickFiles`, `send`), `modules/exchange/services.ts` (`deliver`, `refreshFiles`), `core/events`, `modules/accounts/__tests__/exclusion.test.ts`. Wo dieser Prompt vom gebauten Stand abweicht, gilt der gebaute Stand.

## Schnitt (fest)
- 2a–2c sind gemergt: Dateien per Token auf beiden Seiten, Picker/Teilen/Speichern unter am Handy (`plugins/exchange-files`, ohne eigenen Befehl), Drop am PC über WebView2, Vorschaubilder (`crates/thumbs`), Ordnerwahl, Karten.
- **3 (dieser Chat):** Teilen-Ziel am Handy (Bilder/Dateien aus anderen Apps → PC), „An PC senden“ zuerst im ShareTarget, „An Handy senden“ als Eintrag in Merkliste (`bookmarks`), Notizen (`notes`), Browser (`browser`), „Als ToDo / Als Notiz“ auf Textkarten, plus was 2c liegen ließ (unten).
- **4 (danach):** Zwischenablage, mehrere Dateien/Gruppenzeile beim Senden, Benachrichtigung, Aufräumen, Nutzer-Doku.

## Pflichtliste
- share-intent: `ACTION_SEND` / `ACTION_SEND_MULTIPLE` für `image/*` und `*/*` (Text und Links bleiben wie heute). Kotlin kopiert jede `content://`-URI **abseits des Haupt-Threads** in den Ordner, den Rust nennt: `<Tauri app_cache_dir>/exchange-out/<32 hex>` plus `<token>.name` (UTF-8 ≤ 255 Byte) – Android `cacheDir/exchange-out/` (Tauri 2.12 hängt dort keinen Bezeichner an), nie selbst raten (Rust gibt den Pfad wie bei `exchange_client_pick`). Deckel: der freie Platz der Warteschlange (2 GB minus offene, wie `exchange_client_pick`), höchstens 20 Dateien je Teilen; eine halbe Kopie wird gelöscht. Rust bekommt nur Cache-Tokens; JS sieht nie einen Pfad.
- Senden aus dem Teilen-Ziel: je Cache-Token `exchange_client_send_file(token)` (gibt den Datei-Token; der Worker bietet sofort an – `kick`). Fehlercodes `not-found`, `too-large`, `not-paired`, `storage` ruhig formulieren. Eine geteilte Kopie, die nie gesendet wird (Nutzer bricht ab), löscht ein neuer Befehl (z. B. `exchange_client_drop_cached(tokens)`, nur `is_token`, nur in `exchange-out`, nie eine Kopie mit Datensatz).
- `pages/ShareTarget.tsx`: „An PC senden“ zuerst, wenn das Modul an ist und ein PC gekoppelt ist; sonst wie heute. Für Text/Link dieselbe Aktion über die Item-Strecke (`deliver`). In ≤ 3 Taps vom Teilen-Menü bis „gesendet“; danach eine ruhige Zeile („Geht raus, sobald …“ aus `t.exchange.files.queued`).
- `core/exchange/send.ts`: `canSendToDevice()` und `sendToDevice({ kind, body })` → Event auf dem Bus; das Modul `exchange` abonniert in `services.ts` und legt eine Item-Karte an (PC: `exchange_send` an das eine freigegebene Gerät; mehrere → Auswahl „An Gerät senden …“). **Keine Modul-Importe**, kein Manifest-Vertrag geändert. PC → Handy-**Dateien** aus Modulen gibt es nicht (nur Pfade, die Rust aus Dialog oder Drop kennt): „An Handy senden“ schickt Text/Link.
- Je ein Menüeintrag in Merkliste, Notizen, Browser („An dein Handy senden“ / mit Gerätenamen); nie aus `accounts` (Prüfung in `accounts/__tests__/exclusion.test.ts` ergänzen).
- „Als ToDo / Als Notiz“ auf Textkarten über die bestehenden Schnellerfassungsziele (kein Import eines Moduls).
- Aus 2c übernommen: Dev-Preview-APK und Windows-Build mit dem 2c-Code einmal bauen lassen (Kotlin von `plugins/exchange-files` und `src/exchange_drop.rs` sind hier nur typgeprüft); Messung AX-T1 (MB/s, Touchpad-Latenz während einer Übertragung) und die Handtests AX5–AX9 sowie AX-F1–AX-F3 durch Sven abhaken lassen, Befunde als Fixes in diesem Paket.
- Fake (`fakeExchange.ts`) um das Teilen-Ziel erweitern (Hook „teilt n Dateien“); e2e im Handy-Viewport: Teilen → „An PC senden“ → Karte; Menüeintrag in Notizen/Merkliste/Browser → Karte.
- Freigabe: 2c und 3 brauchen beide Seiten im selben Release (Entscheidung 2b-2 „Release note“).

## Abnahme
`cargo test`/`clippy` für die Shell, `tauri-plugin-share-intent`, `tauri-plugin-exchange-files` (Kotlin-Regeltests in `plugins/share-intent/android/rules-test` ergänzen und laufen lassen); in `web/` `npm run check`, `test`, `e2e` grün, `check:i18n`, `check:modules`; Handtests AX10–AX12 in MANUAL-TESTS (AX10 Foto aus der Galerie teilen → PC, AX11 drei Dateien auf einmal teilen, AX12 „An Handy senden“ aus Notizen und Browser). Neue Texte in `strings.ts` und im englischen Katalog.

## Docs
Ein Bullet „package 3“ in `docs/decisions/core-device-exchange-files.md` (oder neue Datei `core-device-exchange-share.md`, die Datei ist über dem Budget; Index in `core.md`), darunter **For 4:** was Paket 4 wissen muss. Kurzer „As built 3“-Absatz in PACKAGES.md. Änderungsnotiz in `.changes/` (de + en, Nutzersicht: aus anderen Apps teilen, „An Handy senden“). Notizen ins Notizen-Repo (`notes/claude-device-exchange.md`).

## Skills
council (Guardian Pflicht: nie ein Pfad durch JS, Kopien begrenzt und aufgeräumt, `accounts` ausgeschlossen, keine Modul-Importe; Advocate: Teilen-Ziel in 3 Taps, ruhige Texte), design:ux-copy, file-pr, babysit-pr. Full stop.

## Ende: Prompt für das nächste Paket
Gib als letzten Teil deiner Schlussnachricht den fertigen Prompt für **Paket 4** (`feat/exchange-polish`) aus. Er soll im selben Format stehen wie dieser (Kopfzeilen Git/Routing, Lies zuerst, Schnitt, Pflichtliste, Abnahme, Docs, Skills) und auf dem gebauten Stand von 3 beruhen: echte Funktionsnamen, Tokens und Events; was in 3 liegen blieb, kommt in die Pflichtliste. Grundlage ist „Prompt – package 4“ in PACKAGES.md (an den gebauten Stand angepasst) plus „For 4“ aus den Entscheidungen. Schreib denselben Prompt auch in PACKAGES.md unter „Prompt – package 4“ als „Prompt – 4 (as built)“.
Paket 4 erzeugt zuletzt den Prompt für den Abschluss der Runde: Regelzeile R prüfen, STATUS-Zeile als eigener `docs(status)`-PR, README der Runde auf „built“, Arbeitsdokumente aufräumen, CHATS-Zeile entfernen.
```

### Prompt – package 4: clipboard, several files, polish (`feat/exchange-polish`)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Zwischenablage, mehrere Dateien, Politur (Paket 4) · Opus

# Aufgabe: Austausch – Zwischenablage senden, Mehrfachauswahl, Benachrichtigung, Nutzer-Doku
## Pflichtliste
- Handy „Zwischenablage senden“: nur auf Tipp lesen, EXTRA_IS_SENSITIVE → „Die App hat das als vertraulich markiert. Senden?“, Nemo-eigene sensible Kopie nie anbieten; PC nur „Kopieren“, nie automatisch in die Zwischenablage.
- Mehrere Dateien (Picker, Drag), Gruppenzeile; Ordner-Hinweis „als ZIP“.
- Benachrichtigung nur am PC, je Schwung, `soft`, Standard aus, Schalter im Modul und in „Ruhige Erinnerungen“, Aktion „Annehmen“; Widget-Feinschliff; Aufräumen des Handy-Speichers (2 GB).
- docs/user/exchange.md + .de.md; Reife nach Handtests.
## Abnahme
check, test, e2e, check:readme, Handtests AX13–AX15.
## Skills
review-loop (council, falls eine Regel berührt wird), design:design-critique, file-pr, babysit-pr. Full stop.
```

#### Prompt – 4 (as built)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Zwischenablage, mehrere Dateien, Politur (Paket 4) · Opus

# Aufgabe: Austausch Paket 4 – Zwischenablage senden, mehrere Dateien, Benachrichtigung, Aufräumen, Nutzer-Doku
Branch `feat/exchange-polish` von frischem `develop`. Nie parallel zu einem offenen PR in `crates/lan-sync`, `src/lan_*.rs`, `src/remote*.rs`, `src/exchange*.rs`, `plugins/share-intent`, `plugins/exchange-files` oder `crates/remote-input` (vorher `npm run chats:status`; gibt es einen, Hinweis ins Board und warten).

Lies zuerst: docs/design/device-exchange/CONCEPT.md §2, §6 und §7, docs/decisions/core-device-exchange-share.md (Bullet „package 3“ ganz, dazu **For 4**), docs/decisions/core-device-exchange-files.md (nur **For 3** und den 2c-Bullet zu Zuständen), docs/design/FOCUS-GUIDELINES.md, Shell `src/exchange.rs` (`exchange_status`, `exchange_pick_files`, Ereignisse `exchange://changed`, `exchange://file`, `exchange://dropped`), `src/exchange_client.rs` (`exchange_client_pick`, `exchange_client_send_shared`, `queue_room`, `queue_copies`, `kick`), `src/exchange_files.rs` (`CACHE_OUT`, `forget`, `wipe`), `plugins/share-intent` (`ShareIntentPlugin.rememberExchange`/`copyShared`, `IntakeRules.forExchange`/`fittingName`), Web `core/exchange/send.ts` (`useDeviceTargets`, `sendToDevice`, `sendToDeviceItems`, Event `exchange.sendRequested`), `modules/exchange/services.ts` (`publishTargets`, `sendRequested`, `deliver`, `refreshFiles`), `modules/exchange/routes/ExchangePage.tsx` und `FileCards.tsx` (`queuedLines`, `askingOf`), `pages/ShareTarget.tsx` (`SharedFiles`, `sharedFilesLines`), `core/platform/fakeExchange.ts` (Hooks `shareFiles`, `pickNext`, `fileArrives`). Wo dieser Prompt vom gebauten Stand abweicht, gilt der gebaute Stand.

## Schnitt (fest)
- 1a–3 sind gemergt: Text/Link-Karten, Dateien per Token beidseitig, Teilen-Ziel am Handy (`exchange_client_send_shared`, Kopie erst beim Tipp), „An dein Handy senden“ aus Notizen/Merkliste/Browser über `exchange.sendRequested`, „Als ToDo / Als Notiz“ auf Textkarten.
- **4 (dieser Chat):** Zwischenablage senden, mehrere Dateien mit Gruppenzeile, Benachrichtigung am PC, Aufräumen des Handy-Speichers, Widget-Feinschliff, Nutzer-Doku, Reife nach Handtests, plus was 3 liegen ließ (unten).
- **Danach:** Abschluss der Runde (Prompt am Ende dieses Pakets).

## Pflichtliste
- Handy „Zwischenablage senden“: nur auf Tipp lesen (`getPlatform().clipboard` um ein Lesen auf Tipp erweitern, nie im Hintergrund), Art `clip` über die Item-Strecke (`sendToDevice` bzw. das Feld der Seite); `EXTRA_IS_SENSITIVE`/`ClipDescription.EXTRA_IS_SENSITIVE` → „Die App hat das als vertraulich markiert. Senden?“; eine Nemo-eigene sensible Kopie (`writeSensitive`) nie anbieten. PC nur „Kopieren“, nie automatisch in die Zwischenablage.
- Mehrere Dateien: Gruppenzeile beim Senden (Picker, Drop, Teilen-Ziel) statt einer Zeile je Ergebnis – „3 Dateien gehen an deinen PC“ mit einer Zusammenfassung der Ausnahmen (`queuedLines`, `sharedFilesLines` zusammenführen); Ordner-Hinweis „als ZIP“ beim Drop eines Ordners.
- Aus 3 (For 4): eine einzelne Datei als `application/octet-stream`/`application/xml`/`text/xml` mit Nicht-Bank-Namen (`IntakeRules.fittingName` falsch) an den Austausch statt an die Zeile „kenne ich nicht“, wenn der Austausch sie nehmen kann – sonst wie gebaut (Kotlin-Regeltest dazu in `plugins/share-intent/android/rules-test`).
- Benachrichtigung nur am PC, je Schwung (mehrere Karten/Dateien in kurzer Zeit = eine), `soft`, Standard aus, Schalter im Modul und in „Ruhige Erinnerungen“, Aktion „Annehmen“ nur für fragende Dateien; nie Inhalte oder Dateinamen in der Benachrichtigung.
- Aufräumen am Handy: beendete gesendete Kopien in `cache/exchange-out` gehen mit `exchange_client_forget`; zusätzlich ein Sweep beim Start für Kopien ohne Datensatz (nur `is_token`-Namen, nur in `exchange-out`); empfangene Dateien zählen weiter gegen 2 GB – eine ruhige Zeile, wenn es eng wird.
- Widget-Feinschliff (Status-Widget: „1 Neues“, wartende Dateien ruhig), Fokus-Checkliste 1–9 im PR-Text.
- `docs/user/exchange.md` + `exchange.de.md` (Teilen, Dateien, Zwischenablage, Grenzen, was nie passiert); Reife des Moduls nach den Handtests (`maturity`).
- Handtests offen aus 2c/3 (AX5–AX12, AX-T1, AX-F1–F3) bei Sven abfragen; Befunde als Fixes hier.
- Fake um `clip` und den Sensibel-Fall erweitern; e2e im Handy-Viewport (Zwischenablage senden, Gruppenzeile), immer in der App navigieren (`history.pushState` + `popstate`), nie `goto` – der Fake lebt in der Seite.

## Abnahme
`cargo test`/`clippy` für die Shell, `tauri-plugin-share-intent`, `tauri-plugin-exchange-files` (Kotlin-Regeltests in `plugins/share-intent/android/rules-test` laufen lassen); in `web/` `npm run check`, `test`, `e2e` grün, `check:i18n`, `check:modules`, `check:readme`; Handtests AX13–AX15 in MANUAL-TESTS (AX13 Zwischenablage vom Handy inkl. vertraulich, AX14 fünf Fotos auf einmal mit Gruppenzeile, AX15 Benachrichtigung am PC an/aus). Neue Texte in `strings.ts` und im englischen Katalog.

## Docs
Ein Bullet „package 4“ in `docs/decisions/core-device-exchange-share.md`, darunter **For the close:** was der Abschluss wissen muss. Kurzer „As built 4“-Absatz in PACKAGES.md. Änderungsnotiz in `.changes/` (de + en, Nutzersicht: Zwischenablage senden, mehrere Dateien, Benachrichtigung). Notizen ins Notizen-Repo (`notes/claude-device-exchange.md`).

## Skills
review-loop (council, falls eine Regel berührt wird: Zwischenablage, Benachrichtigung), design:design-critique, design:ux-copy, file-pr, babysit-pr. Full stop.

## Ende: Prompt für den Abschluss der Runde
Gib als letzten Teil deiner Schlussnachricht den fertigen Prompt für den **Abschluss der Runde „Austausch“** aus (`docs/exchange-close`), im selben Format (Kopfzeilen Git/Routing, Lies zuerst, Schnitt, Pflichtliste, Abnahme, Docs, Skills), auf dem gebauten Stand von 4: Regelzeile R prüfen (root `CLAUDE.md`, `docs/rules/device-exchange.md` gegen den gebauten Stand), STATUS-Zeile als eigener `docs(status)`-PR, README der Runde auf „built“, Arbeitsdokumente (CONCEPT/PACKAGES) aufräumen oder als gebaut markieren, CHATS-Zeile entfernen. Schreib denselben Prompt auch in PACKAGES.md als „Prompt – close (as built)“.
```

**As built 4** (`feat/exchange-polish`): „Zwischenablage senden“ on the phone (`clipboard.readOnTap` → `exchange_client_clip` → Kotlin `readClip`, Rust only; the app's „vertraulich“ mark asks first, Nemo's own secret is never offered; kind `clip`, the PC has „Kopieren“ only), one group line for several files (`core/exchange/lines.ts` for page and share target; a dropped folder says „als ZIP“), a single generic share without a bank name goes to the exchange (`IntakeRules.exchangeInstead`), the PC notification per 30 s burst (module setting `notify`, also in „Ruhige Erinnerungen“, off by default, counts only, `local`; no action button – the platform has none, the click opens the page), the phone's cleanup (`sweep_out` at start; a removed received card deletes its file there; `exchange_client_space` and a calm line from 80 %), the widget's waiting files, user docs `docs/user/exchange(.de).md`, hand tests AX13–AX15. Maturity stays `preview` until the hand tests pass. Decisions: `docs/decisions/core-device-exchange-share.md` (package 4).

#### Prompt – close (as built)

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Closing: #closing · PR: #pr-text
Routing: Claude Code · Austausch – Abschluss der Runde · Sonnet

# Aufgabe: Austausch – Abschluss der Runde (Regelzeile, STATUS, Arbeitsdokumente)
Branch `docs/exchange-close` von frischem `develop` (nur Doku, Label `no-changelog`). Die STATUS-Zeile geht als **eigener** `docs(status)`-PR (Branch `docs/status-exchange`). Kein Code; findet sich eine Abweichung zwischen Doku und Code, wird sie als Befund notiert (Board/Notizen), nicht hier gefixt.

Lies zuerst: docs/decisions/core-device-exchange-share.md (Bullet „package 4“ ganz, dazu **For the close**), docs/decisions/core-device-exchange.md (Konzept-Entscheidungen), docs/design/device-exchange/CONCEPT.md §6 („Proposed hard-rule line“, Schreiber-Liste) und §11, docs/design/device-exchange/PACKAGES.md (Kopf und Tabelle), root `CLAUDE.md` „Hard rules“, docs/RULES.md (Index), docs/STATUS.md Zeile „Austausch Handy ↔ PC“, docs/CHATS.md („Wartet auf Sven“, Punkt 10 Austausch), docs/MANUAL-TESTS.md (AX1–AX15, AX-T1, AX-F1–F3).

## Schnitt (fest)
- 1a–4 sind gemergt: Sitzung im Hub (Modus 4), Text/Link/Zwischenablage-Karten, Dateien per Token beidseitig, Teilen-Ziel, „An … senden“ aus Modulen, Gruppenzeile, Benachrichtigung am PC (aus, nur Anzahl), Aufräumen am Handy (`sweep_out`, entfernte Empfangskarte nimmt ihre Datei mit), Nutzer-Doku `docs/user/exchange(.de).md`.
- **Dieser Chat:** Regelzeile R gegen den gebauten Stand, Arbeitsdokumente als gebaut markieren, CHATS-Punkt entfernen; der STATUS-PR getrennt.
- Reife (`maturity`) ist nicht Teil davon: sie geht erst auf `stable`, wenn Sven AX5–AX15 abgehakt hat (eigener kleiner PR danach).

## Pflichtliste
- **Regelzeile R:** Paket R wurde nie gebaut (kein `docs/rules/device-exchange.md`, keine Zeile in root `CLAUDE.md`). Neu anlegen nach CONCEPT §6 „Proposed hard-rule line“, geprüft gegen den Code: Hub-Sitzung Modus 4 (`crates/lan-sync` `exchange/`), Freigabe nur am PC im nativen Dialog (`exchange_set_device`, `exchange_set_enabled`), Dateien und Vorschauen nur auf der Platte, Pfade nur in Rust (`exchange_file_commands_take_tokens_never_paths`), Öffnen nur Erlaubnis-Liste (`exchange_files::openable`), Zwischenablage nur auf Tipp gelesen (`exchange_client_clip`, `readOnTap`), nie von selbst geschrieben, Nemos eigenes Geheimnis nie angeboten; nie aus `accounts` (`exclusion.test.ts`); kein `aiSchema`/Suche/Daten-API (`privacy.test.ts`); nie Inhalte oder Namen loggen; dazu aus 4: Benachrichtigung nur am PC, nur Anzahl, `local`, Standard aus. Volltext in `docs/rules/device-exchange.md` (mit Datei-/Testverweisen), eine Zeile in root `CLAUDE.md` „Hard rules“, Indexzeile in `docs/RULES.md`. Sven merged (Regeländerung).
- **Arbeitsdokumente:** CONCEPT.md und PACKAGES.md oben als „built (Paket 1a–4, Stand <Datum>)“ markieren; was davon noch gilt (Bedrohungstabelle §6, UI §7) bleibt, Prompts in PACKAGES.md bleiben als Archiv; §11 „Noch offen“ gegen den Stand abgleichen (beantwortete Punkte als erledigt). Ein README der Runde gibt es nicht – `docs/design/device-exchange/` bekommt keins, der Kopf von CONCEPT.md genügt.
- **CHATS:** Punkt 10 „Austausch Handy ↔ PC“ unter „Wartet auf Sven“ entfernen; offen bleiben nur die Handtests (stehen in MANUAL-TESTS) und „Regelzeile mergen“ als eine Zeile, bis der R-PR gemergt ist.
- **STATUS (eigener PR `docs(status)`):** Zeile „Austausch Handy ↔ PC“ auf „gebaut (Vorschau): Text, Links, Zwischenablage, Dateien, Teilen-Ziel, Benachrichtigung am PC; Reife nach Handtests AX5–AX15“.
- `For the close` aus 4 abarbeiten: Hinweis „entfernte Empfangskarte löscht ihre Datei am Handy (nicht am PC)“ in `docs/rules/device-exchange.md`, falls sie aufzählt, was Nemo löscht; der e2e-Befund zu `exchange-share` auf `pixel-7` als Board-Eintrag, falls er noch besteht.

## Abnahme
In `web/`: `npm run check:docs`, `check:readme`; die Regel-Datei verweist nur auf existierende Dateien und Tests (`rg` je Verweis); root `CLAUDE.md` bleibt im Budget. Kein Code geändert.

## Docs
Ein Bullet „close“ in `docs/decisions/core-device-exchange-share.md` (was markiert, was offen bleibt: Reife, Handtests). Notizen ins Notizen-Repo (`notes/claude-device-exchange.md`: Runde abgeschlossen, offen nur Handtests und Reife).

## Skills
council (Regeländerung), file-pr, babysit-pr. Full stop.
```
