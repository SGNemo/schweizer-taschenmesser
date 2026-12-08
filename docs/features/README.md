# Feature notes

| File                                                             | What                                                                                                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| [backup-sync.md](backup-sync.md)                                 | encrypted backups, backup check, restore flow, automatic backups (also referenced from `server/src/backup.ts`)                         |
| [quick-capture.md](quick-capture.md)                             | Schnellerfassung: create entries in seconds with a local parser (German text)                                                          |
| [voice.md](voice.md)                                             | push-to-talk voice input: platform check, key, privacy, code                                                                           |
| [repeat-reminders.md](repeat-reminders.md)                       | Ruhig wiederholen: unanswered reminders come back until Erledigt/Später, with calm limits                                              |
| [android-scheduled-reminders.md](android-scheduled-reminders.md) | Android alarms: plugin 2.7.0 stores no scheduled notices (`pending()` empty, no reboot restore); Nemo's own id list, upstream proposal |
| [focus-aids.md](focus-aids.md)                                   | Fokus- und Aufmerksamkeitshilfen: Diagnose, Entscheidungen, Pakete 1–4, Mockups                                                        |
| [game-mode.md](game-mode.md)                                     | Zock-Modus: leise Erinnerungen im Vollbild-Spiel, eigener Ton, Erkennung nur Ja/Nein                                                   |
| [shortcuts.md](shortcuts.md)                                     | key map: `T` chords for tools, rebindable F-keys, settings table, `?` sheet                                                            |
| [screenshot.md](screenshot.md)                                   | Bildschirmfoto tool: capture flow, pause, copy/save/share, platform check                                                              |
| [spotify.md](spotify.md)                                         | Spotify connector: "Läuft gerade" line, fixed redirect port, scopes, errors, privacy, what Android needs                               |
| [maps.md](maps.md)                                               | Karten & Orte: Orte, Routen, Karte, Ortssuche, was das Gerät verlässt                                                                  |
| [weather.md](weather.md)                                         | Wetterzeile auf der Übersicht: Verhalten, Cache, was das Gerät verlässt, CORS                                                          |
| [import-todos.md](import-todos.md)                               | ToDo import from Todoist CSV / Google Tasks JSON: where to export, what is read, calm rules                                            |
| [bank-import.md](bank-import.md)                                 | Kontoauszug-Import: OFX/QIF/CAMT/CSV, Bank-Vorlagen, Spaltenzuordnung, Regeln, Rechnung → Buchung, Preis erhöht                        |
| [import-v2.md](import-v2.md)                                     | Umzug v2: inventory of sources × support, gaps, one-sheet flow, TickTick/vCard/bookmarks                                               |
| [notes-import.md](notes-import.md)                               | Notizen-Import: Markdown/Obsidian und Google Keep, Parser, Dedupe, Grenzen                                                             |
| [news-proposal.md](news-proposal.md)                             | News: proposal for a returning optional module (not built)                                                                             |
| [connection-log.md](connection-log.md)                           | Verbindungsprotokoll + "Netzwerk sperren": network inventory, design (draft)                                                           |
| [partner-share.md](partner-share.md)                             | "Mit Partner teilen" without a server: QR/file, pairing code, packages (draft)                                                         |
| [first-run-setup.md](first-run-setup.md)                         | First run in 3 questions: measurement, target flow, per-finding changes (QA package P1)                                                |
| [disk-live-scan.md](disk-live-scan.md)                           | Dieser PC: live scan – one calm status line, map and list grow while the scan runs, pending folders, poll vs. event numbers            |
| [map-own.md](map-own.md)                                         | Own offline map from OSM data (phase 0): sources, builder, renderer, storage, levels, progress, packages, open questions               |
| [fitness.md](fitness.md)                                         | Fitness module (concept): training log + rough kcal, one module in Haushalt, data model, quick capture, packages                       |
| [clock.md](clock.md)                                             | Uhr: places with their time (package 1 done), follow-ups, next packages (Wecker, Besprechungsplaner, Wetter je Ort)                    |
| [chat-playground.md](chat-playground.md)                         | Chat playground: personal profiles (stage 1, decided) and LoRA feasibility (stage 2, open)                                             |
