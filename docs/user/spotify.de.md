# Musik (Spotify): verbinden, „Läuft gerade“ und Player

Nemo kann auf der Übersicht in einer ruhigen Zeile zeigen, was in Spotify läuft, und Pause/Weiter und Nächster anbieten. Nemo spielt selbst keine Musik ab. Funktioniert in der Windows-App und in der installierten PWA (Browser), noch nicht in der Android-App.

Du brauchst eine eigene, kostenlose Spotify-„App“ – einmalig ein paar Minuten:

1. Öffne das [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) und melde dich mit deinem Spotify-Konto an (Entwicklerbedingungen annehmen).
2. **Create app.** Name und Beschreibung sind frei. Bei *Redirect URIs* genau `http://127.0.0.1:38417/callback` eintragen (nicht `localhost`, kein Schrägstrich am Ende). Bei *APIs used* **Web API** ankreuzen. Speichern.
3. App öffnen → *Settings* → **User management**: dein eigenes Spotify-Konto hinzufügen (Name und E-Mail-Adresse dieses Kontos). Apps im Entwicklungsmodus funktionieren nur für dort eingetragene Konten.
4. **Client ID** kopieren (nicht das Secret – das braucht Nemo nicht).
5. In Nemo: *Einstellungen → Verbindungen → Spotify*, Client ID einfügen, speichern. **Anzeigen** (was läuft) wählen und, wenn du magst, **Steuern** (Pause, Weiter, Nächster).
6. **Verbinden** klicken. Der Browser öffnet Spotify (in der PWA geht die Seite selbst zu Spotify und kommt zurück); Zugriff erlauben. Danach zeigt Nemo auf der Übersicht „Läuft gerade: …“, sobald etwas läuft.

In der **PWA** (Browser oder aus dem Browser installiert) ist die Redirect-URI eine andere: Nemo zeigt sie auf der Spotify-Karte – es ist deine Nemo-Adresse plus `/oauth/callback`, zum Beispiel `https://deine-nemo-adresse/oauth/callback`. Trage genau diese in Schritt 2 ein (eine zusätzliche ist in Ordnung, die für Windows darf bleiben). Sie muss mit `https://` beginnen; `http://localhost` nimmt Spotify nicht an.

**Der Player** (Karte „Läuft gerade“ auf der Übersicht antippen): links deine Bibliothek (Lieblingssongs, Zuletzt gespielt, Warteschlange, Suche, alle Playlists), in der Mitte die geöffnete Liste mit allen Titeln, unten eine Leiste mit dem, was läuft, den Knöpfen, Lautstärke und Gerät.
- Ein Tipp auf eine **Playlist** öffnet ihre Titel – es spielt nichts, bis du einen Titel oder „Abspielen“ antippst. Ein Tipp auf einen Titel spielt ihn innerhalb seiner Playlist.
- **♥** speichert einen Titel in deinen Lieblingssongs (oder entfernt ihn). **⋯** legt ihn in die Warteschlange, blendet ihn in dieser Liste aus oder öffnet ihn in Spotify.
- **Ausblenden:** ein ausgeblendeter Titel verschwindet nur in Nemo aus der Liste; bei Spotify ändert sich nichts. „Abspielen“ überspringt ihn. „Ausgeblendete zeigen“ holt sie zurück.
- **Tab „Playlists“** (Musik-Seite): alle deine Playlists, eigene und gefolgte, als Cover. Suche nach Name oder Beschreibung, nur *Eigene* oder *Gefolgte* zeigen, nach Name oder Anzahl Titel sortieren. Mit *Playlists bearbeiten* legst du eine Playlist an, änderst Name und Beschreibung und entfernst Titel (*⋯ → Aus dieser Playlist entfernen*; *Rückgängig* legt ihn zurück).
- **Tab „Alben“:** deine gespeicherten Alben. Auf einer Albumseite merkt *Speichern* es sich in deinen Alben (braucht *Lieblingssongs*). *⋯ → Zu <Künstler>* und die Suche öffnen eine **Künstlerseite** mit den meistgehörten Titeln und den Alben.
- **Weiterhören** (Startansicht): die Playlists, Alben und Künstler, aus denen du zuletzt gehört hast; ein Tipp spielt dort weiter. *Zuletzt gespielt* ist in die Startansicht gewandert (*Alle anzeigen* öffnet die ganze Liste).
- **Schlaf-Timer** (*⋯* neben dem Titel): in 15–60 Minuten oder am Ende des Titels pausieren. Er läuft, solange Nemo offen ist; *Aus* beendet ihn. Im selben *⋯* stehen auch **Liedtext suchen** (öffnet genius.com im Browser) und *In Spotify öffnen*. Tasten: Umschalt+↑ / ↓ Lautstärke, S Zufall.
- **Folgen** (beim Verbinden *Folgen* ankreuzen): *Folgen* auf einer Künstlerseite; die Künstler, denen du folgst, stehen unter deinen Alben. Fremden Playlists folgst du in ihrem Kopf oder entfolgst ihnen dort (braucht *Playlists bearbeiten*).
- Zusätzliche Berechtigungen sind beim Verbinden freiwillig: *Playlists*, *Lieblingssongs* (lesen **und** speichern) und *Zuletzt gehört*. Wenn du schon verbunden warst, hake sie unter Verbindungen → Spotify an und verbinde neu.

Gut zu wissen:
- Steuern braucht Spotify **Premium**. Ohne Premium blendet Nemo die Knöpfe einmal mit einem kurzen Hinweis aus; die Anzeige funktioniert weiter.
- „Port belegt“: ein anderes Programm nutzt Port 38417. Schließe es und klicke erneut auf Verbinden – Nemo weicht nie auf einen anderen Port aus, weil Spotify die Adresse genau prüft.
- Optional: **Musik in der Fokus-Runde** (Einstellungen → Fokus & Aufmerksamkeit → Weitere Einstellungen, standardmäßig aus; braucht *Steuern*). Nemo kann beim Start weiterspielen oder eine deiner Playlists starten (beim Verbinden *Playlists* ankreuzen) und am Ende pausieren. Spotify wird nur zu Beginn und am Ende einer Runde angesprochen; klappt das nicht, läuft die Runde ganz normal weiter.
- Ein Tipp auf die Karte auf der Übersicht öffnet den **Player**: Zurück / Pause / Weiter, Zufall, Wiederholen, Position und Lautstärke sowie deine **Playlists**, deine **Lieblingssongs** (beim Verbinden *Lieblingssongs* ankreuzen) und eine **Suche**. Zum Abspielen braucht es *Steuern* und Premium. Die Karte lässt sich unter *Anpassen → Karten → Läuft gerade (Spotify)* ausschalten. Das Cover kommt von Spotifys Bild-Server; die Suchbegriffe gehen nur an Spotify.
- Nemo fragt etwa alle 30 Sekunden bei Spotify nach, nur solange die App offen und sichtbar ist. Titel und Interpret bleiben auf diesem Gerät: kein Sync, keine KI, keine Fehlerberichte.
- Trennen jederzeit unter *Verbindungen → Spotify*: Das löscht die Anmeldung auf diesem Gerät. Spotify bietet der App keinen Widerruf ihres Zugriffs, entziehe ihn deshalb auch in deinem Spotify-Konto (*Apps verwalten*).
- Spotify kann die Regeln für Entwickler-Apps ändern; wenn die Verbindung nicht mehr geht, schau zuerst ins Dashboard.
