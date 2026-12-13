# QA 8 · D5 – package for the thumb zone

Source: [README](README.md) (today's figures, directions, recommendation). The prompt builds direction **C**; it starts only after the maintainer's answers (README „Questions“) and hand test Q8-H27. If he picks A or B, this file gets the prompt for that direction instead.

| #   | Branch                | Findings   | Size | Starts when                                                                                                               |
| --- | --------------------- | ---------- | ---- | ------------------------------------------------------------------------------------------------------------------------- |
| DZ1 | `feat/qa8-thumb-zone` | T7-17 (M9) | S–M  | answers + Q8-H27; no other chat on `layout/MoreSheet.tsx`, `core/importer/StartDataMenu.tsx`, `modules/finance/routes/**` |

## DZ1 · ⋯ into „Mehr“, finance month swipes · `feat/qa8-thumb-zone`

```
Routing: Claude Code · QA 8 Daumenzone: Seitenmenü ins „Mehr“, Monat wischen · Opus
Routing: #routing · Git: docs/PROMPT-TEMPLATES.md#git · Rules: #hard-rules · Docs: #knowledge · Questions: #questions · Closing: #closing · PR: #pr-text
Branch feat/qa8-thumb-zone von frischem develop. Unbeaufsichtigt. Lies docs/design/qa8-thumb-zone/README.md (Richtung C, „Today, measured“, Antworten), docs/design/FOCUS-GUIDELINES.md, docs/design/MODULE-IDENTITY.md („One entry point per screen“), web/src/core/shell/pageAction.ts (Vorbild), web/src/ui/usePageSwipe.ts; Handtest Q8-H27 (Ergebnis: <eintragen>).
Pflicht (nur Handy, < 900 px; der PC bleibt pixelgleich):
1. Seitenmenü-Store in core/shell (wie pageAction.ts): eine Seite meldet ihre Menü-Einträge, solange sie steht; nichts wird gespeichert. StartDataMenu meldet am Handy seine Einträge dort und zeichnet kein ⋯ im Kopf; jede Modulseite mit einem eigenen Kopf-⋯ ebenso (im PR-Text aufzählen).
2. „Mehr“ (layout/MoreSheet.tsx): als erste Gruppe „Auf dieser Seite · <Modulname>“ mit diesen Einträgen (44-px-Zeilen, gleiche Optik wie die übrigen), dann Suchen, Bereiche, Werkzeuge, Bibliothek, Einstellungen. Ohne Einträge keine Gruppe. Ein Eintrag schließt das Blatt und tut, was er im ⋯ tat (auch Untermenüs wie „Kalender …“).
3. Finanzen › Monat: waagrechtes Wischen über Monatszeile und „Noch frei“-Karte wechselt den Monat (usePageSwipe, wie Kalender K2: nicht über Zeilen, Rand 24 px frei, ‹ › bleiben, kein Hinweis, Titel per aria-live).
4. Texte de + en (strings.ts, i18n en), Glossar beachten; FOCUS-Checkliste im PR-Text, Punkt 9: das ⋯ im Kopf entfällt.
Tests: Unit für Store und MoreSheet; Seed-e2e bei 412 × 915 und 360 × 640: kein ⋯ im Kopf, „Mehr“ zeigt die Gruppe, ein Eintrag wirkt; Monat wischen in Finanzen; bestehende Specs, die das Kopf-⋯ am Handy suchen, anpassen, nicht löschen.
Doku: ein Bullet in docs/decisions/ui-shell-*.md (passende Datei), DESIGN-SPEC Shell-Zeile („Mehr“ hält die Seitenaktionen), Handtest Q8-H27 als Abnahme nennen; .changes/-Notiz.
Abnahme: in Finanzen, ToDos, Kalender, Notizen, Rechnungen, Routinen bei 412 × 915 kein Kopf-⋯; jedes frühere ⋯-Ziel über „Mehr“ in zwei Tipps; check, test:changed, e2e grün.
Skills: review loop, file-pr, babysit-pr. Full stop.
```
