# QA 8 · D4 – fix packages

Packages for the dictionary in [README.md](README.md) with the maintainer's answers of 2026-12-10. Each prompt block is pasted as it stands. One package = one branch = one pull request. The packages are cut by file: **no two packages touch the same file**, so W1–W3 can run at the same time; W4 (user docs) starts when W1–W3 are merged. Each package moves the decision bullets it overtakes (named in its prompt) and keeps the old name as a search keyword.

| #   | Branch                    | Content                                                                                                                                                                                                              | Files (only these)                                                                                                                                                                                                                                                                                                                                                                                                                            | Size | Model  |
| --- | ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------ |
| W1  | `fix/qa8-words-core`      | every row marked W1: Kurz, Wenig Farbe, Pause, Startpaket, Rolle, Weitere, lokal, Budgets, Finanzen-Karte, KI-Chat, Schmierzettel, Abstände, Farbschema/Farbpalette, English fixes                                   | `web/src/strings.ts`, `strings.ai.ts`, `strings.budgets.ts`, `strings.chat.ts`, `strings.localApi.ts`, `strings.feeds.ts`, `strings.comfort.ts`, `strings.gamemode.ts`, `strings.browser.ts`; all of `i18n/locales/en/` except `focus.ts`, `calendar.ts`, `disk.ts`, `notifications.ts`; `ui/Tabs.tsx`, `core/ai/providers/presets.ts`, `modules/finance/manifest.ts`; tests and e2e specs that assert these texts, except those of W2 and W3 | L    | Opus   |
| W2  | `fix/qa8-words-reminders` | every row marked W2: Glocke, Erinnerungen pro Modul, Erinnern, Vorab erinnern, Erneut erinnern, rest of Pause/Stumm, quotes of renamed settings, Lokale Schnittstelle in Sicherheit, Master-Passwort in the dev demo | `web/src/strings.focus.ts`, `strings.calendar.ts`, `strings.settings2.ts`, `strings.settings3.ts`, `strings.settings4.ts`, `strings.notifications.ts`, `strings.security.ts`, `strings.dev.ts`; `i18n/locales/en/focus.ts`, `calendar.ts`, `notifications.ts`; `e2e/reminders.spec.ts`, `e2e/time.spec.ts`, `e2e/settings-control.spec.ts`, `core/notifications/*.test.ts`                                                                    | M    | Sonnet |
| W3  | `fix/qa8-words-pc`        | Dieser PC: Voreinstellung, Benutzerordner                                                                                                                                                                            | `web/src/strings.disk.ts`, `i18n/locales/en/disk.ts`, `modules/disk/__tests__/**`, `e2e/disk-optimize.spec.ts`                                                                                                                                                                                                                                                                                                                                | S    | Sonnet |
| W4  | `docs/qa8-words-docs`     | user docs and README in both languages follow the new names                                                                                                                                                          | `README.md`, `README.de.md`, `docs/user/*.md`                                                                                                                                                                                                                                                                                                                                                                                                 | S    | Sonnet |

`e2e/comfort-settings.spec.ts` belongs to W1 (it asserts "Dichte" and "Ruhe"); `pages/settings/AiSection.test.tsx` belongs to W1. A package that finds one of its texts asserted in a file of another package leaves that file alone and names it in the PR text.

## Prompts

### W1 · `fix/qa8-words-core`

