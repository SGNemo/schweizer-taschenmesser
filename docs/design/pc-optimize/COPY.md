# PC optimieren – every word (de, en)

Keys live in a new block `disk.opt` in `web/src/strings.ts` (German source) and `web/src/i18n/locales/en/` (same keys); the key column drops the `disk.` prefix. Functions take their arguments as named in [CONCEPT](CONCEPT.md). Numbers and dates through `core/i18n/format`. Rules: no exclamation marks, no "solltest", no speed promise, every cost said; "Nachsehen" is the one word for re-reading; "Profil zurücknehmen" undoes a profile, "Alle zurücksetzen" resets the settings.

## Tab and page

| Key | Deutsch | English |
| --- | --- | --- |
| `tabs.optimize` | Optimieren | Optimise |
| `opt.lead` | Was auf diesem PC etwas bringt – und was es kostet. Jede Änderung siehst du vorher und kannst sie zurücknehmen. | What helps on this PC – and what it costs. You see every change first and can take it back. |
| `opt.onlyWindows` | Optimieren gibt es nur unter Windows. Auf diesem Gerät ändert Nemo hier nichts. | Optimising is only available on Windows. Nemo changes nothing here on this device. |
| `opt.loading` | Nemo sieht nach … | Nemo is checking … |
| `opt.failed` | Nemo konnte diesen PC gerade nicht lesen. | Nemo could not read this PC just now. |
| `opt.check` | Nachsehen | Check again |
| `opt.resetHint` | Setzt die Einstellungen auf den Stand vor deiner ersten Änderung zurück. Autostart-Einträge nimmst du im Verlauf einzeln zurück. | Returns the settings to how they were before your first change. Take back autostart entries one by one in the history. |

## Befund

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.befund.eyebrow` | Befund | Findings |
| `opt.befund.title` | Was Nemo auf diesem PC sieht | What Nemo sees on this PC |
| `opt.befund.readAt(time)` | gelesen um {time} | checked at {time} |
| `opt.befund.autostart(n)` | {n} Programm startet mit Windows. / {n} Programme starten mit Windows. | {n} program starts with Windows. / {n} programs start with Windows. |
| `opt.befund.autostartSub` | Weniger Programme beim Start heißt: schneller bereit, mehr Speicher frei. | Fewer programs at start-up means ready sooner, with more memory free. |
| `opt.befund.autostartAction` | Ansehen | Review |
| `opt.befund.driveFull(drive, pct)` | Laufwerk {drive} ist zu {pct} % voll. | Drive {drive} is {pct} % full. |
| `opt.befund.driveSub` | Ab etwa 85 % wird eine SSD spürbar langsamer. | From about 85 %, an SSD gets noticeably slower. |
| `opt.befund.driveAction` | Aufräumen öffnen | Open clean-up |
| `opt.befund.refresh(now, max)` | Dein Hauptbildschirm läuft mit {now} Hz, kann aber {max} Hz. | Your main display runs at {now} Hz but can do {max} Hz. |
| `opt.befund.refreshSub(max)` | Mit {max} Hz wirken Bewegungen in Spielen und beim Scrollen flüssiger. | At {max} Hz, motion in games and scrolling looks smoother. |
| `opt.befund.refreshAction` | In Windows öffnen | Open in Windows |
| `opt.befund.saver` | Aktiver Energiesparplan: Energiesparmodus. | Active power plan: Power saver. |
| `opt.befund.saverSub` | Er spart Strom und bremst dafür den Prozessor. An diesem PC ohne Akku bringt das wenig. | It saves power by slowing the processor. On this PC without a battery that gains little. |
| `opt.befund.saverAction` | Ausbalanciert wählen | Choose Balanced |
| `opt.befund.fine(list)` | Sieht gut aus: {list}. | Looks fine: {list}. |
| `opt.befund.fineItem.*` | gameMode: Spielmodus an · drives: Laufwerke gesund · refresh: Bildschirm mit voller Bildrate · plan: Energiesparplan passt | gameMode: Game Mode on · drives: drives healthy · refresh: display at full refresh rate · plan: power plan fits |
| `opt.befund.allFine` | Nemo sieht hier gerade nichts, was sich lohnt. | Nemo sees nothing worth changing here right now. |
| `opt.befund.fold` / `opt.befund.unfold` | Befund einklappen / Befund zeigen | Hide findings / Show findings |

## Profile

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.profile.eyebrow` | Profile | Profiles |
| `opt.profile.title` | Mit einem Klick vorbereiten | Get ready in one click |
| `opt.profile.note` | Ein Profil zeigt vorher, was es ändert, und lässt sich mit einem Klick zurücknehmen. Nichts wechselt von selbst. | A profile shows what it changes first and can be taken back in one click. Nothing switches on its own. |
| `opt.profile.play.name` | Spielen | Gaming |
| `opt.profile.play.desc` | Mehr Leistung am Netzteil, dazu drei Schritte in Windows: Aufnahme aus, Nicht stören, Spiele im Fenster. | More performance on mains power, plus three steps in Windows: recording off, do not disturb, windowed games. |
| `opt.profile.battery.name` | Akku | Battery |
| `opt.profile.battery.desc` | Sparsamer Energiesparplan, dazu zwei Schritte in Windows: weniger Hintergrund, Aufnahme aus. | Power-saving plan, plus two steps in Windows: less in the background, recording off. |
| `opt.profile.counts(changes, hints)` | {changes} Änderung · {hints} Hinweise (Plural je Zahl) | {changes} change · {hints} hints (plural per number) |
| `opt.profile.preview` | Vorschau | Preview |
| `opt.profile.lastApplied(time)` | Zuletzt übernommen: {time} | Last applied: {time} |
| `opt.profile.undo` | Profil zurücknehmen | Take back profile |
| `opt.profile.applied(n)` | Profil „Spielen“ übernommen: {n} Änderung. | Profile "Gaming" applied: {n} change. |
| `opt.profile.undone` | Profil zurückgenommen. | Profile taken back. |
| `opt.profile.undoStale` | Der Energiesparplan wurde inzwischen in Windows geändert. Nemo lässt ihn so. | The power plan was changed in Windows since. Nemo leaves it as it is. |
| `opt.profile.undoNewer` | Du hast den Energiesparplan danach noch einmal umgestellt. Nimm zuerst diese Änderung im Verlauf zurück. | You changed the power plan again afterwards. Take back that change in the history first. |

