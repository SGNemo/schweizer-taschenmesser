[English](passwords.md) | **Deutsch**

# Passwörter: der Tresor

Das Modul **Passwörter** ist ein Tresor für deine Zugänge: Benutzername, Passwort, Webseite, Notizen, Ordner und optional ein Einmalcode (TOTP). Alles darin ist mit einem **Master-Passwort** verschlüsselt (Argon2id, AES-256). Das Master-Passwort und die Schlüssel verlassen das Gerät nie; Synchronisierung und Backup enthalten nur Verschlüsseltes. Der KI-Assistent, die Suche, die Widgets anderer Module und die lokale Schnittstelle sehen nichts aus dem Tresor.

Das Modul ist optional (in der Modul-Bibliothek einschalten). Es läuft in den installierten Apps und in der Browser-Version.

## Master-Passwort

- Beim ersten Öffnen legst du das Master-Passwort fest (mindestens 10 Zeichen) und wiederholst es. Ein schwaches wird nach Bestätigung akzeptiert; Nemo kann stattdessen auch mehrere leicht merkbare Wörter vorschlagen.
- **Es lässt sich nicht zurücksetzen.** Ohne es kann niemand die Einträge öffnen, auch Nemo nicht. Schreib es auf und bewahre es getrennt vom Gerät auf.
- **Ändern** unter *Import, Export & Sicherheit → Master-Passwort ändern* (braucht das aktuelle).
- **Vergessen?** Der einzige Weg ist *Tresor zurücksetzen*: Das löscht den Tresor auf diesem Gerät und auf allen Geräten, die mit ihm synchronisieren, danach beginnst du einen neuen.

## Sperren

Der Tresor sperrt sich selbst. Unter *Einstellungen → Sicherheit*:

- **Tresor sperren nach Inaktivität:** 1, 5 (Standard), 15 oder 30 Minuten.
- **Tresor sperren, wenn die App im Hintergrund ist:** sofort (Standard) oder nach 30 Sekunden.
- **Kopiertes aus der Zwischenablage löschen:** 10, 30 (Standard), 60 oder 120 Sekunden nach dem Kopieren eines Passworts, Benutzernamens oder Codes. Hast du inzwischen etwas anderes kopiert, bleibt das unberührt.

Die Schaltfläche **Sperren** sperrt sofort.

**Biometrisches Entsperren** (Fingerabdruck oder Gesicht auf Android, Windows Hello unter Windows; nur installierte Apps) schaltest du unter *Import, Export & Sicherheit* oder beim Einrichten des Tresors ein. Das Master-Passwort wird dafür nicht gespeichert und funktioniert immer zusätzlich; ändern sich deine Fingerabdrücke, entsperre mit dem Master-Passwort und schalte es neu ein.

## Einträge, Ordner und Einmalcodes

- **Zugang eintragen:** Name, Benutzername, Passwort (mit Stärkebewertung und dem *Generator*), Webseite, Notizen, Ordner (Tags, mit Komma getrennt), Favorit.
- **Generator:** Zeichen oder Wörter (Passphrase), Länge, Kleinbuchstaben, Großbuchstaben, Ziffern, Sonderzeichen, keine ähnlichen Zeichen (Il1O0), Trennzeichen. Zuletzt erzeugte Passwörter bleiben nur im Speicher, bis der Tresor sperrt.
- **Einmalcode (TOTP):** den geheimen Schlüssel (Base32) oder den `otpauth://`-Link von der Einrichtungsseite der Webseite einfügen. Nemo zeigt den aktuellen Code mit Countdown; **Code kopieren** kopiert ihn.
- **Tasten** in einem offenen Eintrag: U Benutzername, P Passwort, T Code, O Webseite öffnen.
- **Suche** und die Gruppen *Alle*, *Favoriten* und deine Ordner.

## Passwörter prüfen

*Passwörter prüfen* sieht sich alle Einträge auf dem Gerät an und listet Passwörter, die **schwach**, **mehrfach verwendet** oder **älter als ein Jahr** sind. Kein Passwort wird angezeigt, gesendet oder gespeichert. Die Stärkeprüfung braucht einmal Internet, um ihre Wörterbücher zu laden; Mehrfachverwendung und Alter funktionieren ohne.

**Leak-Abgleich (standardmäßig aus):** Schaltest du in *Einstellungen → Sicherheit* „Passwörter beim Prüfen mit bekannten Datenlecks abgleichen“ ein, fragt die Prüfung zusätzlich api.pwnedpasswords.com. Gesendet werden nur die **ersten 5 Zeichen des SHA-1-Hashs** jedes Passworts, nie das Passwort.

## Import, Export und Backup

Unter *Import, Export & Sicherheit*:

- **CSV importieren** aus Bitwarden, KeePass oder 1Password. Einträge, die schon im Tresor sind, werden übersprungen, das Ergebnis nennt, wie viele neu dazukamen.
- **Als Bitwarden-CSV exportieren** ist **Klartext**: Die Datei enthält alle Passwörter unverschlüsselt. Bestätige die Warnung, behalte die Datei nur so lange wie nötig und lösche sie danach sicher.
- **Verschlüsseltes Backup exportieren / importieren:** eine Datei mit eigenem Passwort (getrennt vom Master-Passwort). Ohne dieses Passwort lässt sie sich nicht öffnen. Das ist der richtige Weg, um den Tresor umzuziehen oder eine sichere Kopie zu halten; siehe auch [Backup](backup.de.md).

Das **Notfallblatt** ist eine druckbare Seite mit den Schritten für den Notfall (neues Gerät, verlorenes Passwort). Es enthält keine Passwörter.

## Browser-Erweiterung

Die Erweiterung für Brave und andere Chromium-Browser (Windows-App) füllt Zugänge aus und speichert neue in diesem Tresor. Sie hat keinen eigenen Tresor und tut nichts, solange der Tresor gesperrt ist. Einrichtung: [Browser-Erweiterung](browser-extension.de.md); der Schalter liegt unter *Passwörter → Browser-Erweiterung*. In *Einstellungen → Sicherheit* wählst du, ob sie Zugänge für dieselbe Domain oder genau denselben Host anbietet, sowie Länge und Zeichen der vorgeschlagenen Passwörter.

## Synchronisierung und mehrere Geräte

Der Tresor synchronisiert wie alles andere, aber nur als Verschlüsseltes. Auf einem zweiten Gerät entsperrst du ihn mit demselben Master-Passwort. Legen zwei Geräte gleichzeitig einen Tresor an, lassen sich die Einträge des zweiten nicht lesen: Nemo zeigt, wie viele, und bietet an, sie zu löschen. Siehe [Synchronisation](sync.de.md).

Dazu: [Datenschutz und Sicherheit](security.de.md) · [Module](modules.de.md)
