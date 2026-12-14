[English](sync.md) | **Deutsch**

# Synchronisation

## Im Heimnetz mit deinem PC (ohne Server)

Die Windows-App kann selbst der Abgleich-Punkt sein. Handy und PC gleichen sich ab, sobald beide im selben WLAN sind und Nemo auf dem PC läuft.

1. **PC:** _Einstellungen → Sync & Backup → Gerät koppeln_. Ein QR-Code erscheint (beim ersten Mal fragt Windows, ob Nemo in privaten Netzen erreichbar sein darf: _Zulassen_). Hält Windows dein Netz für öffentlich, zeigt Nemo statt des Codes den Weg zu _Privat_; danach erscheint der Code von selbst.
2. **Handy:** _Einstellungen → Sync & Backup → Mit PC koppeln_, Kamera erlauben, Code scannen.
3. Beide zeigen denselben 6-stelligen Code. Am PC: _Koppeln_.

Nichts wird eingetippt. Die Daten bleiben Ende-zu-Ende verschlüsselt; der PC nimmt Verbindungen nur im Heimnetz an (nie in öffentlichen Netzen), und nur gekoppelte Geräte kommen herein. Am PC siehst du die gekoppelten Geräte und kannst jedes lösen; unter _Weitere Einstellungen_ gibt es _Schlüssel erneuern_ und _Abgleich im Heimnetz ausschalten_. Das Handy gleicht ab, wenn die App geöffnet wird oder nach vorne kommt; Abgleich bei ganz geschlossener App ist noch nicht gebaut. Bekommt der PC im Heimnetz eine neue Adresse (etwa nach einem neuen Router), wartet das Handy weiter: am Handy die Kopplung lösen und neu koppeln.

Ein eigener Server (unten) geht weiterhin: auf PC und Handy liegt er eingeklappt unter _Eigener Server (erweitert)_. Ein Weg pro Gerät: erst den einen trennen, dann den anderen nutzen. Ein Gerät am eigenen Server bietet _Vom Server auf das Heimnetz umstellen_: erst eine Sicherung, dann die Liste der Geräte, die der Server noch kennt (jedes lässt sich dort sperren – sie gleichen weiter über den Server ab, bis du sie auch umstellst), dann Trennen; deine Daten bleiben auf dem Gerät, danach koppelst du wie gewohnt.

## Eigener Sync-Server

Ein kleiner Node-Server (Fastify + SQLite) mit Token-Authentifizierung. Er speichert pro Feld nur den Wert mit dem
größten Zeitstempel („letzte Änderung gewinnt“); das Zusammenführen passiert in der App. Betrieb im LAN oder über
Tailscale.

## Mit Docker (empfohlen, auch für NAS)

```bash
cd server
cp .env.example .env            # SYNC_TOKEN setzen (mind. 16 Zeichen)
docker compose up -d --build
```

Das Image baut auch die PWA und liefert sie mit aus: die App ist danach unter `http://<host>:8787` erreichbar. Die
Daten liegen im Volume `sync-data`.

Ein Token erzeugen:

```bash
node -e "console.log(require('crypto').randomBytes(24).toString('base64url'))"
```

## Ohne Docker (z. B. Windows-PC)

```bash
cd web && npm install && npm run build          # optional: PWA mit ausliefern
cd ../server && npm install && npm run build
# PowerShell:
$env:SYNC_TOKEN = "<dein-token>"; $env:WEB_DIR = "../web/dist"; npm start
# bash:
SYNC_TOKEN=<dein-token> WEB_DIR=../web/dist npm start
```

## Konfiguration (Umgebungsvariablen)

