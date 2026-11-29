# Living scenes – the package prompts

Order and the common block: [PACKAGES](PACKAGES.md). Every prompt starts with the two head lines below (not repeated in the blocks):

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Routing: Claude Code · Lebendige Bilder, Paket <n>: <Titel> · Opus
```

and ends with: `Gemeinsame Regeln: docs/design/living-scenes/PACKAGES.md#common; lies zuerst „as built“ der Vorgänger und trage deinen Absatz nach. Skills: design:accessibility-review, design:design-critique gegen die Mockups, review loop, file-pr, babysit-pr, leaving-pr-comments. Full stop.` (Paket 1: `council` statt `review loop`.)

In every prompt: „Zeichnung Form für Form portieren, nicht neu gestalten; Wörter aus COPY.md wörtlich.“ and the acceptance of handoff/00-common.md „Every package proves“ (Variablen als Tabellen-Tests Datum → Bild · Leitsatz 3 als Test · Kontrast · Obergrenzen · „Bilder: Aufgeräumt“ = heutiger Stand · `prefers-reduced-motion` · Panorama zeigt dieselben Dinge · `check:stimulus` im freigegebenen Rahmen · Bilder nur im PR-Text, 1920 und 412, hell und dunkel, neben den Mockups).

## Paket 0 – Einstellung „Bilder“ mit „Aufgeräumt“ (kann sofort starten)

```
# Lebendige Bilder, Paket 0: eine Einstellung „Bilder: Aufgeräumt · Dezent · Verspielt“ – „Aufgeräumt“ schaltet alle Bilder aus. Auffindbar in Einstellungen → Darstellung, als eigener Schritt in der Einrichtung, verlinkt aus „Fokus & Aufmerksamkeit“, in der Befehlspalette und der Einstellungs-Suche. Unbeaufsichtigt.

Branch `feat/pictures-setting` von frischem `develop`. Braucht kein anderes Paket. Übergabe: docs/design/living-scenes/handoff/00-look.md (ganz – sie ist die Spezifikation). Wörter: COPY.md §1 – wörtlich, de und en. Regeln: docs/rules/core-privacy.md (Einrichtung: nur Schritt-Ids, erscheint nie von selbst auf einer Installation mit Daten), docs/design/FOCUS-GUIDELINES.md.

## Pflicht
1. `stores/ui.ts`: `tm-pictures` (`tidy | subtle | playful`, Standard `playful`), `<html data-pictures>`, `usePictures()`; `tm-pictures-off` mit `picturesOff(moduleId)`.
2. Wirkung von „Aufgeräumt“ heute: Wetter-Karte der Übersicht in ihrer schlichten Fassung (in Farbe), Wetter-Kopf auf Stufe „Schlicht“ mit Hinweiszeile an der Wetter-Einstellung. „Dezent“ und „Verspielt“ = heutiger Stand.
3. Einstellungen → Darstellung: Gruppe „Bilder“ als erste, drei Wahlzeilen mit Titel, einer Zeile Erklärung und kleiner Vorschau (drei Inline-SVGs aus Tokens).
4. Einrichtung: neuer Kernschritt `core.look` „Aussehen“ direkt nach den Grundlagen, dieselben drei Wahlkarten mit Vorschau; Wahl gilt sofort.
5. Verweis in „Fokus & Aufmerksamkeit“, Eintrag in der Befehlspalette, Suchwörter der Einstellungs-Suche.

## Nicht in diesem Paket
Baukasten, Himmel hinter den Karten, Szenen, Zeichen (Pakete 1–8) · Farbmodus „Ruhig“ oder Startansicht „Ruhig“ ändern · Synchronisieren der Wahl.

## Abnahme
handoff/00-look.md „Tests“, Punkt für Punkt · „Verspielt“ = pixelgleich zu heute (Wetter-Bildschirmfoto-Werkzeug vorher/nachher) · „Aufgeräumt“ überlebt Neuladen · Schritt speichert nur seine Id · `check:i18n`, `check:stimulus` ohne Treffer · Bilder der drei Wahlmöglichkeiten in Einstellungen und Einrichtung, 1920 und 412, hell und dunkel, im PR-Text.
```

