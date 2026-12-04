# Tresor

_Beide Geräte: egal welches · [index](../../MANUAL-TESTS.md)_


### Tresor: Abgleich mit Datenlecks (`feat/vault-breach-check`)

LK-1. _Aus (Standard):_ Tresor → „Passwörter prüfen“; Einstellungen → Verbindungen → Protokoll zeigt keine Anfrage an api.pwnedpasswords.com. ☐
LK-2. _An:_ Einstellungen → Sicherheit → Abgleich mit Datenlecks einschalten; Eintrag mit Passwort „password“ anlegen; „Passwörter prüfen“ → Eintrag steht unter „In einem bekannten Datenleck gefunden“; Protokoll zeigt Anfragen als „Tresor: Abgleich mit Datenlecks“ (nur Host, 5 Zeichen im Pfad werden nicht gespeichert). ☐
LK-3. _Netzwerk sperren:_ Sperre an → Prüfung zeigt „nicht verfügbar“, Stärke/Wiederverwendung/Alter erscheinen trotzdem. ☐

### Haushalt & Tresor (Branch `feat/household-vault-identity`) – nur auf Geräten prüfbar

- **HT6 Tresor-Kopf:** Passwörter entsperren: „Entsperrt“ mit „Sperrt automatisch in etwa n Min.“, nach Inaktivität „Gesperrt“; Ruhig-Modus und „weniger Bewegung“: nichts bewegt sich. „Passwörter prüfen“ zeigt nur Titel, nie ein Passwort. ☐
- **HT7 Notfallblatt:** „Notfallblatt“ → „Als Datei speichern“, Datei öffnen und drucken: Schritte, Datum, Anzahl, kein Geheimnis. ☐

### Identität v3: Haushalt und Tresor (Paket 1) – nur von Hand prüfbar

- **HV4 Tresor-Sperre:** Passwörter entsperren, ruhig liegen lassen: der Kopf zählt „sperrt in n Min.“ herunter und sperrt dann; Gruppen-Reiter bleiben nach dem Entsperren erhalten.