| Variable                     | Bedeutung                                                                                                                                                                                          | Standard                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `SYNC_TOKEN` / `SYNC_TOKENS` | Zugangstoken(s), mind. 16 Zeichen, mehrere kommagetrennt. **Pflicht**                                                                                                                              | –                                          |
| `PORT`, `HOST`               | Adresse des Servers                                                                                                                                                                                | `8787`, `0.0.0.0`                          |
| `DB_PATH`                    | SQLite-Datei                                                                                                                                                                                       | `./data/sync.db` (Docker: `/data/sync.db`) |
| `WEB_DIR`                    | gebaute PWA (`web/dist`), wird mit SPA-Fallback ausgeliefert                                                                                                                                       | aus                                        |
| `CORS_ORIGINS`               | erlaubte Origins, kommagetrennt (`*` = alle). Nur nötig, wenn die PWA von einer anderen Adresse als der Server geöffnet wird; die mitgelieferte PWA und die Windows-/Android-App brauchen es nicht | aus                                        |
| `RATE_LIMIT`                 | Anfragen pro Minute und Adresse (ganze Zahl ≥ 1, sonst startet der Server nicht)                                                                                                                   | `600`                                      |
| `AUTH_FAILURE_LIMIT`         | fehlgeschlagene Anmeldungen pro Adresse und Minute, bevor sie gesperrt wird (ganze Zahl ≥ 1)                                                                                                       | `20`                                       |
| `TRUST_PROXY`                | `true` nur hinter deinem eigenen Reverse Proxy: Limits zählen dann die echte Adresse aus `X-Forwarded-For`                                                                                         | `false`                                    |
| `BIND_ADDRESS`               | nur Docker: Adresse, auf der der Port freigegeben wird (`127.0.0.1` = nur dieser Rechner)                                                                                                          | alle Adressen                              |
| `BACKUP_DIR`                 | nur Backup (`node dist/backup-cli.js`): Ordner für die Kopien                                                                                                                                      | `./data/backups`                           |
| `BACKUP_KEEP`                | nur Backup: wie viele Kopien bleiben                                                                                                                                                               | `7`                                        |

`PORT` muss eine ganze Zahl von 1 bis 65535 sein. Eine falsche Zahl (z. B. `RATE_LIMIT=6OO`) bricht den Start
mit einer Meldung ab, die die Variable nennt.

Hinter deinem eigenen Reverse Proxy (nginx, Caddy …) erlaube Anfragen bis mindestens 8 MB (nginx:
`client_max_body_size 8m;`, Standard ist 1 MB). Mit einer kleineren Grenze bleibt ein großer Eintrag nur auf
seinem Gerät, und in der Browser-App kann eine abgelehnte Anfrage wie ein Netzwerkfehler aussehen, der den
Abgleich aufhält.

## Von unterwegs: Tailscale und HTTPS

Eine über **HTTPS** geöffnete PWA darf einen reinen `http://`-Server nicht ansprechen (Mixed Content), und Service
Worker/Installation brauchen HTTPS. Am einfachsten: den Server (der die PWA gleich mit ausliefert) per Tailscale
freigeben, damit Handy und PC dieselbe HTTPS-Adresse nutzen:

```bash
tailscale serve --bg 8787       # je nach Tailscale-Version; HTTPS-Zertifikate im Tailnet aktivieren
# → https://<gerät>.<tailnet>.ts.net
```

Mit Docker zusätzlich `BIND_ADDRESS=127.0.0.1` in `.env` setzen: Der Server antwortet dann nur auf diesem
Rechner (und über Tailscale), nicht unverschlüsselt im LAN; verbinde dich dann nur über die Tailscale-Adresse.

Diese Adresse auf dem Handy und am PC öffnen, die PWA von dort installieren und in den Einstellungen unter
**Synchronisation** verbinden (die Adresse wird automatisch vorgeschlagen). Im LAN ohne HTTPS funktioniert der Sync,
wenn die App selbst per `http://` (oder `localhost`) geöffnet wurde.

## Push-Benachrichtigungen (optional)

Ohne Push erscheinen Erinnerungen nur, solange die App geöffnet ist. Mit **Web Push** schickt dein Sync-Server sie auch bei geschlossener
App (Windows/Android Chrome/Edge; braucht HTTPS, z. B. über Tailscale, und einen Browser mit Push-Dienst). Aktivieren:
_Einstellungen → Benachrichtigungen → Push aktivieren_ (die App muss mit dem Sync-Server verbunden sein).