## Paket 1 – Baukasten

```
# Lebendige Bilder, Paket 1: Szenen-Baukasten aus dem Wetter herauslösen, alle Tokens und Platzhalter, Budgets und Messung. Das Wetter sieht danach gleich aus. Unbeaufsichtigt.

Branch `feat/scene-kit` von frischem `develop`, nach Paket 0. Konzept: docs/design/living-scenes/CONCEPT-KIT.md (ganz), A11Y.md §1, §2, §4. Übergabe: handoff/00-common.md, handoff/01-kit.md.

## Pflicht
1. `web/src/ui/scene/`: useSceneEnv, useSceneMotion, SceneSvg, useBox, svg.ts aus `ui/weather-scene` verschieben; dort unter den alten Namen weiter exportieren.
2. `sceneSvg`: Optionen `layer` (Modul-Ebene vor Niederschlag und Wind) und `crop` mit Auslassen aller Teile außerhalb des Ausschnitts; Niederschlag und Wind im Maßstab des Ausschnitts.
3. Orte und Zeichen: Typen, `viewFor` (Bild höchstens 0,8 hoch zu 1 breit, Mindesthöhe je Ort), **alle Orte (`way`, `lake`, `garden`, `camp`, `party`, `wire`) und Zeichen (`weekBars`, `arrowBand`, `shelf`, `ring`, `ticks`) als leere Platzhalter**.
4. Bausteine: `usePictureVars`, `CardPicture`, `CardSign`, `SkyTile` (Horizont, Gestirn-Zone, Textfeld-Regel, Nordlicht), `Panorama` (fragt alle Module ab; mit Platzhaltern die leere Landschaft), die eine Feier-Mechanik (das Neue kommt in unter 0,7 s an; nie beim ersten Zeichnen).
5. `core/scene/sharedSky.ts`: `useSharedSky()` (immer volle Ebene, kein Himmelsereignis, Mond-Schalter des Wetters gilt), `skyToneOf()` als vollständige Tabelle – nie eine Abfrage.
6. Manifest-Vertrag `WidgetDef.picture { step, spot?, sign?, vars?, own? }` (Hotspot: in der ersten Zeile des Draft-PR nennen); `weather:today` bekommt `{ step: 2, own: true }`; `check:modules`-Regel; `exclusion.test.ts` für `accounts`.
7. **Alle Tokens der Runde** auf einmal: Tagestöne hell und dunkel, Seiten-Schriften `--text-muted-on-sky` und `--text-3-on-sky`, Dinge und Blüten samt Grau-Zwillingen.
8. Die Einstellung aus Paket 0 im Baukasten lesen (`useSceneEnv`), Schalter „Bild zeigen“ auf der Einstellungsseite jedes Moduls mit `picture`; Messhelfer `pictureCost` und Obergrenzen als Konstanten.

## Nicht in diesem Paket
Himmel hinter den Karten, Panorama auf der Seite, Obergrenzen-Regel, Zeichen im Kartenkopf (2) · jede Zeichnung, jede Kartenänderung (3–8).

## Abnahme
Wetter-Seite, -Karte und -Guckloch pixelgleich vorher/nachher (Wetter-Bildschirmfoto-Werkzeug) · Ausschnitt-Test: Teile außerhalb fehlen, Zahl unter der Obergrenze · `useSharedSky` ohne Ort = Uhr und Jahreszeit · `check:stimulus` ohne Treffer · keine sichtbare Änderung.
```

## Paket 2 – Übersicht mit Panorama

