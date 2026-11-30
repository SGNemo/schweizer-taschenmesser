# PC optimieren – every word (de, en)

Keys live in a new block `disk.opt` in `web/src/strings.ts` (German source) and `web/src/i18n/locales/en/` (same keys); the key column drops the `disk.` prefix. Functions take their arguments as named in [CONCEPT](CONCEPT.md). Numbers and dates through `core/i18n/format`. Rules: no exclamation marks, both plural forms spelled for every count, no "solltest", no speed promise, every cost said; "Nachsehen" is the one word for re-reading; "Profil zurücknehmen" undoes a profile, "Alle zurücksetzen" resets the settings. Where a mockup text differs (the old reset hint, "Mit einem Klick vorbereiten", "tippe"), this file wins.

## Tab and page

| Key | Deutsch | English |
| --- | --- | --- |
| `tabs.optimize` | Optimieren | Optimise |
| `opt.lead` | Was auf diesem PC etwas bringt – und was es kostet. Was Nemo ändert, kannst du zurücknehmen; anderes öffnet Nemo dir in Windows. | What helps on this PC – and what it costs. What Nemo changes you can take back; the rest Nemo opens for you in Windows. |
| `opt.onlyWindows` | Optimieren gibt es nur unter Windows. Auf diesem Gerät ändert Nemo hier nichts. | Optimising is only available on Windows. Nemo changes nothing here on this device. |
| `opt.loading` | Nemo sieht nach … | Nemo is checking … |
| `opt.failed` | Nemo konnte diesen PC gerade nicht lesen. | Nemo could not read this PC just now. |
| `opt.check` | Nachsehen | Check again |
| `opt.checkLabel(title)` | Nachsehen: {title} (Name des Knopfs einer Zeile oder Karte; der Befund behält „Nachsehen“) | Check again: {title} |
| `opt.openInWindows` | In Windows öffnen | Open in Windows |
| `opt.openInWindowsLabel(title)` | In Windows öffnen: {title} | Open in Windows: {title} |
| `opt.viewInWindows` | In Windows ansehen | View in Windows |
| `opt.resetHint` | Setzt die Einstellungen auf den Stand vor deiner ersten Änderung zurück. Autostart-Einträge nimmst du im Verlauf einzeln zurück. | Returns the settings to how they were before your first change. Take back start-up entries one by one in the history. |

