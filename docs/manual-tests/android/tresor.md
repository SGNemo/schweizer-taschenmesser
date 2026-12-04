# Tresor

_Android · [index](../../MANUAL-TESTS.md)_


### Schritt 11b – OS-Keystore, Biometrie, Bildschirmschutz

KS-7. _Keystore-Schlüssel:_ API-Schlüssel speichern, App komplett schließen und neu öffnen, „Verbindung testen" funktioniert. Nach Neustart des Handys ebenfalls. ☐
KS-8. _Biometrie aktivieren:_ Accounts → Import, Export & Sicherheit → aktivieren (Master-Passwort) → Fingerabdruck-Dialog → „aktiv". Sperren → Sperrbildschirm zeigt den Dialog → Fingerabdruck → offen. ☐
KS-9. _Abbrechen / falscher Finger:_ Dialog abbrechen → gesperrt, Passwort geht weiter; falscher Finger → Dialog meldet Fehler, kein Entsperren. ☐
KS-10. _Fingerabdrücke geändert:_ In den Android-Einstellungen einen Fingerabdruck hinzufügen oder löschen → beim nächsten Entsperren erscheint „Biometrisches Entsperren ist nicht mehr gültig…", Master-Passwort entsperrt, Biometrie lässt sich neu aktivieren. ☐
KS-11. _Bildschirmschutz:_ Auf der Accounts-Seite Screenshot versuchen (wird blockiert/schwarz), App-Umschalter (Übersicht) zeigt kein Vorschaubild; auf anderen Seiten (Dashboard) normale Screenshots. ☐
KS-12. _Hintergrund-Sperre:_ App in den Hintergrund → nach eingestellter Zeit ist der Tresor gesperrt. ☐
