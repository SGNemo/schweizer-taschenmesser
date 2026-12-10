# QA 8 · D4 – one word, one thing

Design round D4 of [QA round 8](../../qa/round-8/PLAN.md) (round-plan row W1; reports T5 F7–F10, F16, §5, T1 F15, T6 §2 in the notes repo, `qa-round-8/`): several words name more than one thing, and some things have more than one name. This is the dictionary: per word what it names today, the one name in German and English, which user docs it hits, and which fix package renames it. The short form lives in [GLOSSARY.md](../../i18n/GLOSSARY.md); the packages are in [PLAN.md](PLAN.md).

State: **decided 2026-12-10** (answers at the end). Next: package W1 in [PLAN.md](PLAN.md). The UI still shows the old names until the packages are merged.

Paths are below `web/src/`; `en/` is `web/src/i18n/locales/en/`. Line numbers: `develop` at be58f2b.

## The rule

- **One word names one thing, one thing has one name**, in German and English, in the UI and in the user docs. The GLOSSARY is the list; a new name gets its row in the PR that introduces it.
- A reserved word is reserved **as a name** (label, option, title, command). The plain adjective in a sentence stays free: "Ruhige Erinnerungen" and "Wie ruhig soll die App sein?" do not break "Ruhig = the profile".
- A renamed thing keeps its old name as a **search keyword** (settings search, Strg+K), never as a second label.
- Where two near-synonyms are both needed, the glossary says what separates them (Erinnerung / Benachrichtigung, Profil / Startpaket / Rolle / Voreinstellung).

## Dictionary

Pkg: the package in [PLAN.md](PLAN.md) that changes it; "–" = stays.

### Ruhig, Ruhe, Ruhezeit

"Ruhig" named six things, "Ruhe" a seventh, and the same pause was still "Stumm" in two places.

| Thing                                                                                                                                                                                              | Today                 | Name de                                                           | Name en                                        | User docs              | Pkg                                                                                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | ----------------------------------------------------------------- | ---------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Settings profile that switches the calm values on together (`strings.settings3.ts:40`; palette "Profil: Ruhig")                                                                                    | Ruhig                 | **Ruhig** (the only owner of the word)                            | Calm                                           | README:93              | –                                                                                                                  |
| View of the overview (`strings.ts:643`, quoted `:2463`)                                                                                                                                            | Ruhig / Ausführlich   | **Kurz** / Ausführlich                                            | Brief / Detailed                               | README:32              | W1                                                                                                                 |
| Colour mode (`strings.ts:605-607`; quoted in `strings.settings4.ts:68`, `strings.focus.ts:57`)                                                                                                     | Mit Bedeutung / Ruhig | Mit Bedeutung / **Wenig Farbe**                                   | With meaning / Less colour                     | –                      | W1; quotes W2                                                                                                      |
| Pause for reminders, one hour or until tomorrow (`strings.comfort.ts:17-23`, card head `strings.gamemode.ts:9`, palette "Ruhe: 1 Stunde"; "Stumm" in `strings.settings2.ts:47`, `strings.ts:4521`) | Ruhe, Stumm           | **Pause**; long "Erinnerungen pausieren"; state "Pause bis 08:00" | Pause; "Pause reminders"; "Paused until 08:00" | README:140             | W1 (comfort, gamemode, mail hint, palette commands); W2 (settings2, Android channel `strings.notifications.ts:18`) |
| Nightly window without automatic extras (`strings.focus.ts:94`)                                                                                                                                    | Ruhezeit              | Ruhezeit                                                          | Quiet hours                                    | README:92, exchange:39 | –                                                                                                                  |
| Repeat until answered (`strings.focus.ts:116`)                                                                                                                                                     | Ruhig wiederholen     | **Erneut erinnern**                                               | Remind again                                   | –                      | W2                                                                                                                 |
| Adjective in headings: "Ruhige Erinnerungen", "Ruhiges „Jetzt wichtig“", "Wie ruhig soll die App sein?"                                                                                            | –                     | stay (adjective, not a value)                                     | Calm …                                         | README:92, exchange:39 | –                                                                                                                  |

The Android channels follow the pause: "Pause (leise)" / "Pause (silent)" and "Pause (Sperrbildschirm verborgen)".

### Profil

