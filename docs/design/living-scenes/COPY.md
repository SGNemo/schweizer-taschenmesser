# Living scenes – words (German, English)

To be taken verbatim. Keys are proposals; German lives in `web/src/strings.ts`, English in `web/src/i18n/locales/en/`. Pictures are `aria-hidden`: every datum a picture shows is text in the card, so there are no long text alternatives – only the lines below.

## 1. The setting "Bilder" – settings and setup (package 0)

Asked for by the maintainer on 2026-11-28: one switch that turns every picture off, a tidy mode, easy to find and shown in the setup. The off value is called **"Aufgeräumt"** (his word), not "Aus".

| Key | de | en |
| --- | --- | --- |
| `settings.pictures.title` | Bilder | Pictures |
| `settings.pictures.hint` | Nemo kann den Stand deiner Module auch als Bild zeigen – oder ganz ohne Bilder bleiben. Texte und Zahlen sind immer da. | Nemo can also show the state of your modules as a picture – or stay without pictures altogether. Texts and numbers are always there. |
| `settings.pictures.tidy` | Aufgeräumt | Tidy |
| `settings.pictures.tidy.hint` | Keine Bilder, keine Szenen, kein Farbhimmel. Nur Text, Zahlen und schlichte Karten. | No pictures, no scenes, no coloured sky. Just text, numbers and plain cards. |
| `settings.pictures.subtle` | Dezent | Subtle |
| `settings.pictures.subtle.hint` | Der Himmel der Tageszeit hinter den Karten und kleine Zeichen. Keine Szenen. | The time of day's sky behind the cards and small signs. No scenes. |
| `settings.pictures.playful` | Verspielt | Playful |
| `settings.pictures.playful.hint` | Dazu das große Bild „Mein Tag“ und Szenen wie Garten, See und Weg – höchstens sechs auf der Übersicht. | Plus the big picture "My day" and scenes like the garden, the lake and the way – six at most on the overview. |
| `settings.pictures.module` | Bild zeigen | Show picture |
| `settings.pictures.module.hint` | Zeigt das Bild dieses Moduls auf seiner Karte, seiner Seite und im großen Bild. | Shows this module's picture on its card, its page and in the big picture. |
| `settings.pictures.weatherNote` | „Aufgeräumt“ ist an: Das Wetter zeigt nur den schlichten Himmel. | "Tidy" is on: the weather shows the plain sky only. |
| `settings.focus.picturesLink` | Bilder ein- oder ausschalten | Turn pictures on or off |
| `setup.steps.look.title` | Aussehen | Look |
| `setup.steps.look.description` | Mit Bildern oder aufgeräumt? Du kannst das jederzeit unter Einstellungen → Darstellung ändern. | With pictures or tidy? You can change this any time under Settings → Appearance. |
| `palette.pictures(next)` | Bilder: {next} | Pictures: {next} |

Search words for the settings search: Bilder, Grafik, Grafiken, Szenen, aufgeräumt, schlicht, verspielt, Panorama, Himmel · pictures, graphics, scenes, tidy, plain, playful.

The middle value is "Dezent", not "Ruhig": the app already has "Ruhig" twice (home view, colour mode).

## 2. Cards

| Where | de | en | Rule |
| --- | --- | --- | --- |
| ToDos summary, third part (`widgets.todosDoneToday(n)`, in the shared `widgets` block of `strings.ts` beside `todosSummary` – package 5 appends there) | {n} heute erledigt | {n} done today | only when n ≥ 1; joined with " · " |
| Habits summary (unchanged) | {k} von {n} geschafft | {k} of {n} done | names all scheduled goals, also beyond the 12 plants |

No new empty-state text: the empty bed and the still lake stand beside the texts that exist ("Noch keine Gewohnheiten.").

## 3. Clock – the day part follows the sky's four bands (package clock)

| Hour | de | en | Key |
| --- | --- | --- | --- |
| 21–6 | Nacht | Night | `clock.night` (exists) |
| 6–8 | Früh | Morning | `clock.morning` (new) |
| 8–18 | Tag | Day | `clock.day` (exists) |
| 18–21 | Abend | Evening | `clock.evening` (new) |

Used where "Tag" / "Nacht" stand today: "Abend · +9 h", "Früh · morgen · +8 h". German says "Früh", not "Morgen": the line also carries "morgen" for tomorrow.

## 4. What is never written

No praise from a picture ("Dein Garten blüht!"), no count of days, no "noch 2 bis …", no word about what is missing. Pictures have no captions.
