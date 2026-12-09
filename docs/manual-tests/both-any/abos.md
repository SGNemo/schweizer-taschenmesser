# Abos

_Beide Geräte: egal welches · [index](../../MANUAL-TESTS.md)_


### Geld-Gruppe: Abos (Paket 3)

- **GD-G13 Preisänderung:** zwei Buchungen mit gleichem neuem Preis für ein Abo (Empfängername enthält den Abo-Namen): unter „Jetzt wichtig“ erscheint „… bucht jetzt X statt Y“, ein Klick öffnet das Abo mit „Preis übernehmen“; ohne Klick ändert sich nichts. Einstellung „Preisänderung melden“ aus: kein Hinweis. ☐
- **GD-G14 Abbuchungen buchen:** Finanzen → Einstellungen „Abo-Abbuchungen als Ausgabe buchen“ an, App neu starten: fällige Abbuchungen der letzten 31 Tage sind gebucht (Hinweis mit „Rückgängig“), keine doppelte Buchung neben einem Bankimport; eine gelöschte Buchung kommt nicht wieder. ☐

### Backlog-Ernte (`chore/backlog-harvest-2026-11`) – nur auf Geräten prüfbar

- **BK2 Kündigungsfrist in Monaten:** Abo mit Abbuchung am 31., Frist „3 Monate“: „Kündigen bis“ liegt auf dem 30. des Monats drei Monate davor (nicht 90 Tage davor). Ein Abo oder eine Unterlage, die vor dem Update „90 Tage“ als „3 Monate“ zeigte, zeigt nach dem Update weiter „3 Monate“ und rechnet kalendarisch; „45 Tage“ bleibt „45 Tage“. ☐

### QA-Runde 8 (docs/qa/round-8/PLAN.md)

Q8-H13. Abo mit Abbuchung heute anlegen, App über Mitternacht offen lassen: was zeigen Abos, Finanzen („Was noch kommt“) und die Übersicht am nächsten Morgen? ☐