## Befund

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.befund.eyebrow` | Befund | Findings |
| `opt.befund.title` | Was Nemo auf diesem PC sieht | What Nemo sees on this PC |
| `opt.befund.readAt(time)` | gelesen um {time} | checked at {time} |
| `opt.befund.autostart(n)` | 1 Programm startet mit Windows. / {n} Programme starten mit Windows. | 1 program starts with Windows. / {n} programs start with Windows. |
| `opt.befund.autostartSub` | Weniger Programme beim Start heißt: schneller bereit, mehr Speicher frei. | Fewer programs at start-up means ready sooner, with more memory free. |
| `opt.befund.autostartAction` | Ansehen | Review |
| `opt.befund.driveFull(drive, pct)` | Laufwerk {drive} ist zu {pct} % voll. | Drive {drive} is {pct} % full. |
| `opt.befund.driveSubSsd` | Ab etwa 85 % kann eine SSD langsamer schreiben. | From about 85 %, an SSD can write more slowly. |
| `opt.befund.driveSub` | Mehr freier Platz gibt Windows Luft für Updates. | More free space gives Windows room for updates. |
| `opt.befund.driveAction` | Aufräumen öffnen | Open clean-up |
| `opt.befund.refresh(now, max)` | Dein Hauptbildschirm läuft mit {now} Hz, kann aber {max} Hz. | Your main display runs at {now} Hz but can do {max} Hz. |
| `opt.befund.refreshSub(max)` | Mit {max} Hz wirken Bewegungen in Spielen und beim Scrollen flüssiger. | At {max} Hz, motion in games and scrolling looks smoother. |
| `opt.befund.refreshAction` | In Windows öffnen | Open in Windows |
| `opt.befund.saver` | Aktiver Energiesparplan: Energiesparmodus. | Active power plan: Power saver. |
| `opt.befund.saverSub` | Er spart Strom und bremst dafür den Prozessor. An diesem PC ohne Akku bringt das wenig. | It saves power by slowing the processor. On a PC without a battery there is little to gain from it. |
| `opt.befund.saverAction` | Ausbalanciert wählen | Choose Balanced |
| `opt.befund.fine(list)` | Sieht gut aus: {list}. (Liste über den Listen-Formatter von `core/i18n/format`, „und“) | Looks fine: {list}. (list formatter, "and") |
| `opt.befund.fineItem.*` | gameMode: Spielmodus an · drives: Systemlaufwerk hat genug Platz · refresh: Bildschirm mit voller Bildrate · plan: Energiesparplan passt | gameMode: Game Mode on · drives: system drive has room · refresh: display at full refresh rate · plan: power plan fits |
| `opt.befund.allFine` | Nemo sieht hier gerade nichts, was sich lohnt. | Nemo sees nothing worth changing here right now. |
| `opt.befund.fold` / `opt.befund.unfold` | Befund einklappen / Befund zeigen | Hide findings / Show findings |
| `opt.since.fold` / `opt.since.unfold` | Vergleich einklappen / Vergleich zeigen | Hide comparison / Show comparison |
| `opt.group.fold(name)` / `opt.group.unfold(name)` | {name} einklappen / {name} zeigen | Hide {name} / Show {name} |

## Profile

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.profile.eyebrow` | Profile | Profiles |
| `opt.profile.title` | Zum Spielen vorbereiten | Get ready for gaming |
| `opt.profile.note` | Ein Profil zeigt vorher, was es ändert. Was Nemo dabei umstellt, nimmst du mit einem Klick zurück. Nichts wechselt von selbst. | A profile shows what it changes first. You can take back what Nemo switches in one click. Nothing switches on its own. |
| `opt.profile.play.name` | Spielen | Gaming |
| `opt.profile.play.desc` | Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig), dazu Schritte in Windows: Aufnahme aus, Nicht stören, Spiele im Fenster (nur die auf diesem Windows verfügbaren). | A little more headroom for the processor on mains power (usually small on desktops), plus steps in Windows: recording off, do not disturb, windowed games (only those available on this Windows). |
| `opt.profile.play.descSteps(steps)` | Schritte in Windows: {steps}. (ohne Planänderung: schon so, kein Plan oder nicht gelesen) | Steps in Windows: {steps}. |
| `opt.profile.play.descPlan` | Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig). (Planänderung, aber kein Schritt auf diesem Windows) | A little more headroom for the processor on mains power (usually small on desktops). |
| `opt.profile.play.step.*` | capture: Aufnahme aus · dnd: Nicht stören · windowed: Spiele im Fenster · gameMode: Spielmodus prüfen (Liste in `desc`/`descSteps`, nur verbleibende Schritte; nichts zu tun: keine Beschreibung, `counts` sagt `allSet`) | capture: recording off · dnd: do not disturb · windowed: windowed games · gameMode: check Game Mode |
| `opt.profile.battery.name` | Akku | Battery |
| `opt.profile.battery.desc(steps)` / `.descSteps(steps)` / `.descPlan` | Sparsamer Plan, dazu Schritte in Windows: {steps}. / Schritte in Windows: {steps}. / Sparsamer Plan. · `step.*`: background: weniger Hintergrund · capture: Aufnahme aus | Power-saving plan, plus steps in Windows: {steps}. / Steps in Windows: {steps}. / Power-saving plan. · background: less in the background · capture: recording off |
| `opt.profile.counts(changes, hints)` | 1 Änderung / {changes} Änderungen · 1 Hinweis / {hints} Hinweise (0 Änderungen: nur die Hinweise; 0 und 0: `opt.profile.allSet`) | 1 change / {changes} changes · 1 hint / {hints} hints (0 changes: hints only; 0 and 0: `opt.profile.allSet`) |
| `opt.profile.allSet` | Alles schon so. | All set already. |
| `opt.profile.preview` | Vorschau | Preview |
| `opt.profile.lastApplied(time)` | Zuletzt übernommen: {time} | Last applied: {time} |
| `opt.profile.undo` | Profil zurücknehmen | Take back profile |
| `opt.profile.undoLabel(entry)` | Profil zurücknehmen: {entry} (Name des Knopfs im Verlauf) | Take back profile: {entry} |
| `opt.profile.applied(name, n)` | Profil „{name}“ übernommen: 1 Änderung. / … {n} Änderungen. | Profile "{name}" applied: 1 change. / … {n} changes. |
| `opt.profile.undone` | Profil zurückgenommen. | Profile taken back. |
| `opt.profile.undoneWindows` | Was du in Windows umgestellt hast, bleibt so. | What you changed in Windows stays as it is. |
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
| `opt.preview.openLabel(step)` | Öffnen: {step} | Open: {step} |
| `opt.preview.planUnknown` | Den Energiesparplan kann Nemo gerade nicht nachsehen. | Nemo can't check the power plan right now. |
| `opt.preview.noHighPlan` | Dieser PC hat keinen Plan „Höchstleistung“. Stell in Windows den Energiemodus auf „Beste Leistung“. | This PC has no "High performance" plan. Set the power mode to "Best performance" in Windows. |
| `opt.preview.after` | Danach steht es im Verlauf und lässt sich zurücknehmen. | It then appears in the history and can be taken back. |
| `opt.preview.apply(n)` | {n} Änderung übernehmen / {n} Änderungen übernehmen | Apply {n} change / Apply {n} changes |
| `opt.preview.done` | Fertig | Done |
| `opt.preview.cancel` | Abbrechen | Cancel |
| `opt.preview.step.capture` | Hintergrundaufnahme ausschalten | Turn off background recording |
| `opt.preview.step.windowed` | Optimierungen für Spiele im Fenster einschalten | Turn on optimisations for windowed games |
| `opt.preview.step.dnd` | Nicht stören beim Spielen einschalten | Turn on do not disturb while gaming |
| `opt.preview.step.background` | Hintergrundaktivität von Apps begrenzen | Limit apps' background activity |
| `opt.preview.fine.gameMode` | Spielmodus ist an. (nur mit geprüftem Lesewert) | Game Mode is on. (verified read only) |
| `opt.preview.step.gameMode` | Spielmodus prüfen | Check Game Mode |
| `opt.preview.fine.plan` | Der Energiesparplan steht schon auf Höchstleistung. | The power plan is already on High performance. |
| `opt.preview.fine.planSaver` | Der Energiesparplan steht schon auf Energiesparmodus. („Akku“) | The power plan is already on Power saver. |

