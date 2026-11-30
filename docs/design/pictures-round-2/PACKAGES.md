# Pictures round 2 – packages (order, what runs side by side, common block, prompts, "as built")

Each package is one branch and one PR with a stop after it. Decided by the maintainer on 2026-11-30: direction A (the recommendation on every question), one ToDo card, the sheet as recommended ([CONCEPT §7](CONCEPT.md)).

## Order

**Every package starts only after `fix/pictures-followup` is merged** (bugs, cockpit, music – it touches the same overview files; the strip's place on stretched one-column cards is its topic, not ours).

| # | Package | Branch | Needs | Hotspots |
| --- | --- | --- | --- | --- |
| 1 | The one ToDo card: upright lake, the kit's upright form, the lent birds go | `feat/todos-one-card` | `fix/pictures-followup` | `core/modules/types.ts`, `home/Home.tsx`, `home/layout.ts`, `home/Pictures.css`, `home/pictureKinds.ts`, `strings.ts` (`widgets` block), stimulus budget, three protected specs |
| 2 | The lake on the ToDos page | `feat/todos-page-picture` | 1 | `strings.ts` (`todos` block) |
| 3 | Lampions that read more, the people page | `feat/people-picture` | `fix/pictures-followup` | `ui/scene/spots/party.ts` (its own spot), `strings.ts` (`people` block) |
| 4 | Calendar card: no scene on a wide card | `feat/calendar-wide-plain` | 1 | – |

**Side by side:** 1 and 3 may run at the same time (3 touches only the people module and its own spot file). After 1 is merged, 2 and 4 may run at the same time, also beside 3. Files more than one package appends to – `docs/decisions/ui-shell.md`, "as built" below, `e2e/stimulus-budget.json`, the kit's shared test files (`ui/scene/spots/smallScenes.test.ts`, `kit.test.ts`), the rules text – conflict only by position: whoever merges second brings `develop` in first.

**Before the living scenes' package 3 (the planner's way) starts,** its prompt must be rewritten: the card "Heute" it names is now the ToDo card with the lake. Recommendation for that rewrite: the way stands in the planner's day room and in the panorama, and on no overview card.

**The living scenes' closing package (9)** deletes that round's working documents only after this round's packages are merged – these mockups load its drawing.

## common

Applies to every package prompt (the prompts cite this anchor).

