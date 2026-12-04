# Sprache

_Beide Geräte: zusammen oder je einmal · [index](../../MANUAL-TESTS.md)_


### Sprachen (App auf Deutsch und Englisch; es/fr/pt-BR eingefroren)

- **SP-S1 – jede Sprache einmal durchklicken:** Einstellungen → Allgemein → Sprache nacheinander auf English und Deutsch (nur diese zwei plus „Wie das Gerät“ in der Liste). Je Sprache: Übersicht, Kalender, ToDos, Finanzen, Einstellungen, Befehlspalette (Strg+K) und einen Dialog öffnen. Erwartet: sofortige Umschaltung ohne Neustart, kein deutscher Rest außer Einträgen, Startdaten und den Beispielen für Schnell erfassen; nichts abgeschnitten (Telefon und Desktop); Datum, Zahlen und Beträge passend zur Sprache.
- **SP-S2 – Systemsprache:** neue Installation (Android: App-Daten löschen; Windows: portable exe in leerem Ordner; PWA: neues Browserprofil) mit Gerätesprache Deutsch (Österreich) → App startet auf Deutsch, Einrichtung fragt im ersten Schritt nach der Sprache. Gerätesprache Spanisch oder Japanisch → Englisch (die Liste zeigt dann „Same as device (English)“).
- **SP-S5 – Datums-/Zeitfelder (QA B25):** auf echtem Windows (portable exe) und Android-Handy mit deutscher bzw. englischer Oberfläche einen Termin anlegen: zeigen die Felder Datum und Uhrzeit das Format des Geräts (TT.MM.JJJJ, 24 h) oder US-Format („10/29/2026“, AM/PM)? Der QA-Lauf sah US-Format in einem Test-Chromium; erst bei Bestätigung am Gerät wird Code geändert. ☐
