# Uhr (module `clock`)

Places whose time is always in view: tiles on the overview, a list page, offline place search. Wish: Sven ("ein Uhr-Modul, in dem man Orte angibt und deren Zeit immer sieht"). State: **packages 1–3**, preview, off by default. Decision: [decisions/modules.md](../decisions/modules.md) (2026-11-09). Prompts for the next packages: [product/clock/](../product/clock/00-README.md).

## Package 1 (done)

| Part                                                                                                                                              | Where                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Table `clock_place` (`label`, `zone`, `order`)                                                                                                    | `web/src/modules/clock/{schema,repo}.ts`              |
| Page: local time as head figure, rows with large time, "morgen · +8 h", Tag/Nacht as word + icon, sort (drag, ⋯), rename, undoable remove, max 12 | `routes/ClockPage.tsx`, `components/*`                |
| Widget `kacheln`: 2 / 4 / 6 places                                                                                                                | `widgets/ClockWidget.tsx`                             |
| Offline search: `Intl.supportedValuesOf('timeZone')` + ~240 de/en city names, typo-tolerant, aliases rank lower                                   | `web/src/core/time/{placeSearch,cities}.ts`           |
| Zone arithmetic (shared with the Zeitzonen tool), one minute timer                                                                                | `core/time/zones.ts`, `core/time/useMinuteNow.ts`     |
| Quick capture `uhr <Stadt>` / `clock <city>`                                                                                                      | `quickCapture/parser/place.ts`, `targets/adapters.ts` |
| AI: one `create` action (keywords `weltuhr`, `zeitzone`; zone found offline)                                                                      | `modules/clock/{ai,aiDefaults}.ts`                    |
| Logo clock opens `/clock` while the module is on                                                                                                  | `layout/LogoClock.tsx`                                |

## Follow-ups from package 1

1. ~~**Limit of 12 places only in the dialog.**~~ Done: quick capture and the AI stop at 12 too (`maxActive`, `fix/clock-followups`).
2. **Unknown zone from the AI ("JST") is refused, not corrected.** Defaults never replace a given field (`core/ai/write/prepare.ts`). Recommendation: keep it (clean refusal, no wrong data); listed in 01 as "not in this package".
3. **Hand tests** (Windows/Android): [MANUAL-TESTS](../MANUAL-TESTS.md) "Uhr (Paket 1)".

## Package 2 (`feat/clock-alarm`)

Decided by Sven: 1a 2a 3a 4a ([decisions/modules-zeit.md](../decisions/modules-zeit.md), 2026-11-15).

| Part                                                                                                                                                                     | Where                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Row ⋯ → „Erinnern um …“: text, date and time of the place, live preview „Bei dir: Fr., 16. Jan. 11:00“, past times refused                                               | `components/RemindDialog.tsx`                                             |
| Conversion per date (`zonedInstant`), so a DST switch at one place only moves the local time; start = next full hour there                                               | `logic.ts` (`remindAt`, `nextFullHour`), `__tests__/clock.remind.test.ts` |
| One calendar reminder through the quick-capture target `reminder`, title „Mama anrufen (19:00 in Tokio)“, undo in the toast; calendar off → a line with the library link | `saveCapture` (`quickCapture/targets`)                                    |
| Notifications not allowed → the calendar's calm line with the settings link; no new kind of notification                                                                 | `RemindDialog.tsx`                                                        |
| Head ⋯ → „Timer“ opens the Timer tool (only while it is on)                                                                                                              | `routes/ClockPage.tsx`                                                    |

Not in it: repeating reminders in the place's zone (needs a zone field on calendar entries), own alarm engine, tones, snooze loops.

## Package 3 (`feat/clock-meeting-planner`)

Decided by Sven: 1a 2a 3a 4a ([decisions/modules-zeit.md](../decisions/modules-zeit.md), 2026-12-01).

| Part                                                                                                                                                  | Where                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Tabs „Orte \| Planen“ (`?view=plan`); places (max. 4, ticked), day (field + Heute/Morgen chips)                                                       | `routes/ClockPage.tsx`, `components/MeetingPlanner.tsx`     |
| Hours of the day on the own clock (23/25 on a DST day), each place's wall time, fits = whole hour inside everyone's hours                             | `planner.ts`, `__tests__/clock.planner.test.ts`             |
| Working hours per place (`workFrom`, `workTo`, default 9–17, over midnight allowed; version 2, nothing rewritten, `workOf` on read) in ⋯ → Bearbeiten | `schema.ts`, `migrations.ts`, `components/RenameDialog.tsx` |
| Own working hours: two clock settings                                                                                                                 | `settings.ts`                                               |
| Desktop table (head row = own time, bold + tint = in working hours, „Passt überall“ row with buttons); phone: list                                    | `components/MeetingPlanner.tsx`, `clock.module.css`         |
| „Termin anlegen“ → `/calendar?new=1&date&time&end&title` (own time, one hour, „Besprechung: Tokio, New York“)                                         | `calendar/newParams.ts`, `CalendarPage.tsx`                 |

Not in it: invitations, participants, other people's calendars.

## Package 4 (`feat/clock-weather`)

Decided by Sven: plan as recommended ([decisions/modules-zeit.md](../decisions/modules-zeit.md), 2026-12-01).

| Part                                                                                                                                        | Where                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| Setting „Wetter bei Orten zeigen“, off by default; also needs Verbindungen → Wetter on; one-time notice `clock-weather`                     | `settings.ts`, `core/legal/notices.ts`                         |
| Offline positions of the city table (0.1°); `clock_place.lat`/`lon` (optional, set on add, migration 3 for older places)                    | `core/time/cityCoords.ts`, `repo.ts`, `migrations.ts`          |
| Lean request (temperature, code, day/night now) and own per-place cache: ≤ 1×/h, page open only, 5 min pause after a failure, one at a time | `core/weather/api.ts` (`fetchNow`), `core/weather/nowCache.ts` |
| Row: icon + „7° · bedeckt“, calm lines „Kein Wetter für diesen Ort“ / „Wetter gerade nicht abrufbar“, part of the row's accessible name     | `components/PlaceWeather.tsx`                                  |
| Connection log reason „Uhr: Wetter bei Orten“, data flow `clock-weather`                                                                    | `core/net/netlog.ts`, `docs/legal/DATA-FLOWS.md`               |

Not in it: forecast, warnings, air per place, weather on the widget, maps. Temperatures are °C: the weather has no unit setting yet.

## Next packages (each its own branch, decision first)

| #   | Package                   | Core question                                                                   | Recommendation (for the decision chat)                                                                                                                   |
| --- | ------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2   | Wecker & Timer (done)     | own alarm system in Uhr, or the existing calendar reminders and the Timer tool? | no own alarm engine: "Erinnerung um 9:00 Tokio-Zeit" creates a calendar reminder (converted to local time); the Timer stays a tool, linked from the page |
| 3   | Besprechungsplaner (done) | hour matrix over the places, pick a slot, hand it to the calendar               | a view on the Uhr page (`?view=plan`), working hours per place as a field, hand-over by URL parameters of the calendar                                   |
| 4   | Wetter je Ort (done)      | network for a module that is offline today                                      | global switch, off by default; coordinates from the city table (no geocoding); page rows only, not the widget                                            |

Not planned (no package): Android home-screen widget, own sync paths, seconds, world map.
