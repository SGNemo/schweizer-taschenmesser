# UI ideas for the modules – concept (2026-12)

State: **proposal; the four structure questions (§3) were answered on 2026-12-07, each as recommended** ([decisions/modules-ui-ideas](../../decisions/modules-ui-ideas.md)). No code in this round; the packages in §4 are prompts for follow-up chats.

Looked at: seeded Dev-Preview (scale `medium`, every module on), dark, 1440 × 900 and 412 × 915. Wetter and Musik with the mocked network of the e2e helpers (the seed leaves both empty). Limits: map tiles could not load here (pins and layout only); Dieser PC, Downloads, E-Mail and Austausch show the browser's sample data, not a real PC.

Not covered (own chats): Planer, Browser, resize/app frame, AI in Chat and Planer, the fixes in Notizen, Musik, Gerätestatus, Passwörter and the settings scrolling. Module heads belong to [qa7-heads](../qa7-heads/README.md); nothing here changes a head.

Fits, left alone: Kalender, Finanzen, Rechnungen, Budgets, Listen, Vorräte, Notizen, Chat, Unterlagen, Gerätestatus.

## 1. What Wetter, Uhr and Musik do well

- **Wetter** answers its one question before any reading: a scene that _is_ the state (sky, sun, rain), one large figure, three chips with what matters now ("Regen ab 14:15"). Below it everything is a shape: hour tiles (icon, number, one word), rain bars, range bars for seven days. Plain value lines come last and folded ("Mehr Werte").
- **Uhr** gives every row a picture that carries data: the sun's or moon's height at that place. The text beside it ("Abend · +9 h") is only the label.
- **Musik** turns the page into the thing: the cover's tone as the stage, controls as icons with one labelled main action, cover tiles for what you recognise, the queue as a side panel, rows with a thumbnail and two lines.

### Patterns that carry over

| #   | Pattern                          | Rule                                                                                                                                             | Build from (exists)                                                             |
| --- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| P1  | **Stage with the answer**        | The first block of the page body answers the module's one question: a figure or state picture and at most three chips.                           | `WeatherHero`, `MusicHero`, `ui/identity` (`HourStrip`, `Ring`, `CalendarLeaf`) |
| P2  | **A picture carries data**       | A picture only where it encodes state (cover, ring, sun height, map cut). Never decoration.                                                      | `ui/scene`, `PlaceSky`, music `Cover`                                           |
| P3  | **Tiles for what you recognise** | Things with an identity (people, places, services, feeds, files, drives) are tiles; things you read (tasks, mails) stay rows.                    | `ItemList layout="grid"`, music `Tile`, `LibraryCard`                           |
| P4  | **A lead plate per row**         | Every row starts with a 40 px plate: icon, initials, cover or ring in the module's hue.                                                          | `HuePlate`, `PersonRing`, `ExercisePicto`, `ServiceTile`                        |
| P5  | **Two facts per row**            | The dotted meta line ("A · B · C · D · E") shrinks to at most two chips with an icon and one state chip; the rest moves to the detail panel.     | `StateBadge`, `DetailPanel`                                                     |
| P6  | **State as a shape**             | Progress and rhythm are rings, bars, step dots and day dots, not "0 von 3 diese Woche".                                                          | `ui/widgets` (`Ring`, `Gauge`, `ProgressList`), `ui/charts`                     |
| P7  | **List and detail side by side** | Desktop: list plus panel in one view; phone: a sheet. No tab change to see the thing you clicked.                                                | `DetailPanel`, music `SideLists`                                                |
| P8  | **Explain on demand**            | No paragraph on top of a page. Help is a `HelpHint`, a first-run step picture or the empty state; a privacy sentence stands once, in its notice. | `HelpHint`, `EmptyState` with `motif`                                           |
| P9  | **Choose, do not type**          | Settings offer tiles, segments, presets, "find it for me" and paste/scan; free text only for names.                                              | the "Bilder" picker (three preview tiles), `SettingsParts`                      |