```
# Lebendige Bilder, Paket 2: Übersicht – der Himmel der Tageszeit hinter weißen Karten, das Panorama „Mein Tag“ im Kopf, Regel für Bild-Karten, Bildplätze, Zeichen im Kartenkopf. Unbeaufsichtigt.

Branch `feat/home-pictures` von frischem `develop`, nach Paket 1. Konzept: CONCEPT-HOME.md (ganz), A11Y.md §1, §2, §5. Übergabe: handoff/00-common.md, handoff/02-home.md. Mockup: mockups/p2-overview.html.

## Pflicht
1. Himmel hinter den Karten: `data-sky-tone` am Seiten-Container, Seitengrund hell 22 % in srgb, dunkel nach A11Y §1; Datum und kleine Überschriften in den Seiten-Schriften; Karten bleiben unverändert weiß.
2. Panorama im Kopf von „Ausführlich“: 240 px (Handy 168 px), Begrüßung und Datum in der Tinte des Himmels auf der ruhigen Seite, Werkzeuge auf eigenen Chips; nicht in der Ansicht „Ruhig“, nicht bei „Aufgeräumt“ / „Dezent“.
3. `pictureKinds()`: Reihenfolge, Obergrenze 6 (Cockpit 2, Ansicht „Ruhig“ 0), Wetter-Karte immer Szene und mitgezählt, Modul-Schalter; keine Nachbar-Regel am Handy.
4. Bildplatz der Karte: rechts 44 %, 8 px vom Rand, eigener Radius, höchstens 0,8 hoch zu 1 breit; Streifen auf 1-spaltigen Karten und am Handy – ohne Höhenänderung ab zwei Spalten.
5. `Home` zeichnet `CardSign` anstelle des grauen Zeichens.
6. Übergang zwischen Tönen 600 ms, aus bei weniger Bewegung.

## Nicht in diesem Paket
Zeichnungen einzelner Module (3–8; alle Orte sind noch Platzhalter, das Panorama zeigt die leere Landschaft) · Ton, Rahmen oder Schatten auf Karten · Umordnen von Karten.

## Abnahme
Tabellen-Tests von `pictureKinds` · Kontrast der Seiten-Schriften auf jedem Ton und von Begrüßung und Datum auf jedem Himmel, hell und dunkel ≥ 4,5 : 1 · Karten heben sich im dunklen Thema mindestens so ab wie heute · „Bilder: Aufgeräumt“, Farbmodus „Ruhig“, „Modulfarben: Aus“ = heutige Übersicht · `check:stimulus`: die benannten Treffer der Übersicht mit CI-Zahlen, warten auf Svens Freigabe; Rahmen und Schatten 0.
```

## Paket 3 – Planer

```
# Lebendige Bilder, Paket 3: Planer – der Tag als Weg ohne Ziel: der Wanderer geht mit der Tageszeit, jede erledigte Sache lässt ein Steinmännchen am Wegrand stehen (höher bei längeren Aufgaben), abends sitzt er am Feuer – immer, egal wie viel geschafft ist. Nichts im Bild hängt an Geplantem oder Offenem. Unbeaufsichtigt.

Branch `feat/planner-way` von frischem `develop`, nach Paket 2 **und nach Paket 5 der Runde „Planner day room“** (docs/design/planner-day-room/PACKAGES.md; es liefert den Tag von heute als Ort des Streifens und `planToday.done` für die Fahnen); darf neben 4–8 laufen (fasst wie Paket 6 das ToDos-Manifest und wie Paket 8 das Planer-Modul an: wer später fertig ist, holt `develop` zuerst). Konzept: modules/planner.md. Übergabe: handoff/00-common.md, handoff/03-planner.md. Zeichnung: mockups/world.js (`way`), Galerie mockups/p3-planner.html.

## Pflicht
1. Platzhalter `way` füllen, `wayVars()` aus `planToday.done`, dem Zeitfenster von heute, `now()` und dem Zustand „Tag abgeschlossen“ – nie aus den geplanten Zeilen. 2. Bild auf der Karte „Heute“ (`todos:next`, ohne Ersatz-Zeichen) über den vorhandenen Plan-Beitrag, nie über einen Import. 3. Streifen im Kopf des Tagesraums von heute (Platz und Größe: docs/design/planner-day-look/); keiner in „Woche“ / „4 Wochen“ und an späteren Tagen. 4. Feier: das neue Steinmännchen baut sich einmal auf; seine Höhe folgt den Minuten der Sache in vier Stufen. Das Feuer gehört dem Abend und dem abgeschlossenen Tag, nie „alles geschafft“.

## Nicht in diesem Paket
Geplantes, Offenes, Überlast, Verspätetes im Bild · ein Zustand „alles geschafft“ · Wochenansichten · Titel im Bild.

## Abnahme
Leitsatz 3 als Test: die Zahl der geplanten oder offenen Dinge ändert kein Teil des Bildes; das Feuer brennt abends auch bei null Erledigtem · nichts erledigt, eines, zwölf und mehr, kurze und lange Aufgaben (vier Höhen), kein Zeitfenster, Fenster über Mitternacht, Tag abgeschlossen.
```

