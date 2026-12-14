# Planner day room – words (working copy)

German is the source (`web/src/strings.ts`, section `planner`), English the catalog (`web/src/i18n/locales/en/`). **Final wording belongs to the design chat:** where its copy names one of these ids, its words win; until then a package takes these literally. No word may name days away, a backlog or a streak ([FOCUS-WORDING](../FOCUS-WORDING.md)). `{n}`, `{name}` are parameters; plural forms through the existing plural helper.

## Room and overview (package 1a, 1b)

| Id | German | English |
| --- | --- | --- |
| R1 | Woche | Week |
| R2 | Zur Woche | To the week |
| R3 | Tag öffnen | Open day |
| R4 | Voriger Tag / Nächster Tag | Previous day / Next day |
| R5 | Als Nächstes | Next |
| R6 | Heute noch | Later today |
| R7 | {n} weitere (existing `planner.sheet.more`) | {n} more |
| R8 | Das zuerst | This first |
| R9 | Anfangen · 5 Min | Start · 5 min |
| R10 | Noch nichts auf heute. Schreib ins Feld, was dran ist. | Nothing on today yet. Write in the field what is on. |
| R10b | Heute stehen nur Termine und Routinen. | Only appointments and routines today. |
| R10c | Noch nichts auf diesem Tag. | Nothing on this day yet. |
| R11 | Planer öffnet mit | Planner opens with |
| R12 | Heute · Woche | Today · Week |
| R13 | {name}. Öffnet den Tag. (accessible name of an overview row) | {name}. Opens the day. |

The round's words (Erledigt, Pause, Weiter, +5, Runde beenden, Verlassen) stay as built.

## Routines (package 2)

| Id | German | English |
| --- | --- | --- |
| G1 | Routinen | Routines |
| G2 | {n} offen · {m} erledigt | {n} open · {m} done |
| G2b | Routinen · {n} offen (the next-step place when only routines are open) | Routines · {n} open |
| G3 | Alle erledigt | All done |
| G4 | Diese Woche | This week |
| G5 | {m} von {n} | {m} of {n} |
| G6 | Nicht im Plan zeigen | Do not show in the plan |
| G7 | Im Plan zeigen … | Show in the plan … |
| G8 | Im Plan zeigen (switch in the routine and habit editor; routines keep „Im Planer zeigen“ until the design chat aligns the two) | Show in the plan |
| G9 | {n} tägliche Routinen stehen nicht im Plan | {n} daily routines are not in the plan |
| G10 | Zeigen | Show |
| G11 | {n} Routinen (overview, per day) | {n} routines |
| G12 | „{name}“ steht nicht mehr im Plan. (toast, with „Rückgängig“) | “{name}” is no longer in the plan. |

## The pass (package 3)

| Id | German | English |
| --- | --- | --- |
| P1 | Einmal durchgehen | Go through once |
| P2 | Einiges wartet. | A few things are waiting. |
| P3 | Schritt {n} von 3 | Step {n} of 3 |
| P4 | Was davon ist schon erledigt? | Which of these are already done? |
| P5 | Neu dazugekommen | New |
| P6 | Von vorher | From before |
| P7 | Alle offenen zeigen | Show everything open |
| P7b | Auf einem Tag · Noch ohne Tag (groups after P7) | On a day · Without a day |
| P8 | {n} abhaken | Tick {n} |
| P9 | Überspringen | Skip |
| P10 | Was ist heute dran? | What is on today? |
| P11 | Auf heute legen | Put on today |
| P12 | Das ist mehr, als heute Zeit ist. Der Rest kann auf morgen. | That is more than today has time for. The rest can go to tomorrow. |
| P13 | Wohin mit dem Rest? | Where does the rest go? |
| P14 | Auf die nächsten Tage verteilen | Spread over the coming days |
| P15 | Ohne Tag lassen | Leave without a day |
| P16 | Übernehmen | Apply |
| P17 | {n} passen nicht in die nächsten Tage und bleiben, wo sie sind. | {n} do not fit the coming days and stay where they are. |
| P17b | {n} sind fest und bleiben auf ihrem Tag. | {n} are fixed and stay on their day. |
| P21 | {n} stehen unter „Frist vorbei“. | {n} are under “Deadline passed”. |
| P22 | Schon auf heute | Already on today |
| P18 | {n} erledigt. (toast, with „Rückgängig“) | {n} done. |
| P18b | {n} erledigt, Rechnungen als heute bezahlt. (toast when the batch held an invoice) | {n} done, invoices paid as of today. |
| P18c | Erledigt, als heute bezahlt. (toast of a single tick on an invoice – row, round, steps) | Done, paid as of today. |
| P19 | Durchgang anbieten | Offer the pass |
| P20 | {n} erledigt (selection bar; the count is the tickable part) | {n} done |

Rejected: „Liegen geblieben“ ([FOCUS-WORDING](../FOCUS-WORDING.md) rejects it; the brief's own word, kept out of the UI), „Aufholen“, „Rückstand“, „Seit {n} Tagen“, „Du hast … verpasst“, „Aufräumen“ (it reads as a chore), any fixed number of things „for a day“.

## Done and closing (package 5)

„Tag abschließen“ exists as the section title of the „Heute“ card (`t.focus.progress.wrapTitle`). These existing strings change to match: the card's button `t.focus.progress.wrapRest` „Rest verteilen“ → D3; its line `wrapRestLine` → D4b; the evening notification `t.planner.rest.notifyTitle` „Rest verteilen?“ → D3b, `notifyBody` → D4b; its setting `restReminder` → D11 and the hint → D11b. `t.planner.rest.link` (week widget) and every „Rest verteilen“ in the overview stay.

| Id | German | English |
| --- | --- | --- |
| D1 | Geschafft | Done |
| D2 | Wieder öffnen | Reopen |
| D3 | Tag abschließen | Close the day |
| D3b | Tag abschließen? | Close the day? |
| D4b | Ansehen, was geschafft ist, und das Offene ablegen. | See what is done and put away what is open. |
| D4 | Das ist heute geschafft. | This is done today. |
| D5 | Und das Offene? | And what is open? |
| D6 | Auf die nächsten Tage verteilen · Ohne Tag · Liegen lassen | Spread over the coming days · Without a day · Leave it |
| D7 | Tag abgeschlossen. | Day closed. |
| D8 | Wieder aufmachen | Open again |
| D9 | Geschafft im Tag zeigen (setting) | Show what is done in the day |
| D10 | Tag abschließen anbieten (setting) | Offer to close the day |
| D11 | „Tag abschließen?“ am Abend (setting of the evening notification) | “Close the day?” in the evening |
| D11b | Eine ruhige Erinnerung am Abend. Abgelegt wird erst nach deinem Tipp. | A calm reminder in the evening. Nothing is put away before your tap. |

Rejected: any count across days („diese Woche 12 geschafft“), praise that grades („Stark!“, „Nur 2?“).
