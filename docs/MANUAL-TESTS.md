# Manuelle Tests offen

Nur auf echter Hardware prüfbar (das macht Sven am Ende). Alles andere ist per Unit-/E2E-Tests und CI-Läufen abgedeckt.

**Nicht ganz lesen.** Dies ist nur der Wegweiser: je Gerät ein Verzeichnis `docs/manual-tests/<gerät>/` mit einem Inhaltsverzeichnis (`README.md`) und einer Datei je Modul. Eine Id finden: `grep -rn "DT-D14" docs/manual-tests`. Neuer Test: in die Datei des Moduls beim Gerät, das er braucht (neue Datei: eine Zeile im `README.md` des Geräts), mit einer Id, die es noch nicht gibt; die kleine Überschrift nennt den Block (meist den PR), aus dem der Test stammt. Ids bleiben; mehrfach vorkommende tragen ein Themen-Kürzel davor ([Umbenannte Ids](manual-tests/renamed-ids.md)).

| Gerät | Dateien | offen (☐) |
|---|---|---|
| [Windows](manual-tests/windows/README.md) | 28 | 237 |
| [Android](manual-tests/android/README.md) | 31 | 112 |
| [Beide Geräte: zusammen oder je einmal](manual-tests/both-together/README.md) | 29 | 107 |
| [Beide Geräte: egal welches](manual-tests/both-any/README.md) | 40 | 115 |
| [Website](manual-tests/website/README.md) | 2 | 4 |
| [Konten nötig (Google, Spotify, Ko-fi)](manual-tests/accounts/README.md) | 3 | 49 |

Weiter: [Anleitungen für Sven](manual-tests/guides.md) (Installation und Update Schritt für Schritt, Google-Verbindung) · [Umbenannte Ids](manual-tests/renamed-ids.md).