## States

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.state.on` / `opt.state.off` | Laut Windows: an / Laut Windows: aus | According to Windows: on / According to Windows: off |
| `opt.state.onInline` / `opt.state.offInline` | laut Windows an / laut Windows aus | on, according to Windows / off, according to Windows |
| `opt.state.unknown` | Unbekannt | Unknown |
| `opt.state.cannotCheck` | Nemo kann das nicht nachsehen. | Nemo can't check this. |
| `opt.state.cannotCheckGroup` | Ob das schon so ist, kann Nemo hier nicht nachsehen. (einmal je Liste, statt je Zeile) | Nemo can't check here whether these are already set. |
| `opt.state.managed` | Von deiner Organisation festgelegt | Set by your organisation |
| `opt.state.hz(now, max)` | {now} Hz von {max} Hz | {now} Hz of {max} Hz |
| `opt.state.jumpNow(state)` | jetzt: {state} (mit `onInline`/`offInline`/`unknown` klein; `cannotCheck` steht allein, ohne „jetzt:“) | now: {state} (inline forms; `cannotCheck` stands alone) |
| `opt.power.allAccounts` | Gilt für alle Konten dieses PCs. | Applies to all accounts on this PC. |

## Rows (`opt.row.<id>.title`, `.gain`, `.cost`, `.for`; "Bringt:", "Kostet:", "Für:" are `opt.label.gain|cost|for`)

| Id | Titel / Title | Bringt / Gain | Kostet / Cost | Für / For |
| --- | --- | --- | --- | --- |
| autostart | Autostart-Programme / Start-up programs | Schneller bereit nach dem Anmelden, mehr Speicher frei. / Ready sooner after signing in, more memory free. | Ausgeschaltete Programme starten erst, wenn du sie öffnest. / Programs you switch off start only when you open them. | alle / everyone |
| plan | Energiesparplan / Power plan | Etwas mehr Leistung am Netzteil, auf Desktop-PCs meist wenig; am Laptop mehr Akku mit dem sparsamen Plan. / A little more performance on mains, usually small on desktops; more battery on a laptop with the saving plan. | Mehr Leistung heißt mehr Strom und Wärme. / More performance means more power and heat. | alle; am Laptop mit Bedacht / everyone; with care on a laptop |
| refresh | Bildwiederholrate / Refresh rate | Flüssigere Bewegung. / Smoother motion. | Etwas mehr Strom. / A little more power. | wer spielt oder viel scrollt / gaming or a lot of scrolling |
| pointer | Mausbeschleunigung / Pointer acceleration | Ausgeschaltet: gleiche Handbewegung, gleicher Weg des Zeigers. / Off: same hand movement, same pointer travel. | Ungewohnt, wenn du sie lange benutzt hast. / Feels unfamiliar if you used it for a long time. | Geschmackssache – kein Tempo / a matter of taste – not speed |
| gameMode | Spielmodus / Game Mode | Windows bevorzugt das Spiel im Vordergrund. / Windows favours the game in front. | Selten langsamer in einzelnen Spielen. / Rarely slower in single games. | wer spielt / gaming |
| capture | Hintergrundaufnahme / Background recording | Etwas mehr Leistung beim Spielen, vor allem mit Grafik im Prozessor. / A bit more performance while gaming, mostly with graphics in the processor. | Du kannst die letzten Minuten nicht mehr nachträglich speichern. / You can no longer save the last minutes afterwards. | wer spielt / gaming |
| windowed | Optimierungen für Spiele im Fenster / Optimisations for windowed games | Weniger Verzögerung bei älteren Spielen im randlosen Fenster. / Less delay in older games in a borderless window. | Selten Probleme mit einzelnen Spielen. / Rarely problems with single games. | ältere Spiele im Fenster / older windowed games |
| dnd | Nicht stören beim Spielen / Do not disturb while gaming | Keine Benachrichtigungen mitten im Spiel. / No notifications mid-game. | Du siehst sie erst danach. / You see them afterwards. | wer spielt / gaming |
| background | Hintergrundaktivität von Apps / Apps' background activity | Etwas mehr Akku. / A bit more battery. | Diese Apps melden sich seltener. / Those apps notify you less. | Laptops / laptops |
| gpuPerApp | Spiel auf dem starken Grafikchip / Game on the stronger graphics chip | Mehr Bilder pro Sekunde, wenn ein Spiel auf der schwachen Grafik landet. / More frames when a game lands on the weak graphics. | Weniger Akku. / Less battery. | Laptops mit zwei Grafikchips / laptops with two graphics chips |
| storageSense | Speicheroptimierung / Storage Sense | Windows hält selbst Platz frei. / Windows keeps space free by itself. | Es löscht nach seinen Regeln. / It deletes by its own rules. | wer nicht aufräumen mag / if you'd rather not tidy up |
| tips | Tipps und Vorschläge / Tips and suggestions | Weniger Ablenkung. / Fewer distractions. | – | wer Ruhe will / if you want calm |
| diagnostics | Diagnosedaten / Diagnostic data | Weniger Daten an Microsoft. / Less data to Microsoft. | – | wer weniger teilen will / if you want to share less |
| notifications | Benachrichtigungen / Notifications | Weniger Unterbrechungen. / Fewer interruptions. | Du verpasst vielleicht etwas. / You may miss something. | wer Ruhe will / if you want calm |
| apps | Vorinstallierte Apps / Preinstalled apps | Platz; und weniger im Autostart, wenn sie dort stehen. / Space; and less at start-up, if they are there. | Neu installieren geht über den Store. / Reinstall through the Store. | alle / everyone |
| updates | Windows Update / Windows Update | Neue Treiber und Korrekturen. / New drivers and fixes. | Ein Neustart zur passenden Zeit. / A restart at a good time. | alle / everyone |
| vbs | Speicherintegrität / Memory integrity | – (only text: `opt.row.vbs.text`) | – | – |
| ram | Arbeitsspeicher / Memory | – | – | – |
| driver | Grafiktreiber / Graphics driver | – | – | – |
| clock | Prozessortakt / Processor clock | – | – | – |

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.row.vbs.text(on)` | An. Schützt Windows vor bösartigen Treibern. Nemo schlägt nicht vor, sie auszuschalten. / Aus. In Windows-Sicherheit kannst du sie einschalten. | On. Protects Windows from malicious drivers. Nemo does not suggest turning it off. / Off. You can turn it on in Windows Security. |
| `opt.row.ram.equal(now)` | Läuft mit {now} MT/s. Ob mehr ginge, kann Nemo nicht erkennen – das zeigt nur das BIOS. | Runs at {now} MT/s. Nemo cannot tell whether more is possible – only the BIOS shows that. |
| `opt.row.ram.slower(now, rated)` | Läuft mit {now} von {rated} MT/s. Mehr geht nur im BIOS; das macht Nemo nicht. | Runs at {now} of {rated} MT/s. More is only possible in the BIOS; Nemo does not do that. |
| `opt.row.driver.versionOnly(version)` | Version {version}. | Version {version}. |
| `opt.row.driver.text(version, date)` | Version {version} vom {date}. | Version {version}, dated {date}. |
| `opt.row.clock.down` | Der Prozessor läuft gerade unter seinem Grundtakt. Solange der PC wenig zu tun hat, ist das normal und spart Strom. | The processor is running below its base clock. While the PC has little to do, that is normal and saves power. |
| `opt.row.clock.idle` | „Nachsehen“ zeigt, ob der Prozessor gerade unter seinem Grundtakt läuft. | "Check again" shows whether the processor is running below its base clock right now. |
| `opt.row.clock.normal` | Der Prozessor läuft mit seinem normalen Takt. | The processor runs at its normal clock. |

