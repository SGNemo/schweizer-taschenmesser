---
type: fixed
area: app
breaking: false
de: Ein alter, ungültiger Eintrag blockiert den App-Start nach einem Update nicht mehr; er bleibt unverändert und lässt sich weiter bearbeiten.
en: An old, invalid entry no longer blocks the app from starting after an update; it stays unchanged and can still be edited.
---
type: fixed
area: backup
breaking: false
de: Die Datenbank-Reparatur löscht nichts mehr ohne gesicherte Kopie, fragt ausdrücklich nach, wenn Teile in der Kopie fehlen, und prüft ein Backup vollständig, bevor sie den alten Stand ersetzt.
en: Database recovery no longer deletes anything without a saved copy, asks explicitly when parts are missing from the copy, and checks a backup completely before it replaces the old state.
---
type: fixed
area: backup
breaking: false
de: Ein eingespieltes Backup meldet nicht mehr „fehlgeschlagen“, wenn die Daten schon drin sind und nur das Nacharbeiten scheitert; das holt Nemo beim nächsten Start nach.
en: A restored backup no longer reports "failed" when the data is already in and only the tidying up afterwards fails; Nemo catches up on that at the next start.
---
type: added
area: app
breaking: false
de: Nemo sagt jetzt, wenn der Speicher voll ist und wo du Platz schaffst, und bittet nach einem Update in einem anderen Fenster ums Neuladen.
en: Nemo now tells you when storage is full and where to free up space, and asks you to reload after an update in another window.
---
type: fixed
area: backup
breaking: false
de: Das automatische Backup kann die App nicht mehr mit einem unerwarteten Fehler stören.
en: The automatic backup can no longer disturb the app with an unexpected error.
---
