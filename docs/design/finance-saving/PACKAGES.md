# Finance and saving – packages and prompts

Concept: [CONCEPT](CONCEPT.md), [CONCEPT-INTAKE](CONCEPT-INTAKE.md). Words: [COPY](COPY.md). Accessibility: [A11Y](A11Y.md). One hand-off per package in `handoff/`; `handoff/00-common.md` first. Every package is its own branch and PR with a stop after it; the maintainer starts the next.

## Order

| # | Package | Branch | Needs | Review | Merges |
| --- | --- | --- | --- | --- | --- |
| 1 | The number "Noch frei", the card "Geld", recording in the card; all contracts | `feat/finance-free` | – | council | maintainer, when green |
| 2 | "Geht das?" and Bedenkzeit | `feat/finance-check-wait` | 1 | review loop | – |
| 3 | Savings goals: where the money lies, proposal, the rest | `feat/budgets-saving` | 1 | review loop | – |
| 4a | File import: the line, matching, PayPal, drop | `feat/finance-import-line` | 1 | council | – |
| 4b | Ways in: Android file share, PWA share target, watched folder | `feat/finance-import-ways` | 4a | council | **mergt Sven selbst** (new Android entry point, new desktop capability) |
| 5 | Payment notifications (Android) | `feat/finance-payment-notes` | 4b | council | **mergt Sven selbst** (new Android right) |
| 6 | Finance page reordered | `feat/finance-page-order` | 2, 4a | review loop | – |
| M | Measure again, close the round | `docs/finance-saving-close` | all built | – | – |