## Groups, since, guided, journal

| Key | Deutsch | English |
| --- | --- | --- |
| `opt.group.start` · `spielen` · `energie` · `ruhiger` · `windows` · `ansehen` | Start · Spielen · Energie · Ruhiger und privater · Macht Windows selbst · Nur zum Ansehen | Start-up · Gaming · Power · Calmer and more private · Windows does this · Just to see |
| `opt.group.ruhigerNote` | Macht den PC nicht schneller – nur ruhiger, privater oder übersichtlicher. | Does not make the PC faster – only calmer, more private or clearer. |
| `opt.group.windowsNote` | Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle. | Only Windows changes these. Nemo opens the right place. |
| `opt.autostartToggle(n)` | 1 Programm ansehen / {n} Programme ansehen | Review 1 program / Review {n} programs |
| `opt.since.title` | Seit deiner ersten Änderung | Since your first change |
| `opt.since.note` | Aus dem Verlauf – Nemo speichert dafür nichts extra. | From the history – Nemo stores nothing extra for this. |
| `opt.since.before` / `opt.since.now` | Vorher / Jetzt | Before / Now |
| `opt.since.autostart` / `opt.since.plan` | Programme beim Start / Energiesparplan | Programs at start-up / Power plan |
| `opt.since.noBoot` | Ob Windows dadurch schneller startet, kann Nemo ohne Administratorrechte nicht messen. | Without administrator rights, Nemo cannot measure whether Windows now starts faster. |
| `opt.guide.open` / `opt.guide.check` | In Windows öffnen / Nachsehen | Open in Windows / Check again |
| `opt.guide.checking` | Nemo sieht nach … | Nemo is checking … |
| `opt.guide.machine.title` | Autostart für alle Konten | Start-up for all accounts |
| `opt.guide.machine.lead(n)` | Dieses Programm startet für jedes Konto. / Diese {n} Programme starten für jedes Konto. Ändern kann sie nur ein Administratorkonto – Windows fragt dann selbst nach. | This program starts for every account. / These {n} programs start for every account. Only an administrator account can change them – Windows asks for it itself. |
| `opt.guide.machine.steps` | 1 Öffne die Autostart-Seite in Windows. · 2 Schalte aus, was du beim Start nicht brauchst. · 3 Komm zurück und wähle „Nachsehen“. | 1 Open the start-up page in Windows. · 2 Switch off what you don't need at start-up. · 3 Come back and select "Check again". |
| `opt.guide.machine.result(on, n)` | n = 1: Das Programm startet weiter für alle Konten. / Das Programm startet nicht mehr für alle Konten. · Jetzt startet 1 von {n} Programmen für alle Konten. / Jetzt starten {on} von {n} Programmen für alle Konten. / 0: Keines der {n} Programme startet mehr für alle Konten. | n = 1: The program still starts for all accounts. / The program no longer starts for all accounts. · 1 of {n} programs now starts for all accounts. / {on} of {n} programs now start for all accounts. / 0: None of the {n} programs starts for all accounts any more. |
| `opt.guide.gpuSched.title` | Hardwarebeschleunigte GPU-Planung | Hardware-accelerated GPU scheduling |
| `opt.guide.gpuSched.steps` | 1 Öffne in Windows die Grafikeinstellungen. · 2 Schalte unter „Standardeinstellungen für Grafiken ändern“ die GPU-Planung ein, wenn du Frame Generation nutzt. · 3 Starte den PC neu, wenn Windows darum bittet. | 1 Open the graphics settings in Windows. · 2 Under "Change default graphics settings", turn GPU scheduling on if you use frame generation. · 3 Restart the PC when Windows asks. |
| A3 list words | reuse `disk.startup.on` / `disk.startup.off`: Eingeschaltet / Ausgeschaltet | Switched on / Switched off |
| `opt.guide.gpuSched.lead` | Bringt in Spielen meist nichts Messbares; Frame Generation braucht sie. Windows fragt nach Administratorrechten und will danach neu starten. | Usually nothing measurable in games; frame generation needs it. Windows asks for administrator rights and wants a restart afterwards. |
| `opt.journal.profile(name)` | Profil „{name}“ übernommen | Profile "{name}" applied |
| `opt.label.forRow.*` | animations, dragFullWindows, pointerSonar: wer es ruhiger mag · fileExtensions, hiddenFiles: wer oft mit Dateien arbeitet · advertisingId, trackAppLaunches: wer weniger teilen will | animations, dragFullWindows, pointerSonar: if you like it calmer · fileExtensions, hiddenFiles: if you work with files a lot · advertisingId, trackAppLaunches: if you want to share less |
| `opt.journal.pointer(on)` | Mausbeschleunigung: {on ? Aus → Ein : Ein → Aus} | Pointer acceleration: {on ? Off → On : On → Off} |
| `opt.openFailed` | Das ließ sich nicht öffnen. Die Seite gibt es in dieser Windows-Version vielleicht nicht. | That could not be opened. This Windows version may not have the page. |