```
Routing: Claude Code · QA 8 Wörter W1: ein Wort, ein Ding im Kern · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-words-core von frischem develop. Unbeaufsichtigt. Lies docs/design/qa8-words/README.md (alle Zeilen mit Pkg W1) und PLAN.md (Dateiliste W1), docs/i18n/GLOSSARY.md, docs/howto/i18n.md. strings.ts nie ganz lesen: Grep, dann Read mit offset/limit. Vorher Board-Notiz im Notes-Repo (strings.ts, locales/en).
Pflicht: Nur Texte und ihre Schlüssel, kein Verhalten. Jede W1-Zeile des Wörterbuchs in de und en umsetzen: Übersicht „Kurz / Ausführlich“; Farben „Wenig Farbe“; „Ruhe“ → „Pause“ (comfort, gamemode, Befehle „Erinnerungen pausieren: 1 Stunde“, Mail-Hinweis ohne „Stumm“); Einrichtung „Startpaket“; Chat „Rolle“ und Modulname „KI-Chat“; Reiter-Überlauf „Weitere ▾“ mit eigenem Schlüssel statt nav.more (ui/Tabs.tsx), „Weitere (n)“, „Mehr Filter“, „Weitere Aktionen“; lokal: Abzeichen „Lokales Modell · …“, Seitentitel „Lokale Schnittstelle“ statt „KI-Zugriff“, „Ollama (auf diesem Rechner)“ über t.… statt festem Text (core/ai/providers/presets.ts, Getter), Gruppe „Auf diesem Rechner“, „Ohne KI“, Feeds „Regional“; Modul „Budgets“ überall; Übersichtskarte „Finanzen“; „Passt das?“ ohne „Neu:“ (modules/finance/manifest.ts); Schmierzettel-Hinweis und Notizen-Beschreibung; „Abstände“; Gruppe „Farbschema“, „Farbpalette“; die englischen Korrekturen (Saved, Scratchpad, Routines). Der alte Name wird Suchwort (keywords), nie zweites Etikett. Entscheidungs-Bullets anpassen: decisions/core-app.md (Ruhig/Ausführlich), focus-reminders.md („Stumm“/Ruhe), focus-principles.md (Gruppe „Thema“), local-model.md (Profile → Rollen), features-setup.md („Nur lokal, ohne KI“), modules-retired-notes.md (Zettel). Nur die Dateien aus PLAN.md W1; Texte in Dateien von W2/W3 bleiben und stehen im PR-Text. Nutzer-Doku macht W4.
Abnahme: check:i18n; Unit-Tests und die betroffenen e2e-Specs mit den neuen Namen (Liste per Grep nach den alten Texten, im PR-Text); kein alter Name mehr als Etikett in den W1-Dateien (Grep-Ergebnis im PR-Text); Seed-Bild Übersicht und Einstellungen → Darstellung bei 1440 und 412 im PR-Text; .changes-Notiz; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### W2 · `fix/qa8-words-reminders`

```
Routing: Claude Code · QA 8 Wörter W2: Glocke, Erinnern, Pause · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-words-reminders von frischem develop. Unbeaufsichtigt. Lies docs/design/qa8-words/README.md (alle Zeilen mit Pkg W2) und PLAN.md (Dateiliste W2), docs/i18n/GLOSSARY.md, docs/howto/i18n.md, docs/design/FOCUS-WORDING.md.
Pflicht: Nur Texte, kein Verhalten, de und en. In Sätzen heißt die Glocke „die Glocke“ („Benachrichtigungs-Zentrum“ und „-Zentrale“ entfallen: strings.focus.ts, strings.calendar.ts); „Meldungen pro Modul“ → „Erinnerungen pro Modul“; Terminformular „Erinnern“ / „Nicht erinnern“; „Gestaffelte Erinnerung“ → „Vorab erinnern“; „Ruhig wiederholen“ → „Erneut erinnern“; „Stumm bis“ → „Pause bis“ (strings.settings2.ts), Android-Kanal „Pause (Sperrbildschirm verborgen)“; Hinweise, die umbenannte Einstellungen zitieren, nennen die neuen Namen („Wenig Farbe“, „Abstände“, „Kurz“); Verlaufseintrag „Lesehilfe: Umfang“; Sicherheit „Lokale Schnittstelle“ statt „Lokale API“; Dev-Demo „Master-Passwort“ statt „Passwortsatz“. „Ruhige Erinnerungen“, „Ruhezeit“ und die Profilnamen bleiben. Alte Namen werden Suchwörter. Entscheidungs-Bullet in decisions/focus-reminders.md (Namen der Glocke) anpassen. Nur die Dateien aus PLAN.md W2.
Abnahme: check:i18n; e2e reminders, time, settings-control und die Tests in core/notifications mit den neuen Namen; kein alter Name mehr als Etikett in den W2-Dateien (Grep im PR-Text); Fokus-Checkliste (ruhige Wortwahl); .changes-Notiz; check, test, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### W3 · `fix/qa8-words-pc`

```
Routing: Claude Code · QA 8 Wörter W3: Dieser PC ohne „Profil“ · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch fix/qa8-words-pc von frischem develop. Unbeaufsichtigt. Lies docs/design/qa8-words/README.md (Abschnitt Profil) und PLAN.md (Dateiliste W3), docs/rules/disk-pc-care.md, docs/i18n/GLOSSARY.md.
Pflicht: Nur Texte, de und en. In „Dieser PC“ heißen die Bündel „Spielen“ und „Akku“ „Voreinstellung“ / „Preset“ (Kopfzeile, „Voreinstellung zurücknehmen“, „Voreinstellung „…“ – Vorschau“); der Scan-Hinweis sagt „Benutzerordner“ ohne „(Profil)“. Schlüssel dürfen bleiben. guard.rs, die pc-tune-Liste und die zweite Bestätigung bleiben unberührt. Nur die Dateien aus PLAN.md W3.
Abnahme: check:i18n; Tests in modules/disk und e2e/disk-optimize.spec.ts mit den neuen Namen; .changes-Notiz; check, test grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```

### W4 · `docs/qa8-words-docs` (wenn W1–W3 gemergt sind)

```
Routing: Claude Code · QA 8 Wörter W4: Nutzer-Doku mit den neuen Namen · Sonnet
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch docs/qa8-words-docs von frischem develop. Unbeaufsichtigt. Lies docs/design/qa8-words/README.md (Spalte „User docs“), docs/i18n/GLOSSARY.md. Erst prüfen, dass W1–W3 gemergt sind; sonst nur die Namen der gemergten Pakete umsetzen und den Rest im PR-Text nennen.
Pflicht: README.md und README.de.md sowie docs/user/*.md und *.de.md nennen jedes Ding mit dem Namen aus dem Wörterbuch, deutsch und englisch gleich: Kurz/Ausführlich, Wenig Farbe, Pause, Profil nur für Einstellungsprofile, Startpaket, Rolle, Budgets, KI-Chat, Schmierzettel, Abstände, Lokale Schnittstelle, Erinnerungen (Glocke) gegen Benachrichtigungen (Einstellung). Jeden Pfad „Einstellungen → …“ gegen die App prüfen. docs/design/qa8-words/README.md: State auf „built“ und die Zeile „The UI still shows …“ streichen; docs/design/README.md Zeile auf „finished, reference“. Kein Produktcode.
Abnahme: check:docs, check:readme; Grep nach den alten Namen in README* und docs/user im PR-Text (Treffer nur, wo etwas anderes gemeint ist); Label no-changelog.
Skills: review loop, file-pr. Full stop.
```