| Thing                                                                                                                                      | Today                   | Name de                                                       | Name en     | User docs                              | Pkg |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- | ------------------------------------------------------------- | ----------- | -------------------------------------- | --- |
| Named set of look and reminder choices: Ruhig, Arbeit, Abends and own ones (`strings.settings3.ts:31-59`, `strings.automation.ts:142-146`) | Profil                  | **Profil** (the only owner)                                   | Profile     | README:93, :140                        | –   |
| Module choice in the setup: Alltag, Studium … (`strings.ts:712-714`, `:758-762`, `:1011-1036`)                                             | Profil                  | **Startpaket** ("Startpaket und Module", "Startpaket wählen") | Starter set | –                                      | W1  |
| Name, base model and instructions for the local model in the chat (`strings.ts:4147`, `strings.chat.ts:50-160`, about 30 texts)            | Profil                  | **Rolle** ("Rolle: Lektor")                                   | Role        | ai-assistant                           | W1  |
| Bundle of Windows tweaks in Dieser PC: Spielen, Akku (`strings.disk.ts:943-997`, history `:1077`)                                          | Profil                  | **Voreinstellung**                                            | Preset      | –                                      | W3  |
| Windows user folder (`strings.disk.ts:154`)                                                                                                | Benutzerordner (Profil) | Benutzerordner                                                | user folder | installation (stays "Windows profile") | W3  |

The command "Neu: Passt das?" (T1 F15) is a finance check, not a new entry: it leaves the "Neu: …" group and is named "Passt das?" alone (W1; the prefix is set in `layout/CommandPalette.tsx:304`).

### Mehr

| Thing                                                                                               | Today    | Name de                             | Name en      | Pkg |
| --------------------------------------------------------------------------------------------------- | -------- | ----------------------------------- | ------------ | --- |
| Entry of the phone's bottom bar and its sheet (`strings.ts:80`)                                     | Mehr     | **Mehr** (the only bare "Mehr")     | More         | –   |
| Overflow of a tab row on the phone (`ui/Tabs.tsx:182` reuses `nav.more`; sheet "Weitere Ansichten") | Mehr ▾   | **Weitere ▾** (own key)             | Other ▾      | W1  |
| Fold of the type chips in "Neu" (`strings.ts:1160`)                                                 | Mehr (n) | **Weitere (n)**                     | Other (n)    | W1  |
| Filter fold in Finanzen (`strings.ts:2769`)                                                         | Mehr     | **Mehr Filter**                     | More filters | W1  |
| Row menu in the planner and menu in the browser (`strings.ts:4867`, `strings.browser.ts:49`)        | Mehr     | **Weitere Aktionen**                | More actions | W1  |
| "Mehr Felder anzeigen", "Weitere Module", "Weitere Einstellungen"                                   | –        | stay ("Mehr/Weitere" plus the noun) | –            | –   |

That the bottom "Mehr" does not list the modules of an area that sits in the bar (T5 F7) is navigation, not wording: G5 in the round plan.

### lokal

"lokal" always means **on this device**, and it is part of exactly two names.

| Thing                                                                                                                                                    | Today                                        | Name de                                  | Name en                         | User docs               | Pkg                          |
| -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ---------------------------------------- | ------------------------------- | ----------------------- | ---------------------------- |
| AI model that runs inside Nemo (`strings.ai.ts:94`, `strings.ts:4149`)                                                                                   | Lokales Modell                               | **Lokales Modell**                       | Local model                     | ai-assistant, README:98 | –                            |
| Its badges (`strings.ai.ts:51`, `strings.chat.ts:23`)                                                                                                    | Lokal · 0 Token, Lokal · 0 €                 | **Lokales Modell · 0 Token** / **· 0 €** | Local model · 0 tokens / · free | –                       | W1                           |
| Loopback API for AI programs on the same computer (page title `strings.localApi.ts:9` "KI-Zugriff", switch `:14`, `strings.security.ts:60` "Lokale API") | KI-Zugriff, Lokale Schnittstelle, Lokale API | **Lokale Schnittstelle** everywhere      | Local interface                 | README:100, :175        | W1 (localApi); W2 (security) |
| Ollama as a provider (`core/ai/providers/presets.ts:47`, German only in code)                                                                            | Ollama (lokal)                               | **Ollama (auf diesem Rechner)**          | Ollama (on this computer)       | –                       | W1                           |
| Provider group in the AI settings (`strings.ts:3085`)                                                                                                    | Lokal                                        | **Auf diesem Rechner**                   | On this computer                | –                       | W1                           |
| Answers from rules, no model (`strings.ts:846`, `:3082`)                                                                                                 | Nur lokal, ohne KI; "nur lokal"              | **Ohne KI**                              | Without AI                      | –                       | W1                           |
| Feed category for local news (`strings.feeds.ts:99`)                                                                                                     | Lokal                                        | **Regional**                             | Regional                        | –                       | W1                           |
| "Lokale Speicherung", "lokale Alltags-App" (prose)                                                                                                       | –                                            | stay (adjective, same meaning)           | –                               | –                       | –                            |

