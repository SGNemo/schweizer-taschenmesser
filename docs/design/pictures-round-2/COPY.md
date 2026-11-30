# Pictures round 2 – words (German, English)

To be taken verbatim. Keys are proposals inside the module's own block; German lives in `web/src/strings.ts`, English in `web/src/i18n/locales/en/` (same keys, `npm run check:i18n`). Where a row says "existing", the key is in the app today and is reused unchanged. Pictures are `aria-hidden`; every state a picture shows is one of the lines below.

Tone: calm, no praise and no reminder. The day's count is a plain number with its two words – never "schon", "erst", "nur", "geschafft!", never compared with yesterday, never a sentence about nothing done.

## 1. The one ToDo card (package 1)

| Key | de | en | Where |
| --- | --- | --- | --- |
| existing `todos.title` | ToDos | as today | the card's title (was `focus.plan.title` "Heute"; the second card's `todos.meta.widget` "Offene ToDos" goes) |
| existing `focus.next.*`, `focus.plan.*`, `focus.today.*`, `focus.progress.*` | – | – | the line to the next appointment, "Jetzt dran", the day plan, the wrap-up, the week: unchanged |
| existing `focus.next.title` | Jetzt dran | as today | small caps label over the one next thing |
| existing `focus.plan.title` | Heute | as today | small caps label over the day plan |
| `widgets.todosAfter` | Danach | After that | small caps label over the open list |
| existing `widgets.todosSummary(open, overdue)`, `widgets.todosSummaryCalm(open, waiting)` | 14 offen · 2 überfällig / 14 offen · 2 warten | as today | after "Danach", joined with " · " |
| `widgets.todosDoneCaption` | heute erledigt | done today | the two words under the number on the picture |
| existing `widgets.todosDoneToday(n)` | 8 heute erledigt | 8 done today | the same count as one phrase: the accessible text of the number block; the narrow card's line; after "Danach" where the day plan is switched off and the picture does not carry the number |
| `widgets.todosDoneShort(n)` | 8 erledigt | 8 done | after "Heute" where the picture does not carry the number: "Bilder: Aufgeräumt", "Dezent", "Bild zeigen" off, beyond the scene cap, and a card so low that its picture takes the wide form |
| existing `widgets.more` | + 9 weitere | + 9 more | under the open rows, plain text (not a link – the card's title leads to the page); the number counts the open ToDos the card shows nowhere |
| `widgets.todosAll` | Alle ToDos | All to-dos | link at the end of the narrow card's line, to `/todos` |
| existing `focus.next.empty`, `focus.next.emptyAction` | Noch keine ToDos. Eine Sache reicht. · Aufgabe eintragen | as today | the empty card |

- The number on the picture is the digits alone ("8", "12", "120"), formatted with `core/i18n/format`; its block is one element whose accessible text is `todosDoneToday(n)`.
- At 0 there is no number, no caption and no "· 0 erledigt" anywhere.
- No longer shown in the card: `focus.next.off` and `focus.next.offAction` (both focus parts off now shows the open list). The keys stay if the settings page uses them; otherwise the package removes them from both languages.
- Removed with the second card: `todos.meta.widget` ("Offene ToDos" / "Open to-dos"), if nothing else reads it. `focus.plan.doneToday` ("Erledigt heute: 8") is no longer shown in the card; it goes too if nothing else reads it.

## 2. The ToDos page (package 2)

| Key | de | en | Where |
| --- | --- | --- | --- |
| existing `widgets.todosDoneToday(n)` | 3 heute erledigt | 3 done today | the caption under the picture, from 1 on |
| `todos.picture.link` | Erledigt ansehen | See what's done | link at the caption's end, to the tab "Erledigt" |

At 0 the picture has no caption line.

## 3. The people page and the birthday card (package 3)

| Key | de | en | Where |
| --- | --- | --- | --- |
| `people.picture.soon(n)` | 1 Geburtstag in den nächsten 30 Tagen · {n} Geburtstage in den nächsten 30 Tagen | 1 birthday in the next 30 days · {n} birthdays in the next 30 days | the caption under the page's picture; `n` is the true number, also above six |
| `people.picture.none` | In den nächsten 30 Tagen hat niemand Geburtstag. | No birthdays in the next 30 days. | the caption when there is none (people exist) |
| `people.widgetSoon(n)` | 1 Geburtstag in 30 Tagen · {n} Geburtstage in 30 Tagen | 1 birthday in 30 days · {n} birthdays in 30 days | the card's summary line (was the gifts line); absent at 0 |
| existing `widgets.more`, `people.widgetSummary(n)` | + 5 weitere · 6 Geschenke offen | + 5 more · 6 gifts open | the card's last line: the two existing texts joined with " · "; each part only when it has something to say |

A birthday today counts as within 30 days. No text names the nearness – the rows say "Heute", "in 2 Tagen" already.

## 4. The calendar card (package 4)

No new word. On a card of two columns or more the card shows its grey mark again (no scene); its summary line stays as built.

## 5. Change notes (`.changes/`, one per package, user's view)

| Package | de | en |
| --- | --- | --- |
| 1 | Die Übersicht hat eine ToDo-Karte statt zwei: „Jetzt dran“, „Heute“ und „Danach“ stehen untereinander, nichts steht doppelt. Das Bild steht hochkant am Kartenrand und zeigt, wie viel heute erledigt ist. | The overview has one to-do card instead of two: what is up now, today's plan and what comes after it stand one below the other, nothing appears twice. The picture stands upright at the card's edge and shows how much is done today. |
| 2 | Die ToDos-Seite zeigt den See: ein Boot für jedes heute erledigte ToDo. | The to-dos page shows the lake: a boat for every to-do done today. |
| 3 | Personen: Die Seite zeigt das Bild mit den Lampions. Für jeden Geburtstag der nächsten 30 Tage hängt einer; steht einer in sieben Tagen an, kommen Wimpel dazu. | People: the page shows the picture with the lanterns. One hangs for every birthday of the next 30 days; when one is seven days away, pennants join them. |
| 4 | Die Kalender-Karte zeigt auf breiten Karten kein Bild mehr, die Liste bekommt die ganze Breite. | On wide cards the calendar card no longer shows a picture; the list gets the full width. |

## 6. Search words and settings

No new setting. "Bild zeigen" (per module, existing) now also governs the ToDos page's and the people page's picture; its hint (`settings.pictures.moduleHint`: "… auf seiner Karte, seiner Seite und im großen Bild") already says so.
