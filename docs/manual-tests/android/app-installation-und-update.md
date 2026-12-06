# App: Installation und Update

_Android · [index](../../MANUAL-TESTS.md)_


### Release 0.3.1 prüfen

RL-R2. _Android-APK als Update_ (`Nemo.apk`) über eine bestehende 0.2.0-Installation installieren: Daten bleiben, Share-Ziel und Benachrichtigungs-Symbol funktionieren. ☐

### Nemo: Umbenennung und Design

N2. _Android-APK als Update über die bestehende Installation:_ App-Name „Nemo“, neues Icon, alle Daten da, Tresor entsperrbar. Adaptives Icon (runde/eckige Launcher-Maske, Fisch nicht abgeschnitten), Themed-Icon (Android 13+ einfarbig), Benachrichtigungs-Icon in der Statusleiste (`ic_notification` – prüfen, ob es das Tauri-Notification-Plugin wirklich nutzt), Splash.

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM12 PWA offline:** PWA einmal online öffnen, Flugmodus, dann App + benutztes Werkzeug + Tresor-Stärke öffnen ([perf/COLD-START-2026-10.md](../../perf/COLD-START-2026-10.md)). (Runde T1–T6, #341–#349; vgl. BP1) ☐

### Launch-Review: Handtests (aus STATUS verschoben, 2026-11-10; Bericht [security/LAUNCH-REVIEW-2026-10-06.md](../../security/LAUNCH-REVIEW-2026-10-06.md))

LR3. _Android-APK-Update_ → ersetzt durch SEC-6.

### Sicherheitskontrolle 2026-11: Handtests am Android-Handy (Bericht [security/LAUNCH-REVIEW-2026-11.md](../../security/LAUNCH-REVIEW-2026-11.md))

SEC-6. _APK-Update: nur die echte Datei wird installiert (S13, T3):_ (1) Normales Update N → N+1 über Einstellungen → Updates → installiert, Daten bleiben. (2) Fremd signierte APK: am PC `Nemo.apk` herunterladen, einen Wegwerf-Schlüssel erzeugen (`keytool -genkeypair -keystore wegwerf.jks -alias a -keyalg RSA -validity 1 -storepass wegwerf -dname CN=Test`) und die Datei damit neu signieren (`apksigner sign --ks wegwerf.jks --ks-pass pass:wegwerf --out fremd.apk Nemo.apk`, Android-SDK-Build-Tools), aufs Handy kopieren, antippen. → Erwartet: Android meldet „App nicht installiert“ (Signatur passt nicht); Nemo und seine Daten bleiben. (3) Falsche Prüfsumme: am Gerät ohne Eingriff ins Netz nicht auslösbar; nur wenn ein Proxy zur Hand ist, der `…apk.sha256` verändert → erwartet „Prüfsumme stimmt nicht“, kein Installer. Sonst im Release-Issue „nicht geprüft“ vermerken. (4) S13 Weg D: nur mit einem Proxy, der `Nemo.apk` und `Nemo.apk.sha256` durch eine fremde App (anderer Paketname) samt passender Prüfsumme ersetzt → Erwartet: „Die heruntergeladene Datei gehört nicht zu dieser App – sie wurde deshalb nicht installiert.“, kein System-Installer. Sonst „nicht geprüft“ vermerken; im Normalfall (1) muss das Update weiter ohne Meldung durchgehen. ☐
SEC-13. _Sperrbildschirm und Zwischenablage (NS6, NS8/V4; Paket 9):_ Handy mit Android 8 oder neuer. Android so lassen, wie es kommt („Alle Benachrichtigungsinhalte anzeigen“). (1) NS6: Erinnerung mit erkennbarem Titel in 2 Minuten anlegen, Handy sperren, abwarten → Erwartet: sie klingt, auf dem Sperrbildschirm erscheint nichts von Nemo; nach dem Entsperren steht sie in der Leiste. Mit „Ruhe“ an: kein Ton, nichts auf dem Sperrbildschirm, nach dem Entsperren in der Leiste. In Android → Apps → Nemo → Benachrichtigungen stehen die Kanäle „… (Sperrbildschirm verborgen)“. (2) Einstellungen → Benachrichtigungen → „Inhalt auf dem Sperrbildschirm zeigen“ an (die Suche findet „Sperrbildschirm“), Schritt (1) wiederholen, auch mit „Ruhe“ → Erwartet: Titel und Text stehen auf dem Sperrbildschirm; stellt man in Android „Sensible Inhalte ausblenden“ ein, nur noch „Nemo“ ohne Text. Am PC und im Browser gibt es den Schalter nicht. (3) NS8: im Tresor ein Passwort kopieren (Android 13+) → Erwartet: die Vorschau unten links zeigt Punkte statt des Passworts; am PC (Windows) erscheint es nicht im Zwischenablage-Verlauf (Win+V). (4) NS5: ein zweites Android-12+-Handy mit dem ersten per Geräteumzug („Daten kopieren“ beim Einrichten) verbinden → Erwartet: Nemo wird höchstens als App übernommen, ohne Einträge (die App startet leer); Umzug geht nur über Nemos eigene Sicherung. ☐
SEC-14. _Stabile App und Dev-Preview bleiben getrennt (P2):_ Schritte (1) und (2) aus SEC-7 in der Android-App wiederholen (Release-Kandidat). Dann `Nemo-dev.apk` von Hand installieren → Erwartet: sie erscheint als zweite App „Nemo Dev“ mit eigenen Daten, die stabile App bleibt unverändert. (NS3 ist behoben, Paket 4: die stabile App lehnt Dev-Preview-Adressen im Installer selbst ab; von Hand nicht auslösbar, der Rust-Test `the_stable_app_never_takes_the_dev_preview_apk` prüft es.) In der Dev-Preview „Jetzt prüfen“ → Erwartet: sie lädt und installiert weiterhin ihre eigene `Nemo-dev.apk`. ☐
SEC-15. _Gelöschte Erinnerung bleibt still, Neustart (Android, `fix/android-scheduled-reminders`):_ (1) Zwei Erinnerungen in 3 und 5 Minuten anlegen, App schließen, wieder öffnen, die erste löschen, App schließen → Erwartet: die gelöschte kommt **nicht**, die zweite kommt. (2) Erinnerung in 10 Minuten anlegen, Handy neu starten, Nemo **nicht** öffnen → notieren, ob sie kommt (erwartet heute: nein, bekannte Grenze des Plugins 2.7.0, `docs/features/android-scheduled-reminders.md`). (3) Wie (2), aber nach dem Neustart Nemo einmal öffnen und schließen → Erwartet: sie kommt. (4) Erinnerung in 2 Minuten anlegen, kommen lassen, **nicht** antippen; dann Nemo öffnen (oder 10 Minuten warten) → Erwartet: die Benachrichtigung bleibt in der Leiste. ☐

### Backlog-Ernte (`chore/backlog-harvest-2026-11`) – nur auf Geräten prüfbar

- **BK1 Android Auto Backup aus:** nach dem ersten CI-Build des Dev-Previews die APK installieren: `adb shell dumpsys package io.github.sgnemo.taschenmesser.dev | findstr /i ALLOW_BACKUP` zeigt kein `ALLOW_BACKUP`. Außerdem prüfen, dass der Schritt „Android manifest hardening“ im Job-Log steht und `usesCleartextTraffic` meldet. ☐