Sync in the home network is "Heimnetz" everywhere and stays so.

### Erinnerung, Benachrichtigung

| Thing                                                                                                                                        | Today                                                                                                                                                                     | Name de                                             | Name en                     | User docs            | Pkg |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------- | -------------------- | --- |
| What Nemo tells you at a time: the entry of that kind and every item in the bell (`strings.ts:2295-2298`, `strings.calendar.ts:124`, `:189`) | Erinnerung                                                                                                                                                                | **Erinnerung**                                      | Reminder                    | modules, security    | –   |
| The bell in the top bar and its panel                                                                                                        | panel "Erinnerungen"; in hints "Benachrichtigungs-Zentrum" (`strings.focus.ts:89`), "-Zentrale" (`:122`, `strings.calendar.ts:118`), "Glocke" (`strings.settings4.ts:14`) | panel **Erinnerungen**; in sentences **die Glocke** | Reminders; "the bell"       | –                    | W2  |
| How the device shows it: system notification, push, permission; the settings page (`strings.ts:533`, `strings.notifications.ts:9`)           | Benachrichtigungen                                                                                                                                                        | **Benachrichtigungen**                              | Notifications               | exchange:37, sync:84 | –   |
| Table of what each module may send (`strings.settings4.ts:10`)                                                                               | Meldungen pro Modul                                                                                                                                                       | **Erinnerungen pro Modul**                          | Reminders per module        | –                    | W2  |
| Lead time of an event (`strings.calendar.ts:162-175`)                                                                                        | Benachrichtigen / Erinnern / Nicht benachrichtigen                                                                                                                        | **Erinnern** / **Nicht erinnern**                   | Remind me / Don't remind me | –                    | W2  |
| Extra reminders before an event (`strings.focus.ts:103`)                                                                                     | Gestaffelte Erinnerung                                                                                                                                                    | **Vorab erinnern**                                  | Remind ahead                | –                    | W2  |

The link from the bell to the settings page and the two unclear buttons ("Nächste Erinnerung zeigen", "Eine Erinnerung zeigen") are round-plan row W4 (package `fix/qa8-shell-small` there, not W4 of this round); its link is named "Benachrichtigungen einstellen".

### Budgets, Geld, Übersicht

| Thing                                                                                                                              | Today         | Name de                                                                                | Name en      | User docs                  | Pkg |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------- | ------------ | -------------------------- | --- |
| The module (sidebar "Budgets" `strings.ts:3457`; name, card, page "Budgets & Sparziele" `:3454`, `:3458`, `strings.budgets.ts:11`) | both          | **Budgets** everywhere                                                                 | Budgets      | README:56, modules:25, :60 | W1  |
| One monthly cap of a category (tab, plus)                                                                                          | Limit, Limits | Limit                                                                                  | Limit        | –                          | –   |
| A saving target (tab, quick add)                                                                                                   | Sparziel      | Sparziel (also a search keyword of Budgets)                                            | Savings goal | –                          | –   |
| Area in the navigation (`strings.ts:85`)                                                                                           | Geld          | **Geld** (the area only)                                                               | Money        | –                          | –   |
| Card of the finance module on the overview (`strings.ts:2890`)                                                                     | Geld          | **Finanzen**                                                                           | Finances     | –                          | W1  |
| The home page                                                                                                                      | Übersicht     | Übersicht                                                                              | Overview     | –                          | –   |
| Second view in Abos (`strings.ts:2619`)                                                                                            | Übersicht     | stays for now (decided in `decisions/modules-money.md`); rename when that view changes | Overview     | –                          | –   |

### Module names and their parts (T5 §5)