- Die App lädt die anstehenden Benachrichtigungen der nächsten 14 Tage (Zeitpunkt, Titel, Text) zum Server hoch und hält sie aktuell;
  der Server sendet sie zum Zeitpunkt über den Push-Dienst des Browsers (Google/Mozilla/Microsoft sehen nur verschlüsselte Nachrichten).
- Mit **Ende-zu-Ende-Verschlüsselung** sind Titel und Text auch für den Server verschlüsselt (der Service Worker entschlüsselt sie).
- Die VAPID-Schlüssel erzeugt der Server beim ersten Start und speichert sie in der Datenbank; optional `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (siehe `server/.env.example`). Der Button „Test über den Server senden“ prüft die ganze Kette.
- Ein Gerät, das die App gerade offen hat, zeigt die Benachrichtigung nur einmal (gleicher Tag wie die lokale Erinnerung).

## In der App verbinden

_Einstellungen → Sync & Backup_: Server-Adresse und Token eingeben, optional **Ende-zu-Ende-Verschlüsselung** mit
einem Passwortsatz (mind. 12 Zeichen, am besten mehrere Wörter) einschalten; die Verschlüsselung ist beim ersten Verbinden
vorausgewählt. Danach synchronisiert die App beim Start, jede Minute, nach lokalen
Änderungen und wenn sie wieder online/sichtbar wird; der Status steht in den Einstellungen und als Symbol oben.

- **Verschlüsselung:** Werte werden auf dem Gerät mit AES-256-GCM verschlüsselt (Schlüssel aus dem Passwortsatz mit
  Argon2id, 64 MiB Speicher, 3 Durchgänge; die Parameter stehen mit dem Salt auf dem Server). Der Server sieht Sammlung, Datensatz-ID, Feldname und Zeitstempel – **nicht** die Inhalte.
  Weitere Geräte treten mit demselben Passwortsatz bei. Ohne Passwortsatz sind die Daten **nicht** wiederherstellbar.
  Wird die Verschlüsselung auf einem aktuellen Server eingerichtet, bindet sie außerdem jeden Wert an seinen
  Zeitstempel, damit der Server keine alten Werte zurückspielen kann; dann braucht jedes Gerät die aktuelle
  App-Version – eine ältere meldet nur einen Serverfehler, bis sie aktualisiert ist.
  Verschlüsselung lässt sich nur auf einem leeren Server einschalten; enthält der Server schon Klartext-Daten, bietet
  die App an, ihn zurückzusetzen (das löscht alle Serverdaten; die Geräte laden ihre Daten danach erneut hoch).
  Die App-Versionen, die jedes Gerät beim Verbinden meldet, zählen dabei nicht als Daten; sie bleiben auf dem Server lesbar.
- **Zugangsdaten** (Token, Schlüssel) bleiben lokal in der Datenbank des Browsers, werden nie synchronisiert und nie
  in ein Backup geschrieben. Eine Ausnahme: Beim Koppeln eines Geräts für den Abgleich im Heimnetz geht der
  Datenschlüssel einmal, verschlüsselt, an dieses Gerät.
- **Neuer oder zurückgesetzter Server:** die App erkennt das und lädt alle lokalen Daten hoch.
- **Trennen** beendet nur den Sync auf diesem Gerät, lokale Daten bleiben.
- **Geräte:** Jedes Gerät bekommt ein eigenes Token. Unter _Geräte_ kann jedes verbundene Gerät ein anderes
  **sperren** (z. B. ein verlorenes Handy). **Wieder zulassen** hebt die Sperre auf und braucht das Server-Token
  (`SYNC_TOKEN`), das einmal genutzt und nicht gespeichert wird; ein gesperrtes Gerät, das sich mit dem
  Server-Token neu verbindet, ist ebenfalls wieder zugelassen. Das zugelassene Gerät synchronisiert beim
  nächsten Start oder mit _Jetzt synchronisieren_ wieder.

Backups (Datei, verschlüsselt, automatisch): [Backup](backup.de.md).