## Preview

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.preview.title(name)` | Profil „{name}“ – Vorschau | Profile "{name}" – preview |
| `opt.preview.lead` | Das ändert sich. Du kannst einzelne Punkte abwählen. | This is what changes. You can deselect single items. |
| `opt.preview.nemo` | Nemo stellt um | Nemo changes |
| `opt.preview.windows` | Machst du in Windows | You do in Windows |
| `opt.preview.fine` | Schon so | Already set |
| `opt.preview.fromTo(from, to)` | {from} → {to} | {from} → {to} |
| `opt.preview.open` | Öffnen | Open |
| `opt.preview.noHighPlan` | Dieser PC hat keinen Plan „Höchstleistung“. Stell in Windows den Energiemodus auf „Beste Leistung“. | This PC has no "High performance" plan. Set the power mode to "Best performance" in Windows. |
| `opt.preview.after` | Danach steht es im Verlauf und lässt sich zurücknehmen. | It then appears in the history and can be taken back. |
| `opt.preview.apply(n)` | {n} Änderung übernehmen / {n} Änderungen übernehmen | Apply {n} change / Apply {n} changes |
| `opt.preview.done` | Fertig | Done |
| `opt.preview.cancel` | Abbrechen | Cancel |
| `opt.preview.step.capture` | Hintergrundaufnahme ausschalten | Turn off background recording |
| `opt.preview.step.windowed` | Optimierungen für Spiele im Fenster einschalten | Turn on optimisations for windowed games |
| `opt.preview.step.dnd` | Nicht stören beim Spielen einschalten | Turn on do not disturb while gaming |
| `opt.preview.step.background` | Hintergrundaktivität von Apps begrenzen | Limit apps' background activity |
| `opt.preview.fine.gameMode` | Spielmodus ist an. | Game Mode is on. |

## States

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.state.on` / `opt.state.off` | Laut Windows: an / Laut Windows: aus | According to Windows: on / According to Windows: off |
| `opt.state.unknown` | Unbekannt | Unknown |
| `opt.state.cannotCheck` | Nemo kann das nicht nachsehen. | Nemo can't check this. |
| `opt.state.managed` | Von deiner Organisation festgelegt | Set by your organisation |
| `opt.state.hz(now, max)` | {now} Hz von {max} Hz | {now} Hz of {max} Hz |
| `opt.state.jumpNow(state)` | jetzt: {state} | now: {state} |
| `opt.power.allAccounts` | Gilt für alle Konten dieses PCs. | Applies to all accounts on this PC. |

## Rows (`opt.row.<id>.title`, `.gain`, `.cost`, `.for`; "Bringt:", "Kostet:", "Für:" are `opt.label.gain|cost|for`)

