# KI

_Android · [index](../../MANUAL-TESTS.md)_


### KI-Eintragen per Leiste (PR A, nur von Hand prüfbar)

- **KL-K7 Android „Leicht“ (Dev-Preview-APK, 64-Bit-Telefon):** „Modelle“ zeigt nur Qwen3.5 0.8B, Qwen3.5 2B und Qwen3 1.7B; Herunterladen von 0.8B erst nach der Zustimmung, Fortschritt sichtbar; danach antwortet ein Chat mit „Lokales Modell“ auf Deutsch. Kein „Eigene GGUF-Datei hinzufügen“, die Leiste schlägt Einträge nicht über das Modell vor. Messen und in `docs/features/local-model-eval.md` (Abschnitt Android) eintragen: Tokens/s (Chat-Antwort), RAM (Einstellungen des Telefons → Apps → Nemo → Speicher), wird das Telefon warm, Akku nach 10 Antworten; dasselbe mit 2B. „Alle Daten löschen“ mit Haken „Auch heruntergeladene KI-Modelle löschen“ entfernt die Datei. (`feat/android-local-llm`) ☐

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM11 KI-Erinnerung per Satz:** Satz per Sprache („Erinner mich um 15 Uhr an die Wäsche“): die Benachrichtigung kommt zur Zeit. (`feat/ai-reminder-voice`) ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H9. _Android:_ Einstellungen → KI: stimmt der Satz „Im Browser gibt es kein lokales Modell. In der Windows-App schon.“ auf dem Handy nach dem Android-Modell (#1417)? ☐
