# Spotify

_Konten nötig (Google, Spotify, Ko-fi) · [index](../../MANUAL-TESTS.md)_


### Links, Teilen, Lesezeichen (Phase 13, Schritt 6)

LT-L5. _Spotify:_ gebaut als Verbindung mit „Läuft gerade“-Zeile (Handtests S1–S4 unten bei „Spotify“). ☐

### Spotify-Verbindung (Windows-App, eigenes Spotify-Konto) – nur von Hand prüfbar

Vorher: App im Developer Dashboard anlegen, Redirect-URI `http://127.0.0.1:38417/callback`, eigenes Konto unter „User management“, Client ID in Nemo einfügen ([user/spotify.de.md](../../user/spotify.de.md)).
S1. _Echter Login:_ Einstellungen → Verbindungen → Spotify → Verbinden: Browser öffnet Spotify, nach „Zustimmen“ zeigt die Ergebnisseite „Anmeldung ist abgeschlossen“, Status „Verbunden“. Spiele in Spotify etwas ab: auf der Übersicht erscheint binnen etwa 30 s „Läuft gerade: Titel – Interpret“; der Titel öffnet Spotify im Browser. Spotify stoppen: die Zeile verschwindet. ☐
S2. _Pause/Weiter/Nächster (Premium-Konto):_ Knöpfe in der Zeile steuern den Player (Pause → „Pausiert: …“, Weiter, Nächster wechselt den Titel). Nemo minimieren: keine regelmäßigen Anfragen (die Zeile fragt nur bei sichtbarer App). ☐
S3. _Ohne Premium (kostenloses Konto):_ Pause klicken: einmal Hinweis „Steuern braucht Spotify Premium.“, Knöpfe weg, Anzeige bleibt; nach Neustart keine Knöpfe, kein zweiter Hinweis. ☐
S4. _Port belegt:_ ein anderes Programm auf Port 38417 starten (z. B. `python -m http.server 38417 --bind 127.0.0.1`), Verbinden klicken: Meldung „Port belegt …“, der Browser öffnet sich nicht; Programm beenden, erneut Verbinden klappt. Danach Trennen: Zeile weg. ☐
S5. _Musik in der Fokus-Runde (Premium-Konto, Spotify offen auf dem PC):_ beim Verbinden „Playlists“ ankreuzen; Einstellungen → Fokus & Aufmerksamkeit → Weitere Einstellungen → „Musik in der Fokus-Runde“ → „Playlist starten“, eine Playlist wählen. Fokus-Runde starten: die Playlist beginnt; „Fertig“ oder Zeit um: Pause. Spotify schließen und neu starten: Runde läuft normal weiter, Zeile „Musik: nicht erreichbar“. Mit „Beim Start weiterspielen“: pausierte Wiedergabe läuft los, nichts Neues startet. ☐
S6. _Spotify in der PWA (Handy oder PC im Browser, https-Adresse):_ im Developer Dashboard zusätzlich `<deine Nemo-Adresse>/oauth/callback` als Redirect-URI eintragen (steht auch auf der Spotify-Karte); Client-ID speichern, „Verbinden“: die Seite wechselt zu Spotify und kommt zurück, Karte zeigt „Verbunden“, „Läuft gerade“ erscheint. Falls es nach der Rückkehr „Fehler“ zeigt: Browserkonsole auf CORS-Meldungen für `accounts.spotify.com/api/token` oder `api.spotify.com` prüfen und melden. ☐
S7. _Spotify-Player (echtes Konto, Premium, Spotify offen):_ beim Verbinden „Playlists“, „Lieblingssongs“ und „Zuletzt gehört“ ankreuzen. Karte „Läuft gerade“ antippen: Playlist öffnen (alle Titel, Cover, Dauer) – es spielt nichts; Titel antippen: er spielt, danach geht die Playlist weiter. ♥ bei einem Titel: er erscheint in Spotify unter „Lieblingssongs“; nochmal tippen: weg. ⋯ → Warteschlange: der Titel kommt als Nächstes/danach. Titel ausblenden: er verschwindet nur hier, in Spotify bleibt er; „Abspielen“ überspringt ihn. Geräte-Menü: Wiedergabe wechselt auf ein anderes Gerät. Falls Playlist-Inhalte leer bleiben: Spotify hat die Playlist-Felder geändert, bitte melden (Parser: `connectors/spotify/browse.ts`). ☐

### Wissen, Medien, Dienste (Branch `feat/knowledge-media-depth`) – nur auf Geräten prüfbar

- **W2 Spotify Playlists (PWA/PC):** in Verbindungen „Playlists bearbeiten“ einschalten (neue Anmeldung), im Track-Menü „Zu Playlist hinzufügen …“: bestehende Liste und neue Liste; prüfen, ob `/items` oder der Rückfall `/tracks` greift; Tastenkürzel (Leertaste, Umschalt+←/→, L, /) und ihr Schalter in den Modul-Einstellungen. ☐

### Modul-Rahmen, Wetter und Musik (Branch `feat/module-shell-identity`) – nur auf Geräten prüfbar

- **MR-M2 Spotify ohne Gerät (Windows und Android):** Spotify auf allen Geräten beenden, Modul „Musik“ öffnen: „Gerade läuft nichts“, die Geräteliste, „Spotify-App öffnen“ (öffnet die App, wenn das System das `spotify:`-Schema kennt, sonst nichts Schlimmes) und „Im Browser öffnen“ (Webplayer). Ein Gerät mit „Hier abspielen“ wählen: Musik startet dort. Ohne Premium steht der Hinweis, ohne die Knöpfe. ☐
- **MR-M3 Coverfarbe:** Titel mit sehr hellem und mit sehr dunklem Cover abspielen: der Kopf der Musik-Seite wird in der Coverfarbe getönt, die Schrift bleibt gut lesbar (hell und dunkel). ☐
- **MR-M6 Musik schaltet sich beim Verbinden ein:** Spotify unter Verbindungen verbinden: „Musik“ ist danach aktiv (Hinweis „Jetzt aktiv“), erscheint unter Wissen und als Widget. Wer „Musik“ in der Bibliothek ausgeschaltet hat und neu verbindet, bekommt es nicht wieder eingeschaltet. ☐

### Identität v3: Medien und Dienste (Paket 3) – nur von Hand prüfbar

- **MD3 Musik:** Warteschlange neben der Liste, sobald die Seite breit genug ist; Cover-Kopf unverändert.

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H15. _Konten:_ Chat mit echtem KI-Anbieter (eine Frage zu den eigenen Terminen), Musik mit Spotify (Wiedergabe, dann Netz aus: klare Fehlermeldung statt „Gerade läuft nichts.“), Mail mit echtem Gmail. ☐
