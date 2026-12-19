# Status – Nemo

Letztes Release: `v1.1.0` am 2026-12-18 (stabil, auf `main`; `releases/latest` zeigt darauf; davor `v1.0.0` am 2026-12-14). Alles danach liegt auf `develop` (Dev-Preview) und steht in `.changes/` → [CHANGELOG](../CHANGELOG.md). Offene PRs und was auf Sven wartet: [CHATS.md](CHATS.md). Diese Datei hält nur den Stand; Verlauf steht im Changelog, in Git und im Archiv ([bis 2026-11-10](archive/2026-11/STATUS-log-until-2026-11-10.md), [bis 0.3.1](archive/2026-10/STATUS-done-until-0.3.1.md)). Stand 2026-12-19. Feature-PRs fassen diese Datei nicht an (jeder PR schrieb in dieselben Zeilen, das gab bei jedem Merge einen Konflikt): geändert wird sie nur in einem eigenen `docs(status)`-PR, wenn eine Runde beginnt, endet oder der Stand nachgezogen wird. Was ein PR gebracht hat, steht in seiner Änderungsnotiz und seinem Entscheidungs-Bullet.

## Nächste eine Sache

UI-Audit 4.0, Lebendige Bilder und U41 Kopfbandhöhen (#1230) sind abgeschlossen. Als Nächstes die Dependabot-Triage (rund 35 offene Dependabot-PRs, viele rot: Lizenzliste, Unit-Shards, APK, `windows`-Crate). Danach in Svens Reihenfolge: „Werte ausblenden“ für alle Geld-Karten, Mail-Reste, Uhr 03/04, Kalender-ICS-Export (ROADMAP M2), große Seiten aufteilen (Maps, Mail, ToDos), offene Punkte aus [LAUNCH-REVIEW-2026-11](security/LAUNCH-REVIEW-2026-11.md), Website-Bilder, README + Social Preview (Prompt in #845).

## Laufende Runden

- **In Arbeit (2026-12-19, je eigener Branch und PR, Stand `npm run chats:sync`):** KI-Zugriff auf die ganze App (Konzept, `docs/`), Einstellungen: Module und Werkzeugkasten vereinheitlichen, Dependabot-Triage, Kalender-ICS-Export, Seiten-Splits (Maps, Mail, ToDos), Übersicht-Flakes und Barrierefreiheit, dieser Status-Abgleich. Offene PRs ohne laufenden Chat: #542 (Signierschlüssel), #1181 (Zahlungsbenachrichtigungen, wartet auf Beispieltexte), #29–#33 (alte Code-Scanning-Vorschläge).
- **QA-Runde 8** ([PLAN](qa/round-8/PLAN.md)): acht Berichte (T1–T7, T9) ausgewertet und nachgestellt; 9 Pakete „vor dem Zeigen“, 5 danach, 4 Fable-Design-Aufträge; D1–D5 und die Wörter-Pakete W1 (#1462) auf `develop`; Tempo (T8) kam mit den Performance-PRs vom 13.12. (#1557, #1563, #1564, #1567).
- **QA-Runde 7** ([PLAN](qa/round-7/PLAN.md)): Pakete weitgehend auf `develop` (u. a. #1256, #1258, #1296; Übersicht danach P5/P5b/P5c, #1634–#1658). Ob H2/H3 und der Rest von Paket 10 durch sind, in PLAN prüfen; offen waren: M3 rechtes Feld zeigt ohne Wahl die erste Gewohnheit, E4 Finanzen leer („0,00 € frei“).
- **Mail „Tiefe & Politur“** ([decisions/features-mail.md](decisions/features-mail.md)): #926, #959, #965 und „Mail finden“ (#1082) auf `develop`. Offen: Modul-Kürzel in der `?`-Übersicht, PDF-Vorschau (CSP; heute wird ein PDF gespeichert, `ThreadView.tsx`).
- **Fernsteuerung des PCs vom Handy** ([design/remote-control/PACKAGES.md](design/remote-control/PACKAGES.md), Regel [rules/remote-control.md](rules/remote-control.md), Nutzer-Doku [user/remote-control.de.md](user/remote-control.de.md)): Pakete 0–5 sind auf `develop`. Modul und Einstellungs-Abschnitt bleiben `preview`, bis die Handtests FB1–FB19 (ohne FB13: Latenz am 2026-11-11 bestanden, `design/remote-control/CONCEPT.md` §3; die übrigen sind noch nicht gelaufen) in [MANUAL-TESTS.md](MANUAL-TESTS.md) auf echtem Handy und Windows-PC bestanden sind.
- **Fernsteuerung: PC ausschalten, Präsentation, Programme** ([PLAN](design/remote-power-deep/PLAN.md)): #920–#972 auf `develop`; Handtests FS-P0–FS-P7 stehen aus.
- **Website neu gedacht** ([design/site/RETHINK.md](design/site/RETHINK.md), #694): alle Seiten neu, de und en, ohne App-Bild; sechs Bild-Slots gezeichnet gefüllt, echte Bilder über [design/site/SLOTS.md](design/site/SLOTS.md).
- **Modul Uhr** ([features/clock.md](features/clock.md)): Paket 1 (#615), Folgepunkte, Paket 2 (#896) und der Himmel je Ort (#1160) auf `develop`; 03 Besprechungsplaner und 04 Wetter je Ort nicht gebaut (kein Branch, Prompts in [product/clock/](product/clock/00-README.md)).
- **CI aufräumen, Runde 3** ([perf/CI-2026-11.md](perf/CI-2026-11.md)): kleine Workflow-Änderungen in #692, fünf Übergabe-Pakete in [perf/CI-2026-11-PACKAGES.md](perf/CI-2026-11-PACKAGES.md); messen: `node scripts/ci/measure.mjs`.
- **UI schärfen, Runde 6** ([qa/round-6/STATUS.md](qa/round-6/STATUS.md)): alle Fix-PRs und #877 auf `develop`; offen U41 Kopfbandhöhen (nicht begonnen); Restpunkte: [qa/harvest-2026-11.md](qa/harvest-2026-11.md).

## Abgeschlossene Runden (je eine Zeile, auf `develop`; PR-Nummern stehen im Changelog und in den verlinkten Dokumenten)

- [Finanzen und Sparen](design/finance-saving/README.md) · [Planer neu gedacht](decisions/plan-rethink.md) · Planer-Zentrale 2 · Lebendige Bilder Pakete 0–9 ([MODULE-IDENTITY](design/MODULE-IDENTITY.md) „Pictures“) und [Runde 2](design/pictures-round-2/PACKAGES.md) (Abschluss-PR „Arbeitsordner aufräumen“ offen).
- Austausch Handy ↔ PC ([Konzept](design/device-exchange/CONCEPT.md)): gebaut, Vorschau bis Handtests AX5–AX15, AX-T1, AX-F1–F3, dann `maturity` → `stable` (eigener PR). [PC optimieren](design/pc-optimize/README.md): gebaut; Handtests offen, dann Paket M.
- UI-Audit 4.0 ([REPORT](design/ui-audit-2026-11/REPORT.md)); Identity 4.0 gilt seit 2026-11-14; Reste im [LEDGER](design/ui-audit-2026-11/LEDGER.md).
- „Tiefe & Politur“: Diagramme, Budgets, Rechnungen, Finanzen, Routinen, Übersicht; Merkliste ([PLAN](design/bookmarks-deep/PLAN.md); drei Ja/Nein-Fragen an Sven in #951/#952); Gerätestatus und Dieser PC (offen: Handtests GS-10–14, PC-A, DO-A, DO3, PC-E).
- Musik ([features/spotify.md](features/spotify.md)): Tiefe & Politur, Cover. Offen: Handtests mit echtem Konto (MU-C1; `/me`, Playlist bearbeiten, `/me/albums`, Top-Titel), Künstlern folgen (neuer Scope, nicht gebaut), Cover der Spotify-Playlists.
- Use case [„Wochenende retten“](design/usecases/wochenende/) (nicht gebaut W08, W15, W16; offen: Handtest FU-W1) und [„Kopf leer“](design/usecases/kopf-leer/TARGET.md).
- Heimnetz-Sync (LAN-Hub, Koppeln, zweiter PC): [design/sync-lan/CONCEPT.md](design/sync-lan/CONCEPT.md); nicht gebaut: Abgleich ganz im Hintergrund.
- Erstkontakt-Runde 5: [qa/round-5.md](qa/round-5.md). QA-Runden: [qa/CONSOLIDATED.md](qa/CONSOLIDATED.md), [Chaos-Funde](qa/round-4/chaos/FINDINGS.md) (X25/X31/X37 nur teilweise); offen: Feld-Reifegrad (Erinnerungs-Felder, Zock-Modus), Kalender „Wetter am Tag“ und „Als Ort speichern“.
- Fitness (Vorschau, aus): [features/fitness.md](features/fitness.md); offen: Yazio-Import (Format unbekannt). Planer: [CONCEPT](design/plan/CONCEPT.md), [decisions/plan.md](decisions/plan.md); eigene Konzepte stehen aus für Zeiterfassung, Energie, Gewohnheiten, Wochenrückblick.
- Identität v3/v3.1: [MODULE-IDENTITY](design/MODULE-IDENTITY.md), [Abnahme](design/identity-v3-audit/03-acceptance.md). Einstellungen v2/v3: [decisions/ui-shell.md](decisions/ui-shell.md). Logo v2–v2.2: [decisions/ui-brand.md](decisions/ui-brand.md). Sprachen nur de + en: [i18n/FROZEN.md](i18n/FROZEN.md).
- Agenten-Team v3.1: [meta/AGENTS.md](meta/AGENTS.md), [WORK-ROUTING](meta/WORK-ROUTING.md); offen bei Sven: Definitionen mit `ant apply` anwenden, Entscheidungs-Bullet in `decisions/meta.md`.
- Umzug v2 und Importer: [import-v2](features/import-v2.md), [import-apps](features/import-apps.md). Automatisierungen: [decisions/features.md](decisions/features.md) (Vorschlag offen: Regel-Editor und Widget). Performance: [DATA-BASELINE](perf/DATA-BASELINE-2026-11-03.md), [CI-BASELINE-2](perf/CI-BASELINE-2-2026-11-04.md).
- Mail, Feeds, Browser, Downloads, Torrent, Karten: [features/](features/README.md); nur mit Mock-Daten oder `cargo check` geprüft: Torrent, Browser-Rust-Teil, Android Custom Tabs. Weitere Gruppen und Module: [CHANGELOG](../CHANGELOG.md), Rezepte in [HOW-TO](HOW-TO.md).
- Fokus- und Aufmerksamkeitshilfen, Komfort-Review, Lesbarkeit: [features/focus-aids.md](features/focus-aids.md), [product/comfort/07-summary.md](product/comfort/07-summary.md).
- Sicherheits-Review vor dem Launch: [LAUNCH-REVIEW-2026-10-06](security/LAUNCH-REVIEW-2026-10-06.md) (offen u. a. X2, V2, V4, S5; vollständig: Abschnitt B). Fehlerberichte: [howto/bug-reports.md](howto/bug-reports.md); Changelog: [howto/changelog.md](howto/changelog.md).
- Docs-Diät 2026-11: [meta/DOCS-DIET-2026-11.md](meta/DOCS-DIET-2026-11.md).

## Offen – macht Sven

Was nur du tun kannst, dauerhaft bis zum Launch. Offene PRs, Entscheidungen und kleine Handgriffe stehen in [CHATS.md](CHATS.md) „Wartet auf Sven“. In 15 Minuten machbar: 1–4. Website-Build (`nemo-site`): [howto/cloudflare-checks.md](howto/cloudflare-checks.md).

1. **Repo-Auftritt setzen (kein API-Zugriff durch Sessions):** Beschreibung (Englisch), Website, Topics, Social Preview (`docs/brand/social-preview.png`, jetzt mit englischem Claim) und Sponsor-Button: Texte zum Einfügen in [meta/REPO-SETTINGS.md](meta/REPO-SETTINGS.md).
2. Kontakt-Adresse in [`CODE_OF_CONDUCT.md`](../CODE_OF_CONDUCT.md) eintragen (Platzhalter).
3. Release `v1.1.0` kurz prüfen: Checkliste RL-R1 in [MANUAL-TESTS.md](MANUAL-TESTS.md) (Download, Start, Version im Über-Dialog).
4. Fehlerberichte ([howto/bug-reports.md](howto/bug-reports.md)): echte Adresse als `REPORT_MAIL` in `web/src/core/diagnostics/config.ts` eintragen (mit `.invalid` bleibt „Per Mail melden“ ausgeblendet).
5. **TODO Rechtliches vor dem Launch** ([Checkliste](legal/LAUNCH-LEGAL-CHECKLIST.md)): Name und Anschrift stehen als Cloudflare-Pages-Variablen `IMPRESSUM_NAME`/`IMPRESSUM_STREET`/`IMPRESSUM_POSTCODE_CITY` (Production seit 04.11.; **auch in Preview setzen**, sonst bleibt `main` rot; nicht im Repo; `cd web && npm run check:legal` prüft den Rest), `[[RECHTSGRUNDLAGE]]` in [DATA-FLOWS](legal/DATA-FLOWS.md) füllen; der Release-Workflow bricht das Veröffentlichen ab, solange welche offen sind. Markenname „Nemo“ prüfen.
6. **Sicherheitskontrolle 2 (2026-11-21):** Urteil je Kanal und Blocker in `docs/security/LAUNCH-REVIEW-2026-11.md` (Windows, Android, Website „no“, bis SC1 zu ist; danach Auflagen). Handtests SEC-1 bis SEC-14 in [MANUAL-TESTS.md](MANUAL-TESTS.md), sie ersetzen LR1–LR3.
7. [LAUNCH-CHECKLIST](LAUNCH-CHECKLIST.md) auf frischer Windows-VM und Android-Gerät abhaken (Installation, SmartScreen, Update N→N+1, Deinstallation, Sicherer Modus).
8. Update-Test auf echten Geräten (Windows, Android), Einrichtungsassistent EA-E1–EA-E5, Google-Verbindung einrichten: Anleitungen in [MANUAL-TESTS.md](MANUAL-TESTS.md) → „Anleitungen für Sven“.
9. Datenträger: Checkliste DT-D1–DT-D20 (dazu ZO-D13–ZO-D15) in [MANUAL-TESTS.md](MANUAL-TESTS.md) auf einem echten Windows-Rechner abarbeiten (Windows-Code ist nur per `cargo check --target x86_64-pc-windows-msvc` geprüft, nicht ausgeführt).
10. Übrige Hardware-Checklisten in [MANUAL-TESTS.md](MANUAL-TESTS.md) abarbeiten (N1–N13, GV-C7, LT-L4, FO-F1–FO-F11 Fokushilfen …), Fehler melden; dabei unverifizierte Adressen/Formate mit echten Daten prüfen (N1, GV-C7, LT-L4, Provider-Endpunkte) und die Browser-Erweiterung (X1–X14).
11. Supporter-Modus ([howto/supporter.md](howto/supporter.md)): Ko-fi-Seite und „Code erneut senden“-Seite sind in `supporterLinks.ts` eingetragen; vor dem Release mit einer echten Spende testen (Mail kommt an, Code wird akzeptiert, `/resend`).
12. Supporter-Modus: Webhook-Dienst deployen: Schritt für Schritt in [services/supporter-webhook/README.md](../services/supporter-webhook/README.md) (Cloudflare-Konto, KV und Queues anlegen, Secrets setzen, Resend mit verifizierter Domain, Webhook-URL und Token bei Ko-fi eintragen, Test-Spende). Vorher prüfen, dass die Feldnamen der echten Ko-fi-„Send test“-Nachricht zu `src/kofi.ts` passen (Schritt 15 der Anleitung).
13. Supporter-Modus: Steuerliche und rechtliche Klärung (Impressum, Datenschutzhinweis für den Mailversand): Checkliste in [legal/SUPPORTER-NOTES.md](legal/SUPPORTER-NOTES.md). README-Abschnitt „Unterstützen“ erst mit der Zahlungsseite veröffentlichen.
14. **GitHub-Repo umbenennen (optional).** Betrifft `REPO` (`core/update/github.ts`), den Updater-Endpunkt in `tauri.conf.json`, `RELEASES_PREFIX` in `update.rs`, README-Links und den Link-Check. GitHub leitet alte URLs zwar um, aber ein Update-Endpunkt darf nie kaputtgehen: erst einen Plan mit Übergangs-Release schreiben lassen, dann umbenennen.

## Nicht gebaut / bekannte Grenzen

- Google-Drive-Sync-Adapter (nur `core/sync/adapters/googleDrive.stub.ts`), Binär-Anhänge im Sync, Tombstone-GC, Mehrmandanten-Server.
- Browser-Erweiterung: nur Brave/Chromium (MV3); Firefox, Safari, Store-Veröffentlichung (Chrome Web Store/Edge Add-ons, eigene Erweiterungs-ID → Allowlist), Release-Zip in `release.yml` (Vorschlag in [howto/browser-extension.md](howto/browser-extension.md)) offen; mehrstufige Logins und Felder in geschlossenen Shadow-Roots werden nicht erkannt.
- Android: Autofill-Dienst (Folge-PR geplant, Notiz in [ROADMAP.md](ROADMAP.md)); bis dahin Kopieren mit sensibler Zwischenablage, per Erweiterung gespeicherte Einträge kommen per Sync aufs Handy.
- Google-Login auf Android, zweiseitiger Kalender-Sync, FinTS/PSD2, Mail-Body-Parsing.
- Spotify in der Android-App ([spotify.md](features/spotify.md)), natives Android-Share-Target für die APK.
- Windows-Binaries ohne Authenticode-Zertifikat (SmartScreen-Warnung); Pre-Update-Backups liegen im `%APPDATA%`-Ordner, auch im portablen Modus.
- Providerdaten (Modellnamen, Preise, Limits, CORS aus der PWA), Bankdatei-Spaltennamen und Launcher-Adressen sind unverifiziert (siehe [MANUAL-TESTS.md](MANUAL-TESTS.md)).
- Geräteverhalten der nativen Shells (Windows Hello, Android-Keystore/Biometrie, Update-Austausch, Push) nur von Hand prüfbar.
- Einrichtungsassistent: keine automatischen lokalen Backups, keine App-Sperre, kein Screenshot-Schutz-Schalter (gibt es in der App nicht; der Assistent zeigt nur Vorhandenes). Kein Ollama-CORS-Workaround im Browser (Erkennung ist Best-Effort). Hinweise zu genauen Alarmen/Akku-Optimierung sind nur Text (keine Plugin-API geprüft/gebaut). Wochenstart nur im Kalender (KI-Zeiträume rechnen weiter mit Montag).
- Supporter-Modus: Webhook-Dienst ist gebaut, aber noch **nicht deployt** (Anleitung: [services/supporter-webhook/README.md](../services/supporter-webhook/README.md)); bis dahin Codes per CLI von Hand ([howto/supporter.md](howto/supporter.md)). Icon-Varianten (Android-Activity-Alias, Tray) bewusst nicht gebaut.

## Bekannte Probleme / Hinweise

- TypeScript ist auf 6.0.x gepinnt (typescript-eslint unterstützt `<6.1`).
- Aus PR #2 zurückgestellte Vorschläge: TypeScript 7 / `@types/node` 26, Vitest-`node`-Projekt für reine Logiktests, `windows`-Crate 0.61 → 0.62 (nur per CI prüfbar). `serde_json` bleibt: `tauri::generate_context!` braucht es.
- Der Android-Keystore wurde am 07.10. neu angelegt (altes Passwort verloren): v0.3.1-Installationen lassen sich nicht aktualisieren, vorher Backup in der App, deinstallieren, neu installieren, Backup einspielen.
- Release-Dateinamen: Die Rust-/TS-Allowlists (`PORTABLE_ASSETS`, `APK_ASSET_PAIRS`) nennen den Altnamen noch, harmlos, später entfernbar. Optional: MCP-Variablen `NEMO_TOKEN/NEMO_URL` als Alias zu `TASCHENMESSER_*`.
- Vorschlag offen (aus PR #3): ToDo-Board mit Listen als Spalten.
- Vor dem nächsten Release: Docker-Image des Sync-Servers einmal bauen und starten (Node 26 als Toolchain, [decisions/distribution.md](decisions/distribution.md)).
- Versionsnummern (Stand 2026-12-19): Tags, `releases/latest`, `web/package.json` und `CHANGELOG.md` stehen einheitlich auf `1.1.0`.

## Modul-Review 2026-10-01

Zielbild B ist umgesetzt (Pakete 1–6 auf `develop` gemergt, Paket 7 Passwort-Check mit optionalem Datenleck-Abgleich in `accounts` gebaut); offen sind die Roadmap-Punkte ohne Datum (K3 Anhänge in Sync/Backup, M2 Kalender ziehen/ändern, M3 Budget-Übertrag, Nachrichten als optionale Erweiterung): [product/MODULE-PLAN.md](product/MODULE-PLAN.md).

## Nächste sinnvolle Schritte

Neben CHATS „Wartet auf Sven“ und der Liste oben: Kaltstart/Precache weiter verbessern, [perf/COLD-START-2026-10.md](perf/COLD-START-2026-10.md).

## Fertig (eine Zeile je Release; Details: [CHANGELOG](../CHANGELOG.md), Arbeitsprotokoll bis 0.3.1: [archive/2026-10/STATUS-done-until-0.3.1.md](archive/2026-10/STATUS-done-until-0.3.1.md))

- `v0.2.0` (2026-09-30): Phasen 1–13 (Fundament bis Passwort-Tresor, Sync/Backup, KI-Assistent + Router, Tauri-Shell, Releases, Selbst-Update), KI-Import (JSON, lokale Import-API, `mcp/`).
- `v0.3.0-beta.1` (2026-09-30) / `v0.3.0` (2026-10-01): Nemo-Rebranding, Einrichtungsassistent, Schnell erfassen, Datenträger/Systeminfo (Windows), Vorrat, Zeiterfassung, Geschenkideen, Werkzeuge, flaches Design „Klar“, Übersicht + Widgets, Dev-Preview, MIT.
- `v0.3.1` (2026-10-01): neue Wortmarke, Clownfisch-Icon, Sicherheits-/Abhängigkeitskorrekturen.
- `v1.0.0` (2026-12-14): erstes stabiles Release mit neuem Updater-Schlüssel und Android-Zertifikat (#1599, #1632).
- `v1.1.0` (2026-12-18, aktuell): Übersicht in Endgröße, Planer-Erinnerungen und Wochenziele, Einrichtung ohne Supporter-Schritt (#1666).
- Seit `v1.1.0` auf `develop`: siehe „Abgeschlossene Runden“ oben und [CHANGELOG](../CHANGELOG.md).