## Paket 4 – Gewohnheiten

```
# Lebendige Bilder, Paket 4: Gewohnheiten – der Garten vor der Hütte. Unbeaufsichtigt.

Branch `feat/habits-garden` von frischem `develop`, nach Paket 2; darf neben 3, 5–8 laufen. Konzept: modules/habits.md. Übergabe: handoff/00-common.md, handoff/04-habits.md. Zeichnung: mockups/world.js (`garden`, `plant`), Galerie mockups/p2-habits.html.

## Pflicht
1. Platzhalter `garden` und Zeichen `ring` füllen. 2. `gardenVars()` rein; Wachstum aus den Tagen mit Eintrag, höchste Stufe je Ziel gemerkt. 3. Karte „Heute geschafft“ mit Bild. 4. Bild auf der Seite, Tab „Heute“. 5. Feier: die Blüte geht auf, beim letzten leuchtet die Laterne.

## Nicht in diesem Paket
Serien, Verlauf, Archiv · Token- und Register-Dateien.

## Abnahme
Leitsatz 3: nichts schrumpft oder verschwindet durch Zeit, Nichtstun, höheres Ziel oder gelöschten Tag · sieben Zustände × Tag, Dämmerung, Nacht, Regen.
```

## Paket 5 – Uhr

```
# Lebendige Bilder, Paket 5: Uhr – jede Ortskachel ist der Himmel ihrer Stunde über einem Horizont. Unbeaufsichtigt.

Branch `feat/clock-sky` von frischem `develop`, nach Paket 2; darf neben 3, 4, 6–8 laufen. Konzept: modules/clock.md. Übergabe: handoff/00-common.md, handoff/05-clock.md. Mockup: mockups/p2-clock.html. Wörter: COPY.md §3.

## Pflicht
1. `skyOfPlace()` (vier Bänder nach der Stunde des Orts, Mond aus `moonPhase`). 2. Kacheln der Karte und Zeilen der Seite mit `SkyTile` (Gestirn in den rechten 40 %, Horizont); Schrift in der Tinte des Himmels; unter dem Text nie Stern, Gestirn oder Schein. 3. Vier Tageswörter statt zwei, de und en.

## Nicht in diesem Paket
Sonnenaufgang, Wetter oder Mondstand am Ort · Hütte, See oder Wald in Kacheln.

## Abnahme
Tabellen-Test für jede Stunde 0–23 und Halbstunden-Zonen · Kontrast der drei Zeilen je Band bei 162, 220 und 363 px Kachelbreite ≥ 4,5 : 1, gemessen an den Bildpunkten unter dem Text · Wort und Himmel stimmen überein.
```

## Paket 6 – ToDos