**Side by side:** 1 runs alone and carries every shared one-time edit: all finance settings keys the later packages read, the finance version bump for `counts` **and** `bankRef` with one no-op migration, the quick-add link "Geht das?" (hidden behind package 2's flag), all events (`bookmark.requested` fields, `transfer.requested` with `undo`, `invoice.settleRequested` with `undo`, `invoice.paid.bookedBy`), all `finance/public.ts` exports, both contributions and the widget head-action slot.

After 1, **2, 3 and 4a may run side by side**; files they still share, honestly:

| Pair | Shared files |
| --- | --- |
| 2 · 3 | `strings.ts`, `i18n/locales/en/budgets.ts` (2's goal link reads nothing; 3 reads its params) |
| 2 · 4a | `modules/finance/routes/FinancePage.tsx`, `modules/finance/services.ts`, `i18n/locales/en/finance.ts`, `strings.ts` |
| 3 · 4a | `modules/finance/services.ts` (`transfer.requested` handler), `i18n/locales/en/finance.ts`, `strings.ts` |

Merge order **2 → 4a → 3**; each later one merges `develop` once before its PR. **4b and 5 are not parallel** (shared `web/src-tauri/Cargo.toml` and lock, `src-tauri/src/lib.rs`, `web/scripts/lib/apkManifest.ts`, `core/platform/types.ts`): 4b first, then 5. 6 comes after 2 and 4a because it places their entries on the page. M last.

Changed against the brief's proposal, with reason: package 4 is split into 4a and 4b so that everything with a new right sits in one small PR the maintainer merges himself, and the matching (which 5 and 6 need) is not held up by it.

## Common to every package {#common}

- Read `handoff/00-common.md` and your package's hand-off in full; they are the specification. Take every word from COPY.md literally, German and English; do not redesign. Build against the mockups (`PR=1 node docs/design/finance-saving/mockups/render.mjs`) and put your screenshots beside them in the PR text (1920 and 412, light and dark, invented data).
- One formula: nothing but `modules/finance/free.ts` computes free money. Modules never import each other; use the contributions, events and links named in CONCEPT §9.
- Money in integer cents; writes only through `createRepo`; fields optional with `manifest.version` and a migration; no Dexie index change unless your hand-off says so.
- `privacy.test.ts` and `exclusion.test.ts` stay green and unchanged unless your hand-off extends them. No new network destination. No credential. Only invented amounts, firms and accounts in code, tests and pictures.
- No red but overdue; no counter that grows; every action undoable; every aid has its switch (CONCEPT §8); FOCUS checklist answered in the PR text.
- Move `IST` in `web/e2e/usecases/geld-im-blick.spec.ts` to what you measure and say so in the PR ("Numbers").
- Add your paragraph to "As built" below; read the earlier ones first.

## Prompts

Every prompt starts with these two lines (not repeated below):

```
Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Routing: Claude Code · Finanzen und Sparen, Paket <n>: <Titel> · Opus
```

and ends with: `Gemeinsame Regeln: docs/design/finance-saving/PACKAGES.md#common; lies zuerst „As built“ der Vorgänger und trage deinen Absatz nach. Skills: design:accessibility-review, design:design-critique gegen die Mockups, <council | review loop>, file-pr, babysit-pr, leaving-pr-comments. Full stop.`

### Paket 1 – Die Zahl, die Karte, Erfassen (council)

```
# Finanzen und Sparen, Paket 1: eine ehrliche Zahl „Noch frei“ (heute · Woche · bis zum nächsten Gehalt) als Karte „Geld“ in der Übersicht, mit Ausgabe erfassen in einem Griff. Dazu alle Verträge, die die Folgepakete brauchen. Unbeaufsichtigt.

Branch `feat/finance-free` von frischem `develop`. Braucht kein anderes Paket. Konzept: docs/design/finance-saving/CONCEPT.md §1–§3, §8, §9 (ganz lesen). Übergabe: handoff/00-common.md, handoff/01-free-card.md. Wörter: COPY.md §1–§3 – wörtlich übernehmen, nicht neu gestalten. A11Y.md §1–§3.

## Pflicht
1. `modules/finance/free.ts`: eine reine Funktion nach CONCEPT §1.1/§1.2 mit allen Zuständen aus §1.3; Tabellen-Test mit jeder Zeile aus §1.4 und den drei Rechenbeispielen aus PROPOSAL §1, auf den Cent.
2. Eine Formel an einer Stelle: `forecast.ts`-Zahl „Frei bis Monatsende“ und `logic.ts` „Verfügbar“ entfallen bzw. rufen `free.ts`; die Einstellungen `includeOpenInvoices`/`includeSubscriptions` werden nicht mehr gelesen. `aiComputed` nimmt dasselbe Ergebnis, ohne neuen Namen.
3. Nur das Hauptgehalt bucht sich nicht mehr von selbst; Zustand „wartet“ mit „Ist da“ · „Kommt noch“ (CONCEPT §1.3); die nächste Fälligkeit folgt dem Fälligkeitsdatum in der Id; beim Verbuchen berechnet und speichert `free.ts` den Periodenrest (`periodRest`, gerätelokal). Andere wiederkehrende Einnahmen und alle Ausgaben unverändert.
4. `account.counts?` mit Schalter „Zählt zum Ausgeben“ (Konten-Editor) und `transaction.bankRef?` (intern, für 4a) – eine Version, eine leere Migration; alle Finanzen-Einstellungsschlüssel der Folgepakete.
5. Widget `finance:free` (Karte „Geld“, Richtung A) in s/m/l mit allen Zuständen der Mockups `p2-card`, `p3-card-states`; `finance:month` wird darauf umgezogen; „Kontostand“ zweite Stelle, kleinere Zahl, ohne „Ausgabe +“ und ohne „davon … verfügbar“; „Ausgabe +“ der Budgets-Karte und „Noch je Tag“ im Kopf der Budgets-Seite entfallen.
6. Erfassen in der Karte nach CONCEPT §3 (Parser der Schnellerfassung, Kategorie-Reihenfolge des Imports, Bestätigungszeile mit Chips, Entwurf gerätelokal).
7. Blatt „So entsteht die Zahl“ (Mockup `p2-formula`).
8. Verträge für alle, genau wie in handoff/00-common.md: `finance/public.ts` `freeToSpend()`, `listAccounts()`, `lastArrivedIncome()`, `periodRest()`; Ereignisse `invoice.settleRequested` (mit `undo`) + `invoice.paid.bookedBy`, `transfer.requested` mit `undo`, `bookmark.requested` mit optionalem Link, Preis, Datum; Beiträge `reserves` und `moneyRows` (mit `notices`) in `core/modules/types.ts` samt `useMoneyRows()` in `core/modules/contributions.ts` (Hotspot: erste Zeile des Draft-PR), Budgets liefert beide (reserviert vorerst 0); `WidgetDef.headAction`; Quick-Add-Link „Geht das?“ hinter dem Schalter von Paket 2.
9. „Werte ausblenden“ nach CONCEPT §8 (auch Balken und Toasts).
10. Helfer `{income}` nach dem COPY-Kopf (Kategoriename des Hauptgehalts, Standard „Gehalt“; nur artikelfreie Texte), Test mit „Rente“.

## Nicht in diesem Paket
„Geht das?“ (Knopf erscheint erst mit Paket 2) · Bedenkzeit · Sparziel-Konto, Vorschlag, Rest (3) · Import (4a/4b) · Benachrichtigungen (5) · Umbau der Finanzen-Seite über Kopfzahl und Konten-Schalter hinaus (6).

## Abnahme
Formel als Tabelle grün · Cent-Rechnung ohne Gleitkomma · `privacy.test.ts`, `exclusion.test.ts` unverändert grün · e2e: Betrag tippen + Enter bucht, Zahl sinkt, „Rückgängig“ stellt her; „Ist da“ bucht einmal (idempotent über zwei Geräte-Ids), „Rückgängig“ nimmt es samt Periodenrest zurück · Mess-Skript: Pfad A `IST` 2, Pfad B `IST` 0 (aus „Ausführlich“), `FREE_INCLUDES` neu · `check:stimulus` im Rahmen oder Treffer im PR benannt · Bilder aller Zustände neben den Mockups.
```

### Paket 2 – „Geht das?“ und Bedenkzeit (review loop)

```
# Finanzen und Sparen, Paket 2: vor dem Kauf fragen „Geht das?“ – ein Blatt zeigt, was danach frei bleibt – und Wünsche mit Bedenkzeit in der Merkliste. Hilfe zum Nachdenken, nie eine Sperre. Unbeaufsichtigt.

Branch `feat/finance-check-wait` von frischem `develop`, nach Paket 1. Konzept: CONCEPT.md §4, §5, §8. Übergabe: handoff/00-common.md, handoff/02-check-wait.md. Wörter: COPY.md §4, §5, §10 – wörtlich. A11Y.md §4, §5.

## Pflicht
1. Blatt/Dialog „Geht das?“ nach CONCEPT §4, rechnet nur über `free.ts`; Einstiege: Karte „Geld“, Befehlspalette, Link `/finance?check=<cent>&title=<text>`.
2. Drei Antworten, Zeilen nie unter 0,00 €, Knöpfe immer in derselben Reihenfolge; „Ausgeben und buchen“ ist nur bei „geht heute“ der Hauptknopf, sonst gibt es keinen; Zustand „wartet“.
3. Merkliste: `priceCents?`, `thinkUntil?`, `letGoAt?` (Version + Migration), Gruppe „Bedenkzeit“, Zeile „Noch wichtig?“ mit drei Knöpfen, Zeile „Zuletzt nicht gekauft“; `bookmark.requested` ohne Link speichern (Titel + Art „Kaufen“).
4. Knöpfe, deren Zielmodul aus ist, erscheinen nicht. Schalter nach CONCEPT §8: die Gruppe „Hilfen vor dem Ausgeben“ in Einstellungen → Finanzen und die Verweiszeile in „Fokus & Aufmerksamkeit“ baut dieses Paket (handoff/02); Erinnerung „Bedenkzeit vorbei“ einmal je Eintrag als weiche Benachrichtigung über `collectDue` (Ruhezeiten, Stundenlimit, Sammelmeldung), Standard aus.

## Nicht in diesem Paket
Sparziel anlegen aus dem Blatt über den Link hinaus (3) · die Finanzen-Seite (6) · jede Formeländerung.

## Abnahme
Tabellen-Test der drei Antworten samt Grenzwerten (genau Tagesrate, genau Horizont) · kein Zähler, keine Summe in „Zuletzt nicht gekauft“ (Test) · Modulgrenzen (`check:modules`) · Mess-Skript: Pfad C `IST` 2, kein Seitenwechsel · Bilder neben `p2-check`, `p2-wait`, `p3-check-states`.
```

### Paket 3 – Sparen (review loop)

```
# Finanzen und Sparen, Paket 3: Sparziele wissen, wo ihr Geld liegt; ein Vorschlag, wenn das Gehalt da ist; ruhiger Fortschritt. Unbeaufsichtigt.

Branch `feat/budgets-saving` von frischem `develop`, nach Paket 1. Konzept: CONCEPT.md §6, §8. Übergabe: handoff/00-common.md, handoff/03-saving.md. Wörter: COPY.md §6, §10 – wörtlich. A11Y.md §6.

## Pflicht
1. `goal.accountId?` (Version + Migration), „Liegt auf: …“ im Ziel-Editor und auf der Karte; einmalige Frage „Wo liegt das Geld?“ bei alten Zielen; `reserves` liefert jetzt den Betrag der Ziele auf zählenden Konten.
2. „Etwas dazulegen“ mit „Auch als Umbuchung buchen“ über `transfer.requested` (Finanzen bucht idempotent).
3. Vorschlag einmal je angekommenem Hauptgehalt und höchstens einmal je Kalendermonat (CONCEPT §6), als Zeile der Karte „Geld“ (über `notices`) und als schlichter Eintrag ohne Betrag in „Jetzt wichtig“; „Diesen Monat nicht“ fragt nie wieder für dieses Gehalt.
4. „Der Rest“ (Standard aus; aus `periodRest()`, also auf dem Gerät, das das Gehalt verbucht hat), die zwei Schalter als Zeilen in der Gruppe von Paket 2, Fortschrittszeile mit Monat des Erreichens, „Aus dem Topf genommen“, „Geschafft.“ einmal.

## Nicht in diesem Paket
Neue Diagramme · Budgets-Logik · die Formel selbst.

## Abnahme
Tabellen-Test: Ziel auf zählendem Konto senkt „Noch frei“, auf Sparkonto nicht, ohne Konto nicht · Vorschlag erscheint genau einmal (Test über zwei Starts) und höchstens einmal im Kalendermonat (wöchentliches Hauptgehalt) · kein Schuld-Wording (COPY-Abgleich) · Bilder neben `p2-save`, `p3-save-states`.
```

### Paket 4a – Datei-Import: die Zeile, der Abgleich, PayPal (council)

```
# Finanzen und Sparen, Paket 4a: eine Bank-Datei ablegen genügt – Nemo erkennt die Bank, kennt schon Gebuchtes, führt mit eigenen Einträgen zusammen und zeigt eine Zeile zum Übernehmen. Dazu der PayPal-Export. Unbeaufsichtigt.

Branch `feat/finance-import-line` von frischem `develop`, nach Paket 1. Konzept: CONCEPT-INTAKE.md §1–§3, §5. Übergabe: handoff/00-common.md, handoff/04a-import.md. Wörter: COPY.md §7 – wörtlich. A11Y.md §7.

## Pflicht
1. Der eine Weg aus CONCEPT-INTAKE §1 für „Datei einlesen“ und Ablegen auf der Finanzen-Seite (nur HTML5-Ablegen, keine neue fs-Berechtigung; geht es am PC nicht ohne, wandert das Ablegen am PC nach 4b); nichts wird vor „Übernehmen“ geschrieben; „Rückgängig“ nimmt den ganzen Import zurück: neue Buchungen, Zusammenführungen, als bezahlt markierte Rechnungen, verbuchtes Gehalt, den Inhalts-Hash.
2. Abgleich nach §2, Fälle 1–8, in dieser Reihenfolge; `bankRef` an jeder importierten oder zusammengeführten Buchung (Referenz der Bank, sonst `'key:'` + Hash des heutigen Schlüssels; Feld kommt aus Paket 1); gewöhnliche Zufalls-Ids; Fall 2 für jede Zeile; Fälle 4 und 5 nur mit Kandidaten ohne `bankRef` (Ausnahme `key:`); gelöschte Buchungen nach §2 (Grabsteine aus dem letzten Rückgängig werden wiederhergestellt).
3. Konto je Bank-Layout merken (gerätelokal), beim ersten Mal fragen.
4. PayPal-CSV-Vorlage (Kopfzeile aus Svens Beispiel mit erfundenen Werten; ohne Beispiel: Paket ohne PayPal abschließen und im PR nennen).
5. Prüfungen vor dem Lesen (Endung, ≤ 5 MB, ≤ 2 000 Zeilen – sonst abgelehnt mit eigenem Satz, nie gekürzt), XML ohne externe Entitäten; Sicherheits-Durchsicht der Bank-Importer (Abschnitt in docs/security/).
6. Neuer Bullet in docs/decisions/modules-money.md (löst „dedupe key unchanged“ vom 31.10. ab).

## Nicht in diesem Paket
Teilen am Handy, Share-Target, beobachteter Ordner (4b) · Benachrichtigungen (5) · neue Banken über PayPal hinaus.

## Abnahme
Tabellen-Test je Abgleich-Fall, dazu: zwei gleiche Kaffees in einer Woche werden nicht fälschlich zusammengeführt; Gehalt mit abweichendem Betrag wird erkannt; dieselbe Datei zweimal bucht nichts doppelt, auch nach einer Zusammenführung; Rückgängig und erneut einlesen; gelöscht und erneut einlesen; Grabstein von einem anderen Gerät; Rückgängig öffnet bezahlte Rechnungen wieder · Cent-Rechnung · `privacy.test.ts` unverändert · Mess-Skript: Pfad D `IST` am PC 2 (Ablegen + „Übernehmen“), am Handy 3 („Datei einlesen“, die Datei, „Übernehmen“; gemerktes Konto im Seed), Dubletten 2 von 2 · Bilder neben `p2-intake`, `p3-import-states`.
```

### Paket 4b – Wege hinein: Teilen, Share-Target, beobachteter Ordner (council · mergt Sven selbst)

```
# Finanzen und Sparen, Paket 4b: eine Bank-Datei vom Handy teilen oder am PC in einen Ordner legen – beides führt zur selben Zeile wie in Paket 4a. Neue Rechte: ein Datei-Einstieg auf Android, eine Ordner-Beobachtung am PC. Unbeaufsichtigt bis zum fertigen PR; **mergt Sven selbst**.

Branch `feat/finance-import-ways` von frischem `develop`, nach Paket 4a. Konzept: CONCEPT-INTAKE.md §1, §3, §5. Übergabe: handoff/00-common.md, handoff/04b-ways-in.md. Wörter: COPY.md §7 – wörtlich. Regeln: docs/RULES.md (Plattform, Tauri-Capabilities), docs/rules/core-privacy.md.

## Pflicht
1. Android: Intent-Filter für Dateien im bestehenden Share-Plugin (Typen laut §3), Kopie in den privaten App-Ordner nach Größenprüfung, Übergabe als Pfad, Löschen nach Antwort; nur `content://`-URIs fremder Authority; zusammengeführtes Manifest geprüft (`web/scripts/lib/apkManifest.ts`).
2. Installierte PWA: `share_target` mit Dateien über den Service Worker, gleiche Grenzen; die Seite holt die Datei mit einem einmaligen GET, den der Service Worker bedient; ein POST mit `Sec-Fetch-Site: cross-site` wird abgelehnt; geteilte Zeilen tragen „geteilt“.
3. PC: ein beobachteter Ordner, aus (Standard); Ordnerwahl per Systemdialog; Pfad vor der Prüfung aufgelöst (Symlinks, Junctions); abgelehnte Ordner laut §3, dazu Laufwerkswurzeln und die eigenen Datenordner der App; gesehene Dateien nach Name + Größe + Änderungszeit; Scope nur dieser Ordner, nur lesen; nichts wird verschoben oder gelöscht; Plattform-Naht `getPlatform()` (Hotspot: erste Zeile des Draft-PR).
4. DATA-FLOWS-Zeilen („nur lokal“) samt In-App-Text; Bedrohungsmodell-Abschnitt; Handtests in MANUAL-TESTS (echtes Handy, echter PC).

## Nicht in diesem Paket
Jede Änderung am Abgleich · Benachrichtigungen (5) · weitere Ordner, Unterordner, Verschieben nach dem Einlesen.

## Abnahme
Eine geteilte Datei schreibt nichts ohne „Übernehmen“ (e2e) · `file://` und eigene Authority abgelehnt (Kotlin-Test) · Teilen per Handy = 2 Griffe (Handtest) · zu große oder fremde Datei: nur der Satz, kein Lesen · Ordnerwahl lehnt Home, Downloads, Desktop, Dokumente ab (Rust-Test) · Capability-Diff im PR-Text ausgeschrieben · erste Zeile des PR: „Neue Rechte – mergt Sven selbst“.
```

### Paket 5 – Zahlungs-Benachrichtigungen (council · mergt Sven selbst)

```
# Finanzen und Sparen, Paket 5: Zahlungen vom Handy als Vorschlag – aus den Benachrichtigungen von Wallet und PayPal wird „Bäckerei Beispiel · 12,90 € · heute“ mit „Buchen“ und „Verwerfen“. Nichts wird von selbst gebucht. Neues Android-Recht. Unbeaufsichtigt bis zum fertigen PR; **mergt Sven selbst**.

Branch `feat/finance-payment-notes` von frischem `develop`, nach Paket 4b. Konzept: CONCEPT-INTAKE.md §4 (ganz – §4.3 sind harte Regeln), §5. Übergabe: handoff/00-common.md, handoff/05-payment-notes.md. Wörter: COPY.md §8 – wörtlich. Vorab nötig: je App drei Benachrichtigungs-Texte von Sven mit erfundenen Werten und dem Namen des Pakets, das sie postet (§4.5); ohne sie kommt die App nicht auf die Liste; ein geteiltes System-Paket (z. B. Google Play-Dienste) kommt nie auf die Erlaubnisliste.

## Pflicht
1. Tauri-Plugin `payment-notes` (Kotlin) nach §4.4: Listener, Erlaubnisliste zuerst, Parser je App, private Warteschlange, `takePending()`; Plattform-Naht `getPlatform().paymentNotes` (Hotspot).
2. Regeln §4.3 Nr. 1–8 wörtlich umsetzen; die Regeldatei docs/rules/payment-notifications.md gehört in den Paket-PR; die eine Zeile in docs/RULES.md und im Root-`CLAUDE.md` (Hotspot) kommt als eigener kleiner PR desselben Chats, den Sven mergt.
3. Vorschläge gerätelokal (`_meta`), höchstens 50, 14 Tage; UI nach Mockup `p2-intake`, `p3-notes-states`; Zeile auf der Karte „Geld“; „Buchen“ bucht wie das Erfassen der Karte.
4. Einschalten nach §4.2 mit dem erklärenden Blatt und den Schritten für „Eingeschränkte Einstellungen“; nur im Android-APK sichtbar.
5. DATA-FLOWS-Zeile, Bedrohungsmodell-Abschnitt, Nutzer-Doku (de/en), Handtests.

## Nicht in diesem Paket
Bank-Apps ohne Beispieltexte · SMS · automatisches Buchen · iOS, Desktop, PWA.

## Abnahme
Kotlin-Tests für Regel 1–3 mit erfundenen Texten (fremdes Paket → nichts, auch `getActiveNotifications`/`getSnoozedNotifications`/`onNotificationRemoved`/`onListenerConnected`; unpassender Text → nichts; Bidi-Zeichen entfernt; nie `cancel`/`snooze`/Aktion), ein Web-Test für Regel 4 · „nicht synchronisiert“ und „keine Local API“ brauchen keinen Test (`_meta` wird nie synchronisiert noch ausgeliefert) – im PR so begründen · zusammengeführtes Manifest (`web/scripts/lib/apkManifest.ts`) zeigt Dienst, `BIND_NOTIFICATION_LISTENER_SERVICE` und die `<queries>`-Pakete, sonst nichts Neues · neuer `modules/finance/__tests__/paymentNotes.exclusion.test.ts`, `privacy.test.ts` um den Vorschlags-Speicher erweitert, das `exclusion.test.ts` des Tresors unverändert · Vorschlag verschwindet, wenn Import oder eigener Eintrag ihn deckt (Test) · kein Log enthält Text, Händler oder Betrag (Test) · erste Zeile des PR: „Neues Android-Recht – mergt Sven selbst“.
```

### Paket 6 – Finanzen-Seite neu geordnet (review loop)

```
# Finanzen und Sparen, Paket 6: die Finanzen-Seite beginnt mit „Noch frei“, zeigt „Was noch kommt“ und führt zu Budgets und Sparziel – die Rückschau steht darunter. Unbeaufsichtigt.

Branch `feat/finance-page-order` von frischem `develop`, nach den Paketen 2 und 4a. Konzept: CONCEPT.md §7, §8. Übergabe: handoff/00-common.md, handoff/06-finance-page.md. Wörter: COPY.md §9 – wörtlich. A11Y.md §9.

## Pflicht
1. Kopfzahl „Noch frei“ mit demselben Schalter wie die Karte; Block „Noch frei“ oben im Tab „Monat“ samt Erfassen und „Geht das?“; „So entsteht die Zahl“ als eingeklappter Block.
2. „Was noch kommt“ aus denselben Posten wie „Geht sicher ab“ (kein zweites Rechnen), jede Zeile mit Link; der Satz-Block „Ausblick“ entfällt.
3. Budget-Zeilen und Ziel über `moneyRows`; Tab „Buchungen“: Vorschläge und Import-Zeile oben, „Datei einlesen“ neben der Suche; Tab „Konten“: Marke „zählt nicht mit“.
4. Breite Ansicht: Buchungsliste nicht mehr unten abgeschnitten (ANALYSIS §3).

## Nicht in diesem Paket
Neue Diagramme · Änderungen an Formel, Abgleich, Benachrichtigungen.

## Abnahme
Seite zeigt dieselbe Zahl wie die Karte (ein Test, eine Quelle) · Klick bis Inhalt im Rahmen von docs/perf/FINANCE-MAIL-2026-11.md · `check:stimulus` im Rahmen oder Treffer benannt · Bilder neben `p3-finance-page` (1920 und 412, hell und dunkel; leer, wenig, viel, über Budget).
```

### Paket M – Nachmessen und Abschluss

```
# Finanzen und Sparen, Paket M: nachmessen und die Runde schließen. Unbeaufsichtigt.

Branch `docs/finance-saving-close` von frischem `develop`, wenn alle gewählten Pakete gemergt sind. Lies PACKAGES.md „As built“.

## Pflicht
1. `geld-im-blick.spec.ts` gegen `develop`: jedes `IST` gleich seinem `TARGET` (Pfad D: PC 2, Handy 3) oder die Abweichung im PR begründet; `FREE_INCLUDES` stimmt mit CONCEPT §1.
2. README der Runde auf „built“, „As built“ zusammengefasst; Bullets in docs/decisions/modules-money.md geprüft (eine Formel, das Hauptgehalt bucht sich nicht selbst, Abgleich nach Werten ohne Schlüssel-Ids, Bedenkzeit, Benachrichtigungen).
3. `design:design-critique` der gebauten Karte und Seite gegen die Mockups (1920 und 412); Abweichungen als Liste, nichts stillschweigend.
4. CHATS-Zeile entfernen; STATUS-Zeile als eigener `docs(status)`-PR.

## Abnahme
Mess-Tabelle vorher/nachher im PR · `check:docs` · Label `no-changelog`.
```

## As built

_(each package adds one paragraph: what differs from the hand-off and why, what the next package must know)_

**Summary (package M, `docs/finance-saving-close`, 2026-11-29).** All seven packages are merged (#1146, #1151, #1150 with fix #1161, #1152, #1165, #1172, #1170). Measured on `develop` with `geld-im-blick.spec.ts`, every `IST` equals its `TARGET` on both projects: recording 2 grips (3 from "Ruhig"), today's free money 0 (1), "Geht das?" 2 (3) without a module switch, the bank file 2 on the PC and 3 on the phone with both stored bookings recognised and none doubled; `FREE_INCLUDES` matches CONCEPT §1. One formula holds (`oneFormula.test.ts`), the privacy and exclusion tests are green, the stimulus budget holds. Two pieces wait only for sample data from the maintainer: the PayPal preset (4a) and the first app on the payment-notification list (5); both are one small PR each, the recipe is in their paragraphs below. Deviations from the mockups found at the close are listed in the closing PR; none changes a word of COPY or a rule of CONCEPT.

**Package 1 (`feat/finance-free`).** As the hand-off, with these differences: `FreeResult` also carries `spendableMinor`, `goingMinor`, `reservedMinor`, `weekDays` and, on a passed invoice, `going[].due`; the inputs are gathered once in `finance/freeData.ts` (`loadFreeInput` / `loadFree`), which `useFree()`, `public.ts`, `aiComputed.ts` and the settle use – package 2 reuses `loadFree` for "Geht das?". `OpenInvoice.date` is the invoice's creation day (invoices have no date field of their own). "Kommt noch" folds for three days from the tap. The forecast card lost its end sentence (no second free figure) and its curve no longer adds incomes. `CHECK_READY` in `finance/flags.ts` gates the quick-add link and the setting `checkOnCard` (declared, default on); package 2 flips it and puts its button into `CaptureRow`'s `extra` slot. Budgets' `reserves` returns `[]`; `moneyRows` already returns real rows (`sortMoneyRows`). `bookmarks.addRequested` still ignores an item without a link. Open: the switch's third option has no long accessible name ("bis Montag, 30. November"), `Segmented` takes one label per option – for package 6, which shares the switch.

**Package 2 (`feat/finance-check-wait`).** As the hand-off, with these differences: `checkAfford(input, amount, { accountId?, budget? })` lives in `finance/check.ts` and is the third allowed caller of `computeFree` (`oneFormula.test.ts` lists it); "over" reports `missingMinor` as `−freeAfter`, the same figure as the horizon row. The card's booking moved into `finance/record.ts` (`recordExpense`, `cardAccountId`, the store `useCardConfirmation`); package 6 reuses both for the page's capture row – until then "Ausgeben und buchen" from `/finance?check=` confirms with a toast. The group "Hilfen vor dem Ausgeben" is finance's `display` block renamed through a new optional `ModuleSettings.blockTitles` (the five blocks stay); its link rows are the `extra` component `finance/components/SpendHelpLinks.tsx`, also for Budgets' two switches (package 3 merged first, so its rows came in with the merge of `develop`); a module page now waits for its `extra` code before its first render, so the rows do not shift the page. The "Oder als Sparziel anlegen" link is `/budgets?tab=goals&new=1&target=<cents>&name=<text>`; the line's link is `/budgets?tab=goals&deposit=1&amount=<cents>`; Budgets reads both: a `deposit` that names no goal offers the open goals in the deposit dialog, the one nearest to its target preselected (`openGoalsByNearest`, the card's order; fix after the merge). The Merkliste's add form has no inline row (the mockup's top form): price and Bedenkzeit sit in the editor's advanced fields and show only for the kind "Kaufen"; an item with a Bedenkzeit offers "bis ‹Tag›" as a fifth choice that keeps its day. The reminder fires at 09:00 the day after `thinkUntil` (`soft`); "Länger überlegen" starts a new Bedenkzeit, so its end reminds once more. The test fixtures of the formula table moved to `finance/__tests__/freeFixtures.ts`.

**Package 4a (`feat/finance-import-line`).** **Without PayPal:** no anonymised PayPal header row from the maintainer was in the repo or the notes repo, so the preset is not built (pick it up as a small follow-up once the row is there). Otherwise as the hand-off, with these differences: the pipeline lives in `finance/intake/` (`checkFile`, `bankRef`, `match` pure; `line.ts` the steps; `lineStore.ts` zustand; `effects.ts` settles, invoices, hashes and `finance.lastImportUndo`; `ImportLine.tsx` + `lineText.ts`); `importer.ts` `planBank()` turns a read file into rows for both the line and the old wizard. Core: candidates gained `preselected`, `restore`, `known`, `deferred` (the salary settle is written by `settleIncome` in the runtime's new `afterCommit`, the wizard calls it and `afterUndo` too), `ask` (the two-answer question, "Nein" swaps the row to a separate booking) and `tick` ("Als bezahlt markieren"); batches record `restores` and `written`. A question row (salary > 10 % off, an expense planned with another amount) starts unticked and is not counted in the line; the line counts what is ticked, so it follows "Ansehen". Case 3 needs the head's account and its payee word (a salary series without a payee is never settled by an import). Cases 4 and 5 stay on the file's account. The bank name in the title drops the layout variant ("Sparkasse", not "Sparkasse (CSV-CAMT)"). "Nicht übernehmen" sits in the footer of "Ansehen", not in the line (one primary and one ghost there, as the mockup). A refused pick says why at the button; a refused drop is a line. The line is not a `ItemRow` but its look on `ListSurface` (title focus target, the account group). "Jetzt wichtig" reads the in-memory lines, so its item appears with the next change of the data, not at the drop itself. "Noch nicht übernommen." shows when the Buchungen tab is left and seen again; after an app restart nothing is held (and nothing says so: there is no stored trace by design). The desktop sets `dragDropEnabled: false` on the main window so HTML5 drops reach the page – the in-page drags of todos, planner and notes are HTML5 too and need exactly that on Windows; not tried on a Windows machine here (hand test for the maintainer). The security review fixed a quadratic regex in the comdirect split ([BANK-IMPORT-REVIEW-2026-11](../../security/BANK-IMPORT-REVIEW-2026-11.md)). For 4b: call `addBankFile(file)` (or a variant without `focus`, so a share stays quiet) – the line, matching and undo are shared.

**Package 3 (`feat/budgets-saving`).** As the hand-off, with these differences: the strings live under `t.budgets.saving.*` (`goal`, `deposit`, `propose`, `rest`, `settings`; `budgets.deposit` was already a string); the two switches ("Sparvorschlag …", "Rest …") are fields of Budgets' own settings page – package 2's group "Hilfen vor dem Ausgeben" did not exist yet, so its link rows should point there – and their labels use the default „Gehalt“ (a settings label is read without finance data). `MoneyNotice` gained optional `amounts` (slots as in `finance/components/Amounts.tsx`), `hiddenText`, `done` and an action's `to`; the card draws notices with `NoticeLine` (group named by the sentence, a `done` line spoken once with the focus on its first button). New in `finance/public.ts`: `mainIncomeName()`; `listAccounts()` also returns `currency`; `periodRest()` reads 0 unless the stored rest belongs to the last arrived income. Finance books `transfer.requested` in `services.ts` (`bookRequestedTransfer`, ids `trf-<id>-out|in`, two accounts of one currency). The proposal waits for an income booked within 14 days (an older one is history) and "Diesen Monat nicht" closes the income for every goal; "Anderer Betrag" counts as an answer and opens `/budgets?tab=goals&deposit=<id>&amount=<cents>`. The line after "Zurücklegen" lives in memory until the next start (no timer). The "Jetzt wichtig" item is not due today, so it folds under "Kann warten". Goal cards show amounts with `formatMoney` ("790,00 € von 1.200,00 €", COPY's placeholder rule) where the mockup draws whole euros. Seed unchanged: the seeded goals ask "Wo liegt das Geld?". For 6: the goal rows of `moneyRows` are unchanged; read `goal.accountId` through `reserves` only.

**Package 4b (`feat/finance-import-ways`).** As the hand-off, with these differences: the seam is `ShareService.takePendingFile/readFile/releaseFile` (the bytes come through the plugin's `readFile`, base64, so no fs scope widens) and `PlatformApi.bankFolder` with `choose/forget/list/read` (`list` returns every file, finance keeps "seen" in `_meta`, so Rust stays stateless apart from the folder). Android hands a shared file through `core/handoff/bankFile.ts` (the shell may not import finance); finance's `start()` drains it and starts the folder watch. A refused file (extension, size) reaches the line without a path: only the sentence. `addBankFile` takes `{ name, size, arrayBuffer }` plus `source` and `release`; share/PWA/folder lines are quiet (no focus or announcement until the user answers "Auf welches Konto?"). The Kotlin checks live in the Android-free `IntakeRules.kt`; CI runs their JUnit test on the JVM (`rules-test/`, job "Native shell"). The PWA refuses `same-site` as well as `cross-site`. `ModuleSettings.extra` may now be a list: the folder row stands under "Allgemein" after "Ausblick: Zeitraum"; "Ordner nicht mehr beobachten" has no undo and no toast; one new sentence `finance.import.folderGone` (COPY §7, 4b build). "Seen" is recorded when a folder line is answered. A share whose copy failed says `finance.import.failed`; a line that came by itself never closes the user's finished line. The folder config lives in the app data folder (portable `data/`) and is a step of the device wipe (`bank-folder`). Android shares are taken only while finance is on. Not tried on a real phone or Windows PC here (MANUAL-TESTS FW-*). For 5: `share-intent`'s manifest and `apkManifest.ts` now list typed filters; add the listener's entries to the same allow-list.

**Package 6 (`feat/finance-page-order`).** As the hand-off, with these differences: the view lives in `finance/freeView.ts` (`useFreeView`, `setFreeView`, `freeFigure`) and the figure, line and budget rows in `components/FreeParts.tsx`, used by the card and the page alike (`sameNumber.test.tsx` renders both from one `useFree()` result). The page's one switch sits beside the head figure on the desktop and in the block "Noch frei" on the phone, where the page must start by y 220 (`money-area.seed.spec.ts`; A11Y §9: one `Segmented`); on the desktop the block names the chosen view in a quiet label. On the page the budget rows have no bars (`MoneyRowItem bar={false}`): with them the desktop counted 13 coloured things above the fold, the money area allows 10; the rows' words say what the bars said. The tab "Monat" and the year view paint once the free figure and Budgets' rows are read (`finance-cls.seed.spec.ts`: no layout shift from blocks arriving on top). `e2e/stimulus-budget.json` takes CI's values for `d1920--finance` and `p412--finance` (a ratchet hit for the maintainer). The block's capture row and "Geht das?" share the card's draft and confirmation (`record.ts`); `/finance?check=` still confirms with a toast. "Ausblick" is a `FoldCard` for everyone (it was an Erweitert detail): folded, it reads nothing; open, the horizon switch, the curve and the list, with amounts masked while values are hidden. The budget block's title is Budgets' own name (`t.budgets.title`, „Budgets & Sparziele“; COPY §9 names none). The cut list: `SplitView` got an opt-in `flow` (the panel takes its own height and scrolls with the page), set on "Monat" only; the master–detail panel of "Buchungen" is unchanged. With the default Girokonto and no booking the page keeps its first-use empty state (B6); the block's "Konto anlegen" shows only after every account is gone. 5's "Vorschläge" are not built yet: "Buchungen" has 4a's lines and "Datei einlesen" beside the search, unchanged. EN `finance.ext.month.open` now reads COPY's "Still to come". On the page "Erfassen" is secondary (`CaptureRow submitVariant`): the head's "Buchung eintragen" is the one filled action. Click to content: the new cost is Budgets' `moneyRows` query (a build without it measured back in `develop`'s range); the page reads it on its first render so it can take over the overview card's running query, and the block mounts its dialogs only while open. Cheaper `moneyRows` or keeping shared queries (`fix/perf-keep-shared-queries`) is the lever, not part of this package.

**Package 5 (`feat/finance-payment-notes`).** **Without an app on the list:** no sample texts with posting package names from the maintainer were in the repo or the notes repo (§4.5), so `Parsers.ALL` is empty, the plugin has no `<queries>` and the settings row does not show (it needs an app of the list; the APK has the listener, which returns for every notification). Adding an app = one `PatternParser` entry in `parsers/Parsers.kt` + its invented fixtures in a Kotlin test, its package in the plugin manifest's `<queries>` and in `PAYMENT_NOTE_PACKAGES` (`apkManifest.ts`, a test pins all three equal), its product name in `notes/appNames.ts`. Otherwise as the hand-off, with these differences: the pure Kotlin (`NoteRules`, `NoteQueue`, `NoteIntake`, `parsers/`) runs on a plain JVM in `android/rules-test` (CI job "Native shell"), the listener and `PaymentNotesPlugin` only glue Android to it; the note carries its `currency` (a parser names one; another than the main currency is no suggestion); the listener unbinds itself when it finds the list empty (no `onListenerConnected`). The ticked apps reach the plugin only once Android reports the access (back from the system page without it, nothing is stored). Rule 8's "covered" uses 4a's case-5 predicate, now exported as `ownFits` from `intake/match.ts`; a booking also covers a "vielleicht dieselbe Zahlung" twin. App names are product names in code, not catalog texts (`check:i18n` calls an identical sentence untranslated). The one line for `docs/RULES.md` and root `CLAUDE.md` is its own small PR.
