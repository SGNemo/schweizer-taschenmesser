# Einstellungen

_Android · [index](../../MANUAL-TESTS.md)_


### Einstellungen neu (Kategorien, Über Nemo) – nur auf echter Hardware prüfbar

EN-E2. _Android:_ Einstellungen öffnet die Kategorien-Liste, eine Kategorie öffnet den Inhalt, die Zurück-Geste führt zur Liste; große Touch-Ziele. ☐

### Einstellungen v2 (Paket 1) – nur von Hand prüfbar

- **SO1 Handy, zwei Ebenen:** Einstellungen öffnen: Karten oben, Kategorienliste darunter; eine Karte antippen, in der Kategorie „Zurück“ (Pfeil und Android-Geste) führt zur Übersicht. ☐
- **SO2 Modul-Seite auf dem Handy:** Module → ein Modul: Kopf mit Modulfarbe, Blöcke untereinander, „Alle Module“ zurück; in „Ruhig“ wird der Kopf grau. ☐
- **SO4 Erweitert auf dem Handy:** Einstellungen → KI: „Erweitert“ ist zu; antippen öffnet „Lokales Modell“ und „KI-Statistik“; Seite neu laden: bleibt offen; wieder zu: bleibt zu. ☐
- **SO12 Barrierefreiheit:** Einstellungen → Barrierefreiheit am Handy: Textgröße „Sehr groß“ und Bewegung „Weniger“ wirken sofort, Lesehilfe und Fokus sind hier zu finden; ein alter Link (Darstellung → Fokus) führt hierher. ☐

### Einstellungen in Identität v3 (Paket 1) – nur von Hand prüfbar

- **SV1 Handy, zwei Ebenen:** Einstellungen: Status-Kopf mit sechs Kacheln, darunter Karten und die gruppierte Liste; eine Kategorie antippen zeigt ihren Kopf mit „Einstellungen“ als Rücksprung, Android-Zurück führt zur Liste. ☐

### Geheimnis nur abfragen, nicht lesen (`fix/secret-store-has`) – nur auf Android prüfbar

- **SH2 Backup-Passphrase und ICS-Kalender:** APK. Einstellungen → Sync & Backup → Backup → „Automatisch sichern“ an, ohne Passphrase: Gerätestatus → Nächstes Backup „Passphrase fehlt“; Passphrase speichern: Termin steht da, Hinweis unter dem Feld „Passwort gespeichert …“, beides auch nach App-Neustart. Konnektor ICS: eine erreichbare ICS-Adresse hinzufügen → „Verbunden“; letzte Adresse entfernen → „Nicht verbunden“. ☐

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM7 Einstellungs-Suche:** Einstellungen lang runter/hoch scrollen: die Suche bleibt ohne Lücke unter der Kopfleiste. (`fix/settings-search-sticky-phone`) ☐