```
# Lebendige Bilder, Paket 6: ToDos – der See: ein Boot je heute Abgehaktem, abends Laternen, nachts ein kräftiges Sternbild, das sich im See spiegelt. Unbeaufsichtigt.

Branch `feat/todos-lake` von frischem `develop`, nach Paket 2; darf neben 3–5, 7, 8 laufen. Konzept: modules/todos.md. Übergabe: handoff/00-common.md, handoff/06-todos.md. Zeichnung: mockups/world.js (`lake`), Galerie mockups/p3-todos.html. Wörter: COPY.md §2.

## Pflicht
1. Platzhalter `lake` und Zeichen `ticks` füllen. 2. `lakeVars()` aus `doneToday`, höchstens 7. 3. Karte „Offene ToDos“: Bild, dritter Teil der Zusammenfassung. 4. Sterne nur bei sichtbarem Sternhimmel, gespiegelt, auch im Streifen; Laternen ab goldener Stunde. 5. Feier: das Boot fährt herein, nachts geht sein Stern an.

## Nicht in diesem Paket
Bild für die Karte „Heute“ (Paket 3) · Offenes, Wartendes, Überfälliges im Bild.

## Abnahme
Leitsatz 3: kein Teil für Offenes, keine vorgezeichnete Figur · Zustände 0, 1, 2, 7, 12 × Tag, goldene Stunde, klare und bedeckte Nacht, Regen.
```

## Paket 7 – kleine Szenen

```
# Lebendige Bilder, Paket 7: vier kleine Szenen – Packlisten (Zeltplatz am Ufer), Geburtstage (Lampions am Zaun), Termine (Vögel auf der Leitung), Musik (Nordlicht in der Farbe des Covers). Unbeaufsichtigt.

Branch `feat/small-scenes` von frischem `develop`, nach Paket 2; darf neben 3–6, 8 laufen. Konzept: modules/extras.md. Übergabe: handoff/00-common.md, handoff/07-extras.md. Zeichnungen: mockups/world.js (`camp`, `party`, `wire`, `tile` mit `aurora`), Galerie mockups/p3-extras.html.

## Pflicht
Je Modul: Platzhalter füllen, reine `…Vars()`-Funktion, `picture` am Widget, `CardPicture` bzw. `SkyTile aurora`. Kein Ersatz-Zeichen (das graue Zeichen bleibt jenseits der Obergrenze).

## Nicht in diesem Paket
Einkaufsliste als Bild · Namen, Alter, Titel, Ziel, Lied im Bild · Fitness, Zeiterfassung, Routinen (bewusst ohne Gestaltung).

## Abnahme
Typ-Test: keine Zeichenkette in den Variablen · Zustände aus modules/extras.md × Tag und Nacht · Vögel und Lampions wechseln ohne Bewegung (Zeit, keine Handlung); Zelt, Feuer, Wimpel kommen mit der Feier an.
```

## Paket 8 – Zeichen

```
# Lebendige Bilder, Paket 8: kleine Zeichen im Kartenkopf – Wochenlast, Downloads, Vorräte. Unbeaufsichtigt.

Branch `feat/signs` von frischem `develop`, nach Paket 2; darf neben 3–7 laufen. Konzept: modules/signs.md. Übergabe: handoff/00-common.md, handoff/08-signs.md. Zeichnungen: mockups/signs.js.

## Pflicht
Je Karte: reine Funktion Datum → Wert, `picture: { step: 1, sign, vars }`, den Platzhalter des Zeichens füllen.

## Nicht in diesem Paket
Zeiterfassung, Routinen, Fitness, Budgets, Einkauf, „Dieser PC“ (bewusst ohne Zeichen) · Rot im Zeichen.

## Abnahme
Jede Tabellenzeile ein Test · ein Farbton, ≥ 3 : 1 auf der Karte · ≤ 24 Elemente · nichts liest sich als „fehlt“.
```

## Paket 9 – Abschluss

```
# Lebendige Bilder, Paket 9: Regeln nach MODULE-IDENTITY.md übernehmen (RULES-DRAFT.md als Abschnitt „Pictures“), ein Bullet in docs/decisions/, Arbeitsdokumente der Runde löschen, was Code und Tests zitieren bleibt. Nur Doku; Label no-changelog. review loop mit einer Runde.
```