Guard rails for every package: **an adopted design goes before the stimulus budget** (2026-12-08): a value that leaves its band by the design gets its baseline adjusted in the same PR, named in the PR text, no approval. A picture may be added when it carries information (state, progress, kind), never as decoration (P2); "Bilder: Aufgeräumt" is the calm variant, where every pattern falls back to its text line. Accessibility stays mandatory (`e2e/a11y.spec.ts`, AA, 44 px); colour only with a word or icon; no new tokens, two surface levels, motion transform/opacity only.

Missing in `web/src/ui` for P4–P6 (package U0): `LeadPlate` (icon · initials · picture · ring; one size, module hue), `MetaChips` (at most two icon chips, overflow counted as "+n" into the detail), `StepDots` and `DayDots` (done · part · open · rest, each with an `aria-label` sentence). Everything else exists.

## 2. Per module

Effort: **S** up to a day, one file group · **M** one package · **L** several packages or a schema/decision.

### Planen

**ToDos** – a row carries up to six text facts and its own "Auf heute" button, and three control strips stand above the first task.

- Row = title, list as a hue dot, at most two chips (due, plan); priority stays the mark at the tick; tags and the rest go to the detail panel (P5). **M**
- "Auf heute" leaves the rows: shown on the selected or hovered row, in "⋯" and as the swipe that exists. **S**
- One filter strip: the plan filter ("Alle · Noch nicht im Plan · Im Plan") becomes one select beside the tabs; "Als Nächstes" becomes the stage with today's ring (2 of 5) (P1). **M**
- Board cards show list dot, due chip and step bar instead of an empty card with "⋯". **S**

**Personen** – the page is a birthday list; people as people (a face, a way to reach them) are missing and "Später 24" hides most of it.

- Person tiles: ring avatar with the countdown arc, name, next occasion as a chip, gift state as an icon (P3). **M**
- A year strip as the stage: twelve months with a dot per birthday; a tap scrolls there (P1). **M**
- Detail as a contact card: large avatar, icon actions (call, message, mail), gift ideas as small cards with a three-step track Idee → Gekauft → Verschenkt (P6). **M**
- "Offene Geschenke" grouped by occasion with a budget bar per person. **S**

**Gewohnheiten** – "Heute" has the right idea (rings) but one habit fills a 1100 px row, with three different button words and no week in sight.

- Habit tiles, two or three per row: ring, name, seven day dots of this week (P3, P6). **M**
- The ring is the button (tap = done or +1, undo in the toast); "Erledigt", "+1", "Zurücknehmen" as words go. **S**
- "Verlauf" gets a week matrix for all habits (rows = habits, columns = days) before the single-habit year. **M**

**Zeiterfassung** – "Heute" is nearly empty (dial, button, three chips, one row) and gives no picture of the day.

- Day timeline as the stage: one bar over the working hours with a block per project, the running block grows, a click in a gap adds time (`HourStrip`; P1). **M**
- Project tiles with today's and the week's total and a one-tap start, instead of chips. **S**
- Week bars (Mo–So, stacked by project) on "Heute"; "Auswertung" without the timer on top. **S**
- Running state as a hero in the project's hue: large time, icon controls for pause, stop, switch (the music player's shape). **M**

**Routinen** – the list looks like a small ToDo list ("dran" badge, "Erledigt"); the steps and time of day built in routines-deep p1 are invisible.

- Routine cards with step dots, a daypart icon and "Los" into the step view; whose turn it is as an initials plate (P4, P6). **M**
- "Dran" grouped by morning · midday · evening · any time, not one flat group. **S**
- "Alle nach Raum": rooms as tiles with an icon and the next due chore. **S**

**Karten & Orte** – list and map are two tabs: a click on a place jumps to the map, its card lands below the fold, all pins look the same, and on the phone about 190 px of search and hint stand above the map.

- One view (P7): the map as the stage with the list beside it (desktop, split) or as a bottom sheet (phone); "Orte · Routen" becomes the switch inside the list. The map stays mounted, so nothing reloads. **L**
- Pins with the category's icon and hue, a label on the chosen one, a count for a cluster; a click in the list pans the map and opens a small card _on_ it with three icon actions (Route, Karten-App, Bearbeiten). **M**
- Search floats on the map, results fill the list; the hint sentence goes (P8). Categories become one scrolling row of icon chips, sort moves to "⋯". **M**
- Route cards: mode icon, a from→to line, distance and time as figures. **S**