| Id | Titel / Title | Bringt / Gain | Kostet / Cost | Für / For |
| --- | --- | --- | --- | --- |
| autostart | Autostart-Programme / Start-up programs | Schneller bereit nach dem Anmelden, mehr Speicher frei. / Ready sooner after signing in, more memory free. | Ausgeschaltete Programme starten erst, wenn du sie öffnest. / Programs you switch off start only when you open them. | alle / everyone |
| plan | Energiesparplan / Power plan | Mehr Leistung am Netzteil; am Laptop mehr Akku mit dem sparsamen Plan. / More performance on mains; more battery on a laptop with the saving plan. | Mehr Leistung heißt mehr Strom und Wärme. / More performance means more power and heat. | alle; am Laptop mit Bedacht / everyone; with care on a laptop |
| refresh | Bildwiederholrate / Refresh rate | Flüssigere Bewegung. / Smoother motion. | Etwas mehr Strom. / A little more power. | wer spielt oder viel scrollt / gaming or a lot of scrolling |
| pointer | Mausbeschleunigung / Pointer acceleration | Ausgeschaltet: gleiche Handbewegung, gleicher Weg des Zeigers. / Off: same hand movement, same pointer travel. | Ungewohnt, wenn du sie lange benutzt hast. / Feels unfamiliar if you used it for a long time. | Geschmackssache – kein Tempo / a matter of taste – not speed |
| gameMode | Spielmodus / Game Mode | Windows bevorzugt das Spiel im Vordergrund. / Windows favours the game in front. | Selten langsamer in einzelnen Spielen. / Rarely slower in single games. | wer spielt / gaming |
| capture | Hintergrundaufnahme / Background recording | Etwas mehr Leistung beim Spielen, vor allem mit Grafik im Prozessor. / A bit more performance while gaming, mostly with graphics in the processor. | Du kannst die letzten Minuten nicht mehr nachträglich speichern. / You can no longer save the last minutes afterwards. | wer spielt / gaming |
| windowed | Optimierungen für Spiele im Fenster / Optimisations for windowed games | Weniger Verzögerung bei älteren Spielen im randlosen Fenster. / Less delay in older games in a borderless window. | Selten Probleme mit einzelnen Spielen. / Rarely problems with single games. | ältere Spiele im Fenster / older windowed games |
| dnd | Nicht stören beim Spielen / Do not disturb while gaming | Keine Benachrichtigungen mitten im Spiel. / No notifications mid-game. | Du siehst sie erst danach. / You see them afterwards. | wer spielt / gaming |
| background | Hintergrundaktivität von Apps / Apps' background activity | Etwas mehr Akku. / A bit more battery. | Diese Apps melden sich seltener. / Those apps notify you less. | Laptops / laptops |
| gpuPerApp | Spiel auf der starken Grafik / Game on the strong graphics | Mehr Bilder pro Sekunde, wenn ein Spiel auf der schwachen Grafik landet. / More frames when a game lands on the weak graphics. | Weniger Akku. / Less battery. | Laptops mit zwei Grafikchips / laptops with two graphics chips |
| storageSense | Speicheroptimierung / Storage Sense | Windows hält selbst Platz frei. / Windows keeps space free by itself. | Es löscht nach seinen Regeln. / It deletes by its own rules. | wer nicht aufräumen mag / if you'd rather not tidy up |
| tips | Tipps und Vorschläge / Tips and suggestions | Weniger Ablenkung. / Fewer distractions. | – | wer Ruhe will / if you want calm |
| diagnostics | Diagnosedaten / Diagnostic data | Weniger Daten an Microsoft. / Less data to Microsoft. | – | wer weniger teilen will / if you want to share less |
| notifications | Benachrichtigungen / Notifications | Weniger Unterbrechungen. / Fewer interruptions. | Du verpasst vielleicht etwas. / You may miss something. | wer Ruhe will / if you want calm |
| apps | Vorinstallierte Apps / Preinstalled apps | Platz, und weniger im Autostart. / Space, and less at start-up. | Neu installieren geht über den Store. / Reinstall through the Store. | alle / everyone |
| updates | Windows Update / Windows Update | Neue Treiber und Korrekturen. / New drivers and fixes. | Ein Neustart zur passenden Zeit. / A restart at a good time. | alle / everyone |
| vbs | Speicherintegrität / Memory integrity | – (only text: `opt.row.vbs.text`) | – | – |
| ram | Arbeitsspeicher / Memory | – | – | – |
| driver | Grafiktreiber / Graphics driver | – | – | – |
| clock | Prozessortakt / Processor clock | – | – | – |

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.row.vbs.text(on)` | An. Schützt Windows vor bösartigen Treibern. Nemo schlägt nicht vor, sie auszuschalten. / Aus. In Windows-Sicherheit kannst du sie einschalten. | On. Protects Windows from malicious drivers. Nemo does not suggest turning it off. / Off. You can turn it on in Windows Security. |
| `opt.row.ram.slower(now, rated)` | Läuft mit {now} von {rated} MT/s. Mehr geht nur im BIOS; das macht Nemo nicht. | Runs at {now} of {rated} MT/s. More is only possible in the BIOS; Nemo does not do that. |
| `opt.row.driver.text(version, date)` | Version {version} vom {date}. | Version {version} from {date}. |
| `opt.row.clock.down` | Der Prozessor taktet gerade herunter, um Strom oder Wärme zu sparen. Unter Last ist das normal, im Ruhezustand auch. | The processor is clocking down to save power or heat. That is normal, under load and at rest. |
| `opt.row.clock.normal` | Der Prozessor läuft mit seinem normalen Takt. | The processor runs at its normal clock. |

## Groups, since, guided, journal

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.group.start` · `spielen` · `energie` · `ruhiger` · `windows` · `ansehen` | Start · Spielen · Energie · Ruhiger und privater · Macht Windows selbst · Nur zum Ansehen | Start-up · Gaming · Power · Calmer and more private · Windows does this · Just to see |
| `opt.group.ruhigerNote` | Macht den PC nicht schneller, aber ruhiger. | Does not make the PC faster, but calmer. |
| `opt.group.windowsNote` | Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle und sieht danach nach. | Only Windows changes these. Nemo opens the right place and checks afterwards. |
| `opt.autostartToggle(n)` | {n} Programme ansehen | Review {n} programs |
| `opt.since.title` | Seit deiner ersten Änderung | Since your first change |
| `opt.since.note` | Aus dem Verlauf – Nemo speichert dafür nichts extra. | From the history – Nemo stores nothing extra for this. |
| `opt.since.before` / `opt.since.now` | Vorher / Jetzt | Before / Now |
| `opt.since.autostart` / `opt.since.plan` | Programme beim Start / Energiesparplan | Programs at start-up / Power plan |
| `opt.since.noBoot` | Ob Windows dadurch schneller startet, kann Nemo ohne Administratorrechte nicht messen. | Nemo cannot measure whether Windows starts faster without administrator rights. |
| `opt.guide.open` / `opt.guide.check` | In Windows öffnen / Nachsehen | Open in Windows / Check |
| `opt.guide.checking` | Nemo sieht nach … | Nemo is checking … |
| `opt.guide.machine.title` | Autostart für alle Konten | Start-up for all accounts |
| `opt.guide.machine.lead(n)` | Diese {n} Programme starten für jedes Konto. Ändern kann sie nur ein Administratorkonto – Windows fragt dann selbst nach. | These {n} programs start for every account. Only an administrator account can change them – Windows asks for it itself. |
| `opt.guide.machine.steps` | 1 Öffne die Autostart-Seite in Windows. · 2 Schalte aus, was du beim Start nicht brauchst. · 3 Komm zurück und tippe auf „Nachsehen“. | 1 Open the start-up page in Windows. · 2 Switch off what you don't need at start-up. · 3 Come back and tap "Check". |
| `opt.guide.machine.result(on, n)` | Jetzt starten {on} von {n} Programmen für alle Konten. | {on} of {n} programs now start for all accounts. |
| `opt.guide.gpuSched.title` | Hardwarebeschleunigte GPU-Planung | Hardware-accelerated GPU scheduling |
| `opt.guide.gpuSched.lead` | Bringt in Spielen meist nichts Messbares; Frame Generation braucht sie. Windows fragt nach Administratorrechten und will danach neu starten. | Usually nothing measurable in games; frame generation needs it. Windows asks for administrator rights and wants a restart afterwards. |
| `opt.journal.profile(name)` | Profil „{name}“ übernommen | Profile "{name}" applied |
| `opt.journal.pointer(on)` | Mausbeschleunigung: {on ? Aus → Ein : Ein → Aus} | Pointer acceleration: {on ? Off → On : On → Off} |
| `opt.openFailed` | Das ließ sich nicht öffnen. Die Seite gibt es in dieser Windows-Version vielleicht nicht. | That could not be opened. This Windows version may not have the page. |