- **Model and mode:** Claude Opus, unattended: no questions, no stop. Decisions go into the PR under „Für dich entschieden“, open points under „Noch offen“.
- **Read first:** "as built" below and the living scenes' "as built" ([PACKAGES](../living-scenes/PACKAGES.md)); where your prompt differs, the built state wins, and you add your own paragraph below (same PR, ≤ 6 lines: what was built differently and why, names of files and functions the next package needs).
- **Sources of truth:** [handoff/0-common](handoff/0-common.md), then your handoff. Words from [COPY](COPY.md) are taken literally, German and English. The drawing is `mockups/upright.js` (with the living scenes' `world.js`): **port it shape by shape, do not redesign**; where the mockup and a text differ about drawing or layout, the mockup wins and you say so; for words COPY wins.
- **Rules:** the ten sentences and the "Never" of the living scenes ([RULES-DRAFT](../living-scenes/RULES-DRAFT.md), or MODULE-IDENTITY "Pictures" once it is there) hold in every package, **except the two changes this round makes to them** ([CONCEPT §6](CONCEPT.md)): a card picture may be upright, and the lampions show a count of birthdays. The package that builds a change also amends the rule's text in the same PR, one sentence, wherever it lives then (RULES-DRAFT or MODULE-IDENTITY "Pictures"; `living-scenes/modules/extras.md` "Not shown" for the lampions): package 1 the first, package 3 the second; the round's three guiding sentences ([README](README.md)); "never" is tested, not promised.
- **Privacy:** no new network destination; `privacy.test.ts`, `exclusion.test.ts` stay green; a spot's vars carry no string.
- **Stimulus and guards:** `npm run check:stimulus`; the expected changes are in [A11Y §6](A11Y.md). Every hit is listed under „Ratchet hits“ in the PR and waits for the maintainer's approval; you never set `stimulus-raise`. Ratchet-protected files: keep the checks, append new ones; a change inside one is a hit to list.
- **Start and neighbours:** `npm run chats:status`; announce the hotspots of your row in the notes repo before the first commit.
- **Done:** `npm run check`, `test`, `e2e` green; `check:i18n`; `check:modules`; "Every package proves" of handoff/0-common answered point by point in the PR („Abnahme“); the FOCUS checklist answered ([A11Y §7](A11Y.md) has the round's answers – confirm or correct them for what you built).
- **Docs:** `.changes/` note ([COPY §5](COPY.md) – literally); one bullet in `docs/decisions/ui-shell.md`; pictures only in the PR text (1920 and 412, light and dark, beside the mockup's picture of the same state); the line „Bilder Runde 2“ in [CHATS](../../CHATS.md) moves on to the next package; STATUS one line in its own `docs(status)` PR.
- **Skills:** `design:accessibility-review` against [A11Y](A11Y.md), `design:design-critique` of your screens against the mockups, `review loop` (package 1: `council`, because of the manifest contract); then `file-pr`, `babysit-pr`, `leaving-pr-comments`. Full stop. Never merge.

## The prompts

Head lines of every prompt (not repeated in the blocks):

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Routing: Claude Code · Bilder Runde 2, Paket <n>: <Titel> · Opus
```

Every prompt ends with: `Gemeinsame Regeln: docs/design/pictures-round-2/PACKAGES.md#common; lies zuerst „as built“ und trage deinen Absatz nach. Skills: design:accessibility-review, design:design-critique gegen die Mockups, review loop, file-pr, babysit-pr, leaving-pr-comments. Full stop.` (Paket 1: `council` statt `review loop`.)

### Paket 1 – die eine ToDo-Karte

```
# Bilder Runde 2, Paket 1: Die Übersicht bekommt eine ToDo-Karte statt zwei – „Jetzt dran“, „Heute“, „Danach“ untereinander, kein ToDo doppelt. Das Bild (der See) steht hochkant als reiner Bildstreifen am rechten Kartenrand über die ganze Kartenhöhe; die Zahl des Tages steht im Text („Heute · 8 erledigt“), nie auf dem Bild. Unbeaufsichtigt.

Branch `feat/todos-one-card` von frischem `develop`, erst nach dem Merge von `fix/pictures-followup`. Übergabe: docs/design/pictures-round-2/handoff/0-common.md, dann handoff/1-todos-card.md (ganz – sie ist die Spezifikation). Mockup: mockups/p2-todos-card.html, Zeichnung mockups/upright.js (`UP.lake`, `lakeUp`, `viewUp`), Karte mockups/cards2.js `todoCard`. Wörter: COPY.md §1 – wörtlich, de und en. Zahlen: A11Y.md §1, §4, §5, §6. Wörtlich übernehmen, Zeichnung Form für Form portieren, nicht neu gestalten.

## Pflicht
1. Eine Karte: Schlüssel `todos:next` bleibt, Titel `t.todos.title`; `todos:open` und `OpenTasksWidget` entfallen, ihr Inhalt wird der Block „Danach“ ohne die ToDos, die schon unter „Jetzt dran“ oder im Tagesplan stehen (handoff 1 §1). Beide Fokus-Teile aus → die Karte zeigt die offene Liste. Die leere Karte zeigt den stillen See neben ihren Worten.
2. Die Zahl des Tages steht immer im Text, genau einmal und nie bei 0 (handoff 1 §2): hinter „Heute“, sonst hinter „Danach“, sonst in einer eigenen Zeile, auf der schmalen Karte in ihrer einen Zeile. Schmal ist jede Karte, die nicht im „breiten Platz“ steht (handoff 0 „Measures“) – Inhalt und Bildplatz schalten an derselben Bedingung um.
3. Baukasten: `WidgetPicture.wide` (`corner | upright | none`), `Spot.up`, `viewUp`, Form aus der Bildfläche (ab 1,6 hoch zu 1 breit hochkant, sonst die gebaute Querform), die Hochkant-Plätze des Sees (Boote, Sternfigur, Spiegelung – Zahlen in handoff 1 §3). Kein Text auf dem Bild. `ui/weather-scene/**` bleibt unberührt – Wetter und Panorama sehen danach pixelgleich aus.
4. Übersicht: `Home` bestimmt je Karte den „breiten Platz“ vor der ersten Darstellung und gibt ihn an Kartenhülle, `pictureKinds`, `Pictures.css` und Widget; Hochkant-Platz in `home/Pictures.css` (184 px, 8 px Abstand oben, rechts, unten); `pictureKinds` kennt `wide: 'none'` im breiten Platz (nicht nur die Größenklasse – am Telefon ist auch eine l-Karte einspaltig); `withFoldedPicture` und die geliehenen Vögel des Kalenders entfallen (die Termine bleiben als Zeilen in der Karte).
5. Gespeicherte Übersichten: `LEGACY_WIDGET_KEYS['todos:open'] = 'todos:next'` mit den sechs Fällen der Tabelle in handoff 1 §4.7 (Übersicht und Cockpit).
6. Schmale Karte und Telefon: der gebaute Streifen am Kartenfuß, unverändert.
7. Regeltext: ein Satz für die Hochkant-Form dort, wo die Bild-Regeln dann stehen (RULES-DRAFT oder MODULE-IDENTITY „Pictures“), nach CONCEPT.md §6.

## Nicht in diesem Paket
ToDos-Seite (Paket 2) · Lampions und Personen-Seite (3) · die Manifest-Zeile des Kalenders (4) · der Weg des Planers · Cockpit, Musik, Platz des Streifens auf gestreckten Karten (`fix/pictures-followup`) · `ui/tokens.css`, `ui/weather-scene/**` · Text oder Zahl auf dem Bild.

## Abnahme
handoff/0-common.md „Every package proves“ Punkt für Punkt, dazu:
- Variablen-Tests: `lakeVars` unverändert grün; die Zeichnung in beiden Formen je Zeile der Tabelle in handoff 1 §3 (`data-part`-Zahlen: Boote über Teilpfade, Sterne, Figur, Spiegelung); nichts für Offenes; kein Teil fällt weg, wenn nur Zeit vergeht.
- Die Zahl: Test über alle Kombinationen (Bildart scene / sign / none × Tagesplan an / aus × Offenes da / nichts offen × breiter Platz / schmal) – genau ein Vorkommen, keins bei 0.
- Kontrast: kein Text auf dem Bild (Test: der Bildplatz enthält keinen Text und ist `aria-hidden`); alle Texte der Karte in den heutigen Tinten auf der Kartenfläche.
- Renderkosten: Elemente und Bytes je Zustand × `skyGrid()` unter `SCENE_CEILING` (klare Nacht mit sieben Booten ist der knappe Fall: 259 im Mockup, 220 erlaubt); erste Darstellung der Übersicht mit Bildern ≤ 1,25 × ohne.
- Wetter und Panorama pixelgleich zu vorher (Wetter-Bildschirmfoto-Werkzeug).
- Layout-Übernahme als Tabellentest; `check:modules` grün.
- `check:stimulus`: `d1920--home-all` und `p412--home-all` ändern sich (eine Karte weniger, die verbleibende höher) – wo ein Wert sein Band verlässt, Zahlen aus der CI-Zusammenfassung, als „Ratchet hits“ im PR; ebenso die drei geschützten Specs der Tabelle in handoff 1 §7 (zweimal Schlüssel umbenennen, einmal Eintrag löschen); `calm.spec.ts` und `overview-head.spec.ts` bleiben unverändert grün.
- Bilder im PR-Text: die Karte in den Zuständen des Mockups (leer, wenig, viel, 0, Tagesplan aus, beide aus, abends, groß), elf Himmel, die drei Standbilder beim Abhaken, schmal; 1920 und 412, hell und dunkel, neben dem Mockup.
```

### Paket 2 – der See auf der ToDos-Seite

```
# Bilder Runde 2, Paket 2: Die ToDos-Seite zeigt den See – ein Boot je heute erledigtem ToDo – an der Stelle, an der die Gewohnheiten-Seite ihren Garten hat, mit einer Textzeile darunter. Unbeaufsichtigt.

Branch `feat/todos-page-picture` von frischem `develop`, erst nach dem Merge von Paket 1. Übergabe: docs/design/pictures-round-2/handoff/0-common.md, dann handoff/2-todos-page.md (ganz). Mockup: mockups/p2-pages.html?page=todos (Seite bei 1920 und 412, Reihe `#states`). Wörter: COPY.md §2 – wörtlich, de und en. Vorbild im Code: `modules/habits/routes/HabitsPage.tsx` mit `.today` und `.asideStack` in `habits.module.css`. Wörtlich übernehmen, nichts neu gestalten.

## Pflicht
1. `<CardPicture widgetKey="todos:next" kind="scene" />` auf `/todos` in allen Ansichten außer „Board“, in der gebauten Querform, an den drei Plätzen der Tabelle in handoff 2 (über dem Detail · 340 × 250 neben der Liste · Streifen 120 px nach „Als Nächstes“).
2. Textzeile unter dem Bild: ab 1 `widgets.todosDoneToday(n)` mit dem Link „Erledigt ansehen“ zum Reiter „Erledigt“; bei 0 keine Zeile.
3. Keine Zahl auf dem Bild der Seite; keine Änderung an `TodayCard`, Reitern, Liste.

## Nicht in diesem Paket
Die Karte (Paket 1) · der Baukasten (`ui/scene/**`) · Fokus-Ansicht, Board, Detail eines ToDos.

## Abnahme
handoff/0-common.md „Every package proves“ Punkt für Punkt, dazu handoff 2 „Tests“ 1–6: die vier Seitenzustände, die Zeile (0, 1, über sieben, Reiter „Erledigt“), das Boot segelt beim Abhaken auf der Seite ein (`markAct('todos')` dort, wo die Zeilen der Seite abhaken – nie beim Zurücknehmen), die Ausschalter, Kontrast der Zeile auf dem Seitenhintergrund in beiden Themen ≥ 4,5, Renderkosten der Querform unter `SCENE_CEILING`, `check:stimulus` für `d1920--todos` und `p412--todos` (Icons +1, Links +1, Telefon etwa +150 px – im PR nennen). Bilder im PR-Text: Seite bei 1920 mit offenem und geschlossenem Detail, bei 412, hell und dunkel, und die Zustände 0, 1, 12, Nacht mit 7 – neben dem Mockup.
```

### Paket 3 – Lampions und Personen-Seite

```
# Bilder Runde 2, Paket 3: Die Lampions am Zaun sagen mehr – einer je Geburtstag der nächsten 30 Tage, größer; Wimpel, wenn einer in sieben Tagen ansteht; am Tag selbst leuchten alle. Die Personen-Seite zeigt dieses Bild mit einer Textzeile. Unbeaufsichtigt.

Branch `feat/people-picture` von frischem `develop`, erst nach dem Merge von `fix/pictures-followup`; darf neben Paket 1 laufen. Übergabe: docs/design/pictures-round-2/handoff/0-common.md, dann handoff/3-people.md (ganz). Mockups: mockups/p2-pages.html?page=people (Seite, Reihe `#states`), mockups/p2-more.html (`#peopleCards`); Zeichnung mockups/upright.js `partyUp`. Wörter: COPY.md §3 – wörtlich, de und en. Wörtlich übernehmen, Zeichnung Form für Form portieren, nicht neu gestalten.

## Pflicht
1. `PartyVars = { soon, days }` und `partyVars()` nach der Tabelle in handoff 3 §1; `ui/scene/spots/party.ts`: ein Lampion je Geburtstag (höchstens sechs), 1,35-fach, Wimpel und Leuchten nach `days`, `minHeight` 76. Das Panorama zeichnet dasselbe.
2. Karte „Nächste Geburtstage“: Zusammenfassung = Geburtstage in 30 Tagen, die offenen Geschenke in der letzten Zeile (handoff 3 §2).
3. Seite `/people`: das Bild an den drei Plätzen wie die Gewohnheiten-Seite (handoff 3 §3), in beiden Reitern, mit Textzeile (`people.picture.soon(n)` oder `people.picture.none`).
4. Privatsphäre: zwei Zahlen in den Variablen, nichts sonst; kein Lampion steht für eine Person.
5. Regeltext: ein Satz in `docs/design/living-scenes/modules/extras.md` „Not shown“ (oder dort, wo die Bild-Regeln dann stehen): die Zahl der Geburtstage der nächsten 30 Tage erreicht das Bild, nach CONCEPT.md §6.

## Nicht in diesem Paket
Der übrige Baukasten (nur die eigene Spot-Datei) · `core/modules/types.ts`, `home/**` · die Seite einer einzelnen Person, Geschenke-Editor, Erinnerungen · eine Zahl auf diesem Bild.

## Abnahme
handoff/0-common.md „Every package proves“ Punkt für Punkt, dazu handoff 3 „Tests“ 1–7: Variablen-Tabelle (29. Februar, zwei am selben Tag, heute und in drei Tagen, 31 Tage, sieben in 30 Tagen), `data-part`-Zahlen für Lampion, Leuchten, Wimpel in Querform, Streifen und Panorama, Regel 3 über die Zeit, Privatsphäre (kein String; gleiche Zahlen = bytegleiches Bild), die drei Zeilen der Karte, die drei Plätze der Seite, Renderkosten für 0…6 Lampions mit und ohne Wimpel × `skyGrid()` unter `SCENE_CEILING`, Kontrast der Textzeile ≥ 4,5, `check:stimulus` für `d1920--people` und `p412--people` (im PR nennen). Bilder im PR-Text: Karte und Seite in den vier Zuständen des Mockups, Tag und Nacht, 1920 und 412, hell und dunkel, und das Panorama mit Lampions – neben dem Mockup.
```

### Paket 4 – Kalender-Karte ohne Bild auf breiter Karte

```
# Bilder Runde 2, Paket 4: Die Kalender-Karte „Heute & Morgen“ zeigt auf Karten ab zwei Spalten kein Bild mehr – die Liste bekommt die ganze Breite. Einspaltig und am Telefon bleibt der Streifen, im Panorama bleiben die Vögel. Unbeaufsichtigt. Kleines Paket.

Branch `feat/calendar-wide-plain` von frischem `develop`, erst nach dem Merge von Paket 1 (es baut `wide: 'none'`). Übergabe: docs/design/pictures-round-2/handoff/0-common.md, dann handoff/4-calendar.md (ganz). Mockup: mockups/p2-more.html `#calNone`. Kein neues Wort.

## Pflicht
1. `modules/calendar/manifest.ts`, Widget `calendar:today`: `wide: 'none'` am `picture`-Eintrag. Sonst nichts am Kalender.
2. Fehlt in Paket 1 etwas, damit das wirkt, steht es in dessen „as built“ – dann als kleiner Folge-PR am Baukasten, nicht hier.

## Nicht in diesem Paket
Eine neue Zeichnung für den Draht · Agenda-Block, Kalender-Seite · die ToDo-Karte · `home/**` (außer den neuen Fällen in `home/pictureKinds.test.ts`), `ui/scene/**`.

## Abnahme
handoff/0-common.md „Every package proves“, soweit es zutrifft, dazu handoff 4 „Tests“ 1–5: `pictureKinds` für den breiten Platz (`none`, kein Platz in der Obergrenze), Größe s (`scene`) und Größe l bei 412 (`scene` – am Telefon bleibt der Streifen), Listenbreite der breiten Karte gegen heute (357 px), Streifen bei einer Spalte und 412 pixelgleich zu vorher, Panorama unverändert, Texte unverändert; `check:stimulus` ohne Treffer oder im PR genannt. Bilder im PR-Text: breite Karte vorher / nachher bei 1920 (ToDos aus), Streifen bei 412, hell und dunkel.
```

## as built

(Each package adds its paragraph here.)

**Package 3 (`feat/people-picture`).** `PartyVars = { soon, days }` (`ui/scene/spots/party.ts`, `modules/people/picture.ts` `partyVars`); the true count is `birthdaysSoon(people, day)` in `modules/people/logic.ts` (window `SOON_WINDOW` 30, today included) – the card's summary and the page's caption use it. The card's last line joins "+ n weitere" and the gifts part: a generic `foot` prop on `DueList` (`ui/widgets/DueList.tsx`), not a widget-owned line. The page: `PeoplePicture` in `PeoplePage.tsx` with `data-place` `aside | beside | strip`; classes `.pictureBox`, `.withPicture`, `.asideStack` in `people.module.css` (the habits pattern). Differently from the text: the strip comes after the search row, not before it – on the phone that row carries the page's "⋯" menu (`PageHeader besideContent`), and a control must not lie on the picture; with the panel closed the 340 × 250 panel stands beside the list (the search stays above, full width). The caption stays when the picture is off – it is the count as text. The tab "Offene Geschenke" on a wide page takes the "beside" place (no panel there).

**Package 1 – the one ToDo card (`feat/todos-one-card`).** Built as specified. For the next packages: `WidgetPicture.wide` (`core/modules/types.ts`) is read by `home/pictureKinds.ts` (`KindCard.widePlace`; `wide: 'none'` + wide place → `none`, no cap place) and by `home/Pictures.css` via the wrapper's `data-wide-place` and `data-picture-wide` – package 4 only sets `wide: 'none'` on `calendar:today`. The wide place is `home/widePlace.ts` (`isWidePlace`, `usePageRem`); widgets read it with `useWidePlace()` (`@/ui`, default `true` outside the overview). The kit: `viewUp`, `isUpright`, `upBodyAt`, `UP_R` (`ui/scene/view.ts`), `Spot.up`, `SpotCtx.form`; the box alone picks the form, so `CardPicture` needed no change. The lake's upright places are `LAKE_UP*` in `ui/scene/spots/lake.ts`; its worst cost is 216 elements (fog night, light, seven boats) under the 220 ceiling – no glow had to be joined. The card's selection is pure (`modules/todos/card.ts` `todoCard`). Differences: the corner rules are now keyed on `data-wide-place` instead of the container and media query (same condition, one source); the frozen catalogues keep the removed keys (`focus.next.off`, `focus.plan.doneToday`, `todos.meta.widget`), only de and en dropped them.

**Package 4 – the calendar card without a scene in the wide place (`feat/calendar-wide-plain`).** Built as specified: only `wide: 'none'` on `calendar:today` (`modules/calendar/manifest.ts`); package 1's `pictureKinds`, `widePlace` and `Pictures.css` needed no change. Measured at 1920 (ToDos off): the list's row is 733 px instead of 381 px beside the birds; at 412 the strip is pixel-equal to before (same hash, light and dark). Pinned by `home/pictureKinds.test.ts` (the real manifest through `isWidePlace`) and `e2e/calendar-wide.spec.ts`.

**Package 2 – the lake on the ToDos page (`feat/todos-page-picture`).** `LakePicture` (`modules/todos/components/LakePicture.tsx`, `data-place` `aside | beside | strip`, its own `.module.css`); the page wraps list and empty state in `.withLake` (`todos.module.css`, also `.asideStack`, `.lakeStrip`). The count is `dayPlan(tasks, day, 0).doneToday` with `day` from `useNow(60_000)`; `markAct('todos')` sits in the page's `toggle` (only when ticking). "Beside or strip" with the detail closed is read from the page container's width in px – new `usePageWidthAtLeastPx` in `ui/pageWidth.ts` (the existing ResizeObserver store, no measuring). Differently from the text: the picture also stands while a view is empty but ToDos exist (everything ticked off is the day the boats are there); only a page with no ToDo at all has none. Off ("Aufgeräumt", "Dezent", "Bild zeigen" off): neither picture nor caption, as handoff 2 says (package 3 kept its caption). The link's 44 px target keeps the line's height (negative block margin), so the mockup's 12 / 16 px stand.