### Geld, Haushalt

**Abos** – a row holds up to six facts and an unlabelled switch, the plates are grey initials, and the good pictures (donut, next 30 days, year bars) sit on the second tab.

- Row = plate in the category's hue with its icon (P4), name, price, one chip (next charge or "Kündigen bis …"); trial, price rise, "kaum genutzt" stay badges; the switch becomes "Pausieren" in "⋯" (P5). **M**
- Cancel deadlines as the action cards on top (`ActionCards`), not as amber text in a row. **S**
- The next 30 days as a timeline stage on the first tab; on the desktop the donut stands beside the list (P1, P7). **M**

**Fitness** – one group header per day with a single row under it, exercises as a text chain, tiny pictograms.

- Week strip as the stage on "Training" (`WeekPlates`): seven day plates done · planned · rest, a tap filters; the per-day headers go, the date moves into the row (P1, P6). **M**
- Session card: large pictogram, name, three figures (time, exercises, volume), exercises as picto chips (P4, P5). **M**
- A planned session is a "next up" card with "Starten" into the live view, not a row with "Erledigt". **S**
- "Essen": a day ring against the goal, meals grouped by time of day. **M**

### Wissen

**Merkliste** – a round tick and two text lines per entry: it is the ToDos row; no picture, everything under "Heute 31".

- The pinboard is the default: cards shaped by kind (link with favicon and preview, film as a poster tile, place with a pin, book upright) (P2, P3). **M**
- No tick: a kind plate leads the row; done is a verb on the card ("Gesehen", "Gelesen", "Gekauft"). **S**
- Shelves by kind or collection (a horizontal row each, like "Zuletzt gespielt") instead of date groups; the head counts "3 fürs Wochenende", not "31 offen" (bookmarks-deep: no debt counter). **M**
- "Lesezeichen" as small icon tiles (favicon, name). **S**

**Feeds** – by decision (2026-11-04) a list of addresses, so there is nothing to see: no headline, no picture, no state.

- Feed tiles with favicon or letter plate, group hue and a kind icon (news, podcast) (P3, P4). **S**
- Headlines on demand: opening a feed or "Aktualisieren" fetches through the existing preview path (`fetchPublic`, `FeedPreviewView`) and shows article cards with picture, source and age; never in the background (Q4: yes). **L**
- An article card offers "In die Merkliste" (`bookmark.requested`). **S**

**E-Mail** – three columns of grey text of one weight; the best part, what Nemo found in a mail, looks like one more line.

- Row = sender plate (initials, hue from the sender), unread dot, subject in the first ink, one snippet line, time at the right (P4, P5). **S**
- Finds as cards: invoice (amount large, due chip, "Anlegen"), appointment (`CalendarLeaf`), attachments as file chips (P2). **M**
- Folder rail with icons and count badges; the empty reading pane gets a motif; the search hint moves into the placeholder (P8). **S**

**Austausch** – one sentence to switch it on, then a log of cards with three or four text buttons each; what it can do is shown nowhere and nothing invites a drop.

- First run as three pictured steps (pair the phone → allow at the PC → share), and four tiles for what can travel: text, link, file, photo (P8). **M**
- A device stage: device tiles (icon, name, state word, last seen) and a large drop zone "Datei hierher ziehen oder einfügen (Strg+V)"; the composer is one bar with attach and paste icons (P1). **M**
- Cards by kind: link with favicon and title, file with type icon, size and progress ring, note as a bubble; secondary actions as icon buttons (P2, P4). **M**
- More function: a kind filter (Alle · Links · Dateien · Notizen), "In die Merkliste" beside "Als ToDo/Notiz", send the clipboard in one click. **M** – rules: [device-exchange](../../rules/device-exchange.md).

### System

**Dieser PC** – every tab opens with a paragraph, "System" puts a long key–value table under four good gauges, and no view ties the five tabs together.

