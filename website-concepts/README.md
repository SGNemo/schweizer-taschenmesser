# Website-Konzepte, Runde 1 (Wegwerf)

Vier eigenständige Entwürfe für die neue Nemo-Website. Jede Datei läuft ohne Build und ohne Netz: `index.html` im Browser öffnen. Sprache per Schalter oder `?lang=de|en`. Die bestehende Website (`site/`) ist unberührt.

Alle vier: DE + EN, sichtbarer Ruhe-Schalter, `prefers-reduced-motion` schaltet Ruhe von selbst ein, Überschrift höchstens 6 Wörter, ein Satz pro Abschnitt, keine Screenshots.

## Screenshots tauschen

Jedes gezeichnete Modul steckt in `<figure class="shot" data-shot="<id>">`. Zum Tauschen den Inhalt durch `<img src="shots/<id>.png" alt="…">` ersetzen; das Seitenverhältnis bleibt. Details stehen im Kommentar am Anfang jeder Datei.

## 1. `ein-tag/` – Ein Tag

- **Idee:** Die Seite ist Nemos gezeichnete Landschaft; Scrollen lässt einen Tag von 06:30 bis 22:00 vergehen, und abgehakte ToDos werden Steinmännchen am Weg.
- **Gefühl:** warm, ruhig, erzählend.
- **Stärke:** zeigt das, was keine andere App hat (die mitlebende Szene), und man probiert es selbst aus.
- **Risiko:** kann wie eine Outdoor- oder Achtsamkeits-App wirken; die Funktionsbreite steht im Hintergrund.

## 2. `schalter/` – Schalter

- **Idee:** Die Seite baut sich aus Schaltern: jedes eingeschaltete Modul schiebt eine Zeile in den Planer und einen eigenen Abschnitt auf die Seite.
- **Gefühl:** klar, plakativ, selbstbestimmt.
- **Stärke:** macht „Module an/aus" und „Planer als Herz" in Sekunden greifbar und zeigt alle 31 Module ehrlich.
- **Risiko:** wer nichts anklickt, sieht wenig; 31 Module wollen gepflegt werden.

## 3. `frag-nemo/` – Frag Nemo

- **Idee:** Keine Scroll-Seite, sondern eine Bühne mit einem Eingabefeld wie Strg+K: eine Frage, eine Antwort, ein Bild, und der Zähler bleibt bei 0 Tokens.
- **Gefühl:** konzentriert, nerdig, still.
- **Stärke:** ein Fokus pro Bildschirm und der Beweis für die sparsame KI, direkt am Beispiel.
- **Risiko:** ungewohnt ohne Scrollen, wirkt schnell wie ein Entwickler-Werkzeug, schwächer für Suchmaschinen.

## 4. `zuhause/` – Zuhause

- **Idee:** Ein Haus im Querschnitt als Blaupause: jeder Bereich ist ein Zimmer, nur das Zimmer, in dem du bist, ist beleuchtet, und nichts geht durch die Wand.
- **Gefühl:** geborgen, technisch-verspielt.
- **Stärke:** macht „Daten bleiben zuhause" und Heim-WLAN-Sync wörtlich sichtbar und merkt sich als Bild.
- **Risiko:** kann nach Smart-Home klingen; die längste Seite der vier.