| Thing                                                                                                                                                  | Today                                                                   | Name de                                                                                                   | Name en                      | User docs                     | Pkg                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Conversations with an AI (`strings.ts:4141-4145`)                                                                                                      | Chat                                                                    | **KI-Chat**                                                                                               | AI chat                      | ai-assistant, modules, README | W1                                                                                                                                                                  |
| Pinned note in Notizen (UI "Schmierzettel" `strings.notes.ts:28`; hint "Notizzettel" `strings.ts:1570`; "Zettel" in `strings.ts:3224`, glossary, docs) | three names                                                             | **Schmierzettel**                                                                                         | Scratchpad (one word)        | modules.de:57, :71, README.de | W1 (hint, description, en "Scratch pad")                                                                                                                            |
| Merkliste, Merkzettel, Lesezeichen                                                                                                                     | decided (`decisions/modules-bookmarks.md`)                              | stay                                                                                                      | Saved, Saved item, Bookmarks | –                             | W1: English only – `en/ai.ts:6` "Bookmark", `en/planner.ts:154` "bookmark", `en/people.ts:54` "bookmarks", tab `en/bookmarks.ts:57` "Items" → Saved item(s) / Saved |
| Routinen, Gewohnheiten                                                                                                                                 | decided twice (`modules-ui-ideas.md`, `modules-household-knowledge.md`) | stay                                                                                                      | Routines, Habits             | –                             | W1: English description of Habits says "steps", Routinen says "routines" → one word                                                                                 |
| Area Tresor with Unterlagen and Passwörter                                                                                                             | decided (`ui-shell-areas-cockpit.md`)                                   | bare **Tresor** = the area; the password store is **Passwort-Tresor** on first mention outside its module | Vault; Password vault        | –                             | –                                                                                                                                                                   |
| "In Arbeit", the library switch, card texts                                                                                                            | decided (`ui-shell-settings-library.md`)                                | stay                                                                                                      | –                            | –                             | –                                                                                                                                                                   |
| Planner unit "Ding"                                                                                                                                    | decided (planner rounds); "Neu: Ding" is N4 of the round plan           | stays                                                                                                     | thing                        | –                             | –                                                                                                                                                                   |

### Secrets (T5 F16)

Three secrets, three words; this is already consistent and stays.

| Secret                    | Name de                       | Name en                    | Not                                                       |
| ------------------------- | ----------------------------- | -------------------------- | --------------------------------------------------------- |
| Opens the Passwort-Tresor | Master-Passwort               | Master password            | "Passwortsatz" in the dev demo (`strings.dev.ts:54`) → W2 |
| Encrypts sync end to end  | Passwortsatz (mehrere Wörter) | Passphrase (several words) | –                                                         |
| Protects a backup file    | Passwort für das Backup       | Backup password            | –                                                         |

### Settings jargon (T6 §2, T5 F16)

| Thing                                                                                                                           | Today                  | Name de                                                                                                               | Name en        | User docs  | Pkg             |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------- | ---------- | --------------- |
| Paddings: Normal / Kompakt (`strings.ts:644`; `strings.settings2.ts:15`, `strings.settings3.ts:104`, `strings.settings4.ts:69`) | Dichte                 | **Abstände**                                                                                                          | Spacing        | README:140 | W1; mentions W2 |
| Fold group that holds the light/dark setting (`strings.ts:476`)                                                                 | Thema                  | **Farbschema** (same word as its setting)                                                                             | Colour scheme  | –          | W1              |
| Supporter palettes (`strings.ts:4251`, `:4271`)                                                                                 | Farbthema, Themenfarbe | **Farbpalette**, "Logo in Palettenfarbe"                                                                              | Colour palette | –          | W1              |
| Reading aid                                                                                                                     | Lesehilfe              | stays; its history entry "Lesehilfe: Deckkraft" takes the label of the setting, "Umfang" (`strings.settings3.ts:112`) | Reading aid    | README     | W2              |
| Planner topic                                                                                                                   | Thema                  | stays (the only "Thema" left)                                                                                         | Topic          | –          | –               |

## Found on the way (not in the packages)

- `modules/finance/logic.ts:105` holds the chart rest "Weitere" as a German constant without English.
- `tools.library.enable`, `library.active` and `settings.maturity.show` have no English text in the catalog listing the inventory saw; `check:i18n` is green, so they may fall back by design – worth one look.
- The Abos view "Übersicht" shares its name with the home page (see above).

## Answers (2026-12-10)

1. **Ruhig** belongs to the profile; the overview is "Kurz / Ausführlich", the colour mode "Wenig Farbe".
2. **Glocke and settings:** two words, kept apart – "Erinnerung" is what Nemo says, "Benachrichtigung" is how the device shows it; "Zentrum", "Zentrale" and "Meldung" go.
3. **Profil** is the settings profile only; setup "Startpaket", chat "Rolle", Dieser PC "Voreinstellung".
4. Also renamed: "Budgets" everywhere, "Ruhe" → "Pause", "Chat" → "KI-Chat", "Dichte" → "Abstände".

Decided by this round without a question: "Mehr" (bottom bar only), "lokal" (two names), Schmierzettel, Farbschema/Farbpalette, the secrets, and that Routinen, Merkliste, Tresor, "In Arbeit" and "Ding" stay as decided before.