- The paragraphs become a `HelpHint` beside the tab's first heading; the privacy sentence stands once (P8). **S**
- An overview row above the tabs' content: four state tiles (Speicher, Autostart, Updates, Akku) with a word and a jump to their tab, the shape of Gerätestatus (P1). **M**
- "System": the table becomes icon tiles (Prozessor, Speicher, Mainboard, Bildschirm, Audio) with "Alles kopieren"; live sparklines for CPU, RAM, network (`ui/charts` `Spark`). **M**
- More to do: a row of quick tiles that open the Windows place (Papierkorb, Autostart, Speicher, Task-Manager); "Optimieren" findings as cards with an effect chip and one action. **M** – rules: [disk-pc-care](../../rules/disk-pc-care.md) unchanged.

**Downloads** – a field to paste an address and a torrent switch: a browser already does the first, so only the second earns its place (Q3: it becomes the "Eingang").

- Whatever Q3 says: file tiles with type icon, progress ring and speed, icon actions; checksum and full path move to the detail (P3, P5). **M**
- The BitTorrent paragraph becomes a state tile with its switch (P8). **S**

**Einstellungen** – the overview is good; the pages below are label plus sentence on every row, long (Allgemein and KI several screens), and ask for typing where a choice would do.

- Sync: three tiles first – "Im Heimnetz mit meinem PC" (QR pairing, exists), "Eigener Server", "Später"; address and token only under the second, with paste buttons and the device name prefilled (P9). **M**
- Row = label and control; the sentence moves into a `HelpHint` unless it is a warning (P8). **M**
- Pickers with preview tiles, as "Bilder" has: Farbschema, Dichte, Schrift, Startseite; "Zahlen und Datum" = region select plus one live sample instead of twelve long options (P9). **M**
- KI and Verbindungen: provider and service tiles with a state word and one button; the 16 module switches of "Eintragen per KI" become a chip grid. **M**

## 3. Structure questions (answered 2026-12-07: the recommendation in all four)

