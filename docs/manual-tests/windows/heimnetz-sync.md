# Heimnetz-Sync

_Windows · [index](../../MANUAL-TESTS.md)_


### Sync im Heimnetz: Hub im PC (Paket 2b-2) – nur auf Windows prüfbar

- **HN-L1 Firewall:** Hub starten, Kopplungsfenster öffnen: Windows fragt einmal nach Freigabe für private Netze; „Zulassen“ merken, „Abbrechen“ → `lan_hub_status` meldet weiter `listening`, ein Handy findet den Hub nicht (Hinweis „Windows blockiert“ in der Oberfläche folgt mit Paket 4).
- **HN-L2 Netzwerkart:** WLAN auf „Öffentlich“ stellen: `lan_hub_status` zeigt `off`, `blocked: true`, kein Port lauscht (`netstat -ano`); zurück auf „Privat“: lauscht wieder, ohne Neustart (≤ 2 s).
- **HN-L3 Netzwechsel:** erste Kopplung im Heim-WLAN, dann Hotspot des Handys: Hub lauscht nicht mehr; zurück ins Heim-WLAN: lauscht wieder. VPN/WSL/Docker-Adapter erscheinen nie in `netstat`.
- **HN-L4 mDNS:** `dns-sd -B _nemo-sync._tcp` (oder Handy-Scanner) zeigt einen zufälligen Namen `nemo-xxxxxxxx`, TXT nur `v=1` und `h=…`; nach Neustart anderer Name; nur auf der Heim-Schnittstelle.
- **HN-L5 Schlüsselspeicher:** In der Anmeldeinformationsverwaltung stehen Einträge `io.github.sgnemo.taschenmesser.lan-sync` (Dev-Preview: `….dev.lan-sync`); Eintrag löschen → nächster Start legt neue Schlüssel an, alle Geräte müssen neu koppeln.

### Sync im Heimnetz: PC und Handy koppeln (Pakete 3a/3b) – nur mit Windows-PC und Android-Handy prüfbar

- **HN-L16 Zweiter PC per Webcam koppeln:** Hub-PC: „Gerät koppeln“ → QR. Zweiter Windows-PC mit Webcam: Einstellungen → Synchronisation → „Mit einem anderen PC koppeln“ → WebView2 fragt nach der Kamera („Zulassen“) → Webcam auf den QR am Hub-PC → Code auf beiden gleich → am Hub-PC „Koppeln“: der zweite PC zeigt „Abgeglichen“ / „Mit deinem PC gekoppelt“, „Gerät koppeln“ ist dort weg; ein ToDo wandert hin und zurück. Ohne Webcam (oder abgesteckt): ruhige Zeile „Ohne Kamera geht das Koppeln mit einem anderen PC noch nicht.“ mit Verweis auf „Eigener Server (erweitert)“, kein Rot. In der Anmeldeinformationsverwaltung des zweiten PCs stehen `lan-client:static-key` und `lan-client:hub` unter `io.github.sgnemo.taschenmesser`. Hub-PC beenden → zweiter PC „Jetzt abgleichen“: „Gleicht ab, sobald dein PC im selben WLAN erreichbar ist“. ☐
