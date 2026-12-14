# Darstellung

_Android · [index](../../MANUAL-TESTS.md)_


### Identität v3: Planen + Geld (`feat/identity-v3-planen-geld`) – am Gerät und in „Ruhig“ prüfbar

- [ ] IP1 Kalender, ToDos, Gewohnheiten, Zeiterfassung, Karten & Orte, Abos, Budgets am Handy (412 px) und im Hochformat: nichts läuft seitlich über, Kopf lesbar, Schalter ≥ 44 px.

### Optik-Politur und Benachrichtigungs-Zentrum (`fix/visual-polish-notifications`) – nur auf echter Hardware prüfbar

OP-V2. _Android:_ Übersicht, Kalender, Einstellungen im Hoch- und Querformat; Glocke in der Top-Bar, Panel als Sheet, Toasts über der Navigationsleiste, nichts unter Kamera-/Gestenleiste. ☐

### Handtests aus gemergten PRs (aus CHATS.md gesammelt, 2026-11-10)

- **GM8 Planen + Geld v3.1:** ToDos-Kopf: Titel gekürzt, „Später“ sichtbar; Rechnungen: „Nächste bezahlen“. (PR #493) ☐
- **GM9 Topbar:** lang scrollen, Seite wechseln → die Leiste ist sofort da. (PR #481) ☐
- **GM10 Handy-Layout (QA P2):** Gerätetest von Kopfzeile, Listenzeilen, Hinweisen, Willkommenskarte, ToDos-Spalte, Einstellungs-Navi. (`fix/qa-mobile-layout`) ☐

### Wissen, Medien, Dienste (Branch `feat/knowledge-media-depth`) – nur auf Geräten prüfbar

- **W8 Handy (Android/PWA):** Notizen (Karten, Vorlagen), Merkliste (Pinnwand) und E-Mail-Listen bei 412 px: nichts läuft über, Menüs sind erreichbar. ☐

### Modul-Rahmen, Wetter und Musik (Branch `feat/module-shell-identity`) – nur auf Geräten prüfbar

- **MR-M1 Handy-Kopf (Android):** ein Modul öffnen (z. B. Finanzen, Wetter), nach unten scrollen: der Kopf schrumpft auf eine Zeile (Name, Tabs), die Leiste oben blendet beim Scrollen nach unten aus und beim Hochscrollen wieder ein, ohne den Kopf zu verdecken. Zurück an den Anfang: der Kopf wächst wieder. ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H6. _Android:_ Handy mitten in einem Formular drehen: Eingabe bleibt, „Speichern“ ist ohne Scrollen im Dialog erreichbar. System-Schriftgröße „groß“: Kopfzeilen und Umschalter bleiben lesbar; Gestenleiste verdeckt „Neu“ nicht. ☐