**Q1 – Routinen and Gewohnheiten: merge?** The difference is real but invisible. A habit is _one counted goal_ ("8 Gläser", "3 × pro Woche") with a ring and a history; a routine is _a sequence or a chore with a rhythm_ (steps, whose turn, room), with no count. Today both show as "row + Erledigt". **Recommendation: do not merge; make each look like what it is** (habit = ring tile, routine = step card), packages G1 and R1. A merge means two schemas, two histories and a migration (L, sync risk) for a gain the look can deliver. Second-best: one nav entry with both as tabs, data untouched (needs moving one module's page into the other: L). routines-deep already said "not planned".

**Q2 – Merkliste and ToDos: merge or separate?** The role from bookmarks-deep holds ("would like to" without a date against "must"), the look contradicts it. **Recommendation: keep both and take the tick away from the Merkliste** (pinboard by default, package M1); "In den Plan" stays the bridge. If it still feels double after M1: fold Merkzettel into ToDos' "Irgendwann" and keep only "Lesezeichen".

**Q3 – Downloads: repurpose or remove?** **Recommendation: repurpose as the place where files arrive** ("Eingang"): torrents, files received through Austausch and downloads handed over by the built-in browser (it blocks downloads today), each with next steps (open folder, to Unterlagen, to the phone). The address field moves into "⋯". Fallback if that is too much: shrink to "Torrents" and name it so. Removing would throw away a finished, opt-in engine.

**Q4 – Feeds: may a click fetch headlines?** It widens the decision of 2026-11-15 (preview before subscribing) to subscribed feeds. **Recommendation: yes, on open or "Aktualisieren" only, nothing in the background, nothing stored beyond the last fetch.** Without it Feeds stays a list and only the tile look (F1) is possible.

## 4. Packages (prompts for follow-up chats)

Order = effect per effort. Every prompt starts with this frame; then the package block.

```text
Repo schweizer-taschenmesser, base develop, own branch, PR into develop, do not merge.
Read docs/design/ui-ideas-2026-12/CONCEPT.md (§1 patterns and guard rails, your module in §2), docs/howto/design-rules.md,
docs/design/FOCUS-GUIDELINES.md and web/src/modules/CLAUDE.md. Only the files named below; no schema change unless named;
a picture may be added when it carries information; "Bilder: Aufgeräumt" keeps a text fallback; strings de + en; change note;
the module's e2e spec and e2e/a11y.spec.ts stay green. The design goes before the stimulus budget: a value that leaves its band
gets its baseline adjusted in this PR, named in the PR text. Screenshots 1440×900 and 412×915 into the PR text.
```

| #   | Branch                       | Task                                                                                                                                                                                                                 | Files (under `web/src/`)                                                                                  | Not in this package                               | Effort | Stand                              |
| --- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------ | ---------------------------------- |
| U0  | `feat/ui-row-pieces`         | Build `LeadPlate`, `MetaChips`, `StepDots`, `DayDots` with tests and entries on the component sheet. No module uses them yet.                                                                                        | `ui/*`, `pages/ComponentSheet.tsx`                                                                        | any module                                        | S      | done (#1367)                       |
| A1  | `feat/subscriptions-rows`    | Abos: row diet, hue plates, "Pausieren" into "⋯", cancel deadlines as action cards, 30-day timeline on the first tab.                                                                                                | `modules/subscriptions/routes`, `components/{ServiceTile,ActionCards,OverviewView}.tsx`                   | finance, invoices                                 | M      | done (#1370, #1375)                |
| T1  | `feat/todos-row-diet`        | ToDos: two chips per row, "Auf heute" off the rows, one filter strip, board cards with content.                                                                                                                      | `modules/todos/routes/TodosPage.tsx`, `components/{BoardView,TodayCard,PlanPanel}.tsx`                    | head (qa7-heads), planner, FocusPage              | M      | done (#1393)                       |
| D1  | `feat/disk-less-text`        | Dieser PC: paragraphs → `HelpHint`, overview state tiles, "System" as icon tiles with sparklines, quick tiles.                                                                                                       | `modules/disk/routes/DrivesPage.tsx`, `components/{SystemTab,OptimizeTab,CleanupTab,QuickOverview}.tsx`   | `guard.rs`, tweak list, scan page                 | M      | done (#1403)                       |
| M1  | `feat/bookmarks-pinboard`    | Merkliste: pinboard default, kind plates instead of the tick, done as a verb, shelves, link tiles.                                                                                                                   | `modules/bookmarks/routes/BookmarksPage.tsx`, `components/{BookmarkCard,BookmarkRow}.tsx`                 | ReaderPage, todos                                 | M      | done (#1407)                       |
| G1  | `feat/habits-tiles`          | Gewohnheiten: ring tiles with day dots, the ring as the button, week matrix in "Verlauf".                                                                                                                            | `modules/habits/routes`, `components/{GoalCard,History}.tsx`                                              | routines, streak setting, garden picture          | M      | done (#1410)                       |
| R1  | `feat/routines-step-cards`   | Routinen: step cards with daypart and turn plate, "Dran" by daypart, room tiles.                                                                                                                                     | `modules/routines/routes/RoutinesPage.tsx`, `components/RoutineRun.tsx`                                   | habits, schema, planner source                    | M      | done (#1414)                       |
| Z1  | `feat/timetrack-day`         | Zeiterfassung: day timeline stage, project tiles, week bars, running hero; "Auswertung" without the timer.                                                                                                           | `modules/timetrack/routes`, `components/{TimerHead,RunningCard,Report}.tsx`                               | billing figures, CSV                              | M      | done (#1416)                       |
| F2  | `feat/fitness-week-strip`    | Fitness: week strip stage, session cards, "next up" card, "Essen" day ring.                                                                                                                                          | `modules/fitness/routes`, `components/{WeekPlates,WeekView,ExercisePicto}.tsx`                            | LiveSession, catalogue                            | M      | done (#1427)                       |
| P1  | `feat/people-tiles`          | Personen: person tiles, year strip, contact card, gifts by occasion.                                                                                                                                                 | `modules/people/routes/PeoplePage.tsx`, `components/{PersonRing,GiftEditor}.tsx`                          | contacts import, calendar items                   | M      | done (#1423)                       |
| E1  | `feat/mail-rows-finds`       | E-Mail: sender plates, row weights, finds as cards, folder rail with icons, empty pane motif.                                                                                                                        | `modules/mail/routes/MailPage.tsx`, `components/{InboxHead,InvoiceLine,MailFrame}.tsx`                    | scopes, compose, `core/mail` isolation            | M      | done (#1428)                       |
| X1  | `feat/exchange-explain`      | Austausch: three-step first run, device stage with drop zone, cards by kind, kind filter. Read rules/device-exchange.md first.                                                                                       | `modules/exchange/routes/{ExchangePage,FileCards,ClipSend}.tsx`                                           | `crates/lan-sync`, pairing, grants                | M–L    | done (#1426)                       |
| S1  | `feat/settings-sync-choices` | Settings: Sync starts with three tiles, typing only under "Eigener Server", paste buttons. After the scrolling fix chat.                                                                                             | `pages/settings/{SyncSection,LanClientSection,ConnectParts}.tsx`                                          | sync protocol, pairing flow, other sections       | M      | done (#1425)                       |
| S2  | `feat/settings-pick-tiles`   | Settings, part 1 (Allgemein, Darstellung): sentences → `HelpHint`, preview-tile pickers (`PickTiles`: Farbschema, Textgröße, Dichte, Übersicht), region select with one live sample.                                 | `pages/settings/{GeneralSection,AppearanceSection,AppearanceTiles}.tsx`, `ui/SettingsParts.tsx`           | S1's files, search index, AI behaviour            | M      | in review (#1434)                  |
| S2b | `feat/settings-ai-tiles`     | Settings, part 2 (KI, Verbindungen): sentences → `HelpHint`, provider and service tiles with a state word and one button, the module switches of "Eintragen per KI" as a chip grid. Reuse `PickTiles` / `PathTiles`. | `pages/settings/{AiSection,AiWriteSection,ConnectorsSection}.tsx`                                         | S1's files, `ui/`, search index, AI behaviour     | M      | in review (#1435)                  |
| F1  | `feat/feeds-tiles`           | Feeds: feed tiles with plate, hue and kind icon. Then a second package `feat/feeds-headlines` (L): headlines on open, article cards, decision bullet.                                                                | `modules/feeds/routes/{MainPage,FeedPreviewView,CatalogRow}.tsx`                                          | background fetch, `aiSchema`                      | S (+L) | done (#1419, #1424)                |
| K1  | `feat/maps-one-view`         | Karten & Orte: map and list in one view, pins with category, card on the map, floating search. Two PRs: K1a layout (L), K1b pins and route cards (M).                                                                | `modules/maps/routes/MapsPage.tsx`, `components/{TileMap,MapsHead,TransitCard}.tsx`, `placesView.ts`      | tile source, geocoding, own regions               | L      | K1a done (#1420), K1b done (#1432) |
| L1  | `feat/downloads-arrivals`    | Downloads as the "Eingang" (Q3): first a short plan for the browser hand-over and the Austausch files. File tiles and the BitTorrent tile can go first as `feat/downloads-tiles` (M).                                | `modules/downloads/routes`, `components`, `torrentStore.ts`                                               | `crates/downloader`, `crates/torrent`, the notice | M / L  | done (#1422, #1429)                |
| L1b | `feat/downloads-to-vault`    | „Zu Unterlagen …“: a done download or phone file goes into the documents as a copy (prefilled dialog, harmless types ≤ 10 MB, Rust read by id/token).                                                                | `src-tauri/src/{downloads,exchange,file_read}.rs`, `modules/{downloads,vault}`, `core/io/documentFile.ts` | `crates/*`, sync, backup, `accounts`              | M      | done (#1433)                       |

Boundaries between packages: U0 is the only one that adds to `ui/`; the others import from it and add nothing shared (a missing piece goes back to a `ui` PR). G1 and R1 never touch each other's module. T1 and M1 share no file. S1, S2 and S2b split by file. No package edits a module head, `strings.ts` keys of another module, or a schema.
