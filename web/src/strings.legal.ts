import { defineBundle } from '@/core/i18n/bundle';

/**
 * Legal texts (imprint, privacy notices, licences, one-time third-party notices, chat/Google hints), German + English
 * (the other UI languages fall back to English: no machine-translated legal text).
 * Source of the data flows: `docs/legal/DATA-FLOWS.md` (ids pinned by `core/legal/legal.test.ts`). Not legal advice.
 */
export const tLegal = defineBundle(
  {
    title: 'Rechtliches',
    imprint: {
      title: 'Rechtliches: Impressum und Kontakt',
      intro:
        'Kontakt für Fragen, auch zum Datenschutz. Anbieter und Anschrift stehen im Impressum auf der Website.',
      email: 'E-Mail',
      note: 'Nemo ist ein privates, kostenloses Open-Source-Projekt. Unterstützung ist freiwillig und schaltet keine Funktion frei.',
      website: 'Impressum und Datenschutzerklärung auf der Website',
    },
    privacy: {
      title: 'Rechtliches: Datenschutzhinweise',
      intro:
        'Nemo hat kein Konto und keinen Server des Betreibers, der Daten der App erhält. Alles liegt auf deinem Gerät. Hier steht, was es wann verlässt: nichts davon passiert ohne dein Einrichten oder deinen Klick, außer der Update-Abfrage und dem Währungsrechner (siehe dort).',
      what: 'Was',
      to: 'An wen',
      when: 'Wann',
      rights:
        'Der Betreiber erhält über die App keine personenbezogenen Daten. Verarbeitet er Daten selbst (Supporter-Dienst, Website), gelten die Hinweise auf der Website. Für alle anderen Empfänger gelten deren eigene Datenschutzregeln. Fragen und Auskunftswünsche an die Kontaktadresse oben.',
    },
    flows: {
      local: {
        title: 'Lokale Speicherung',
        what: 'Alle Einträge, Einstellungen und Zugangsdaten. Schlüssel (API-Schlüssel, Anmeldedaten) liegen im Schlüsselspeicher des Geräts, nicht in der Datenbank.',
        to: 'Niemand. Die Daten bleiben auf diesem Gerät (Browser-Datenbank bzw. Datenordner der App).',
        when: 'Immer. Es gibt kein Konto und keinen Dienst des Betreibers, der Daten der App erhält.',
      },
      sync: {
        title: 'Sync (eigener Server oder Heimnetz)',
        what: 'Änderungen deiner Einträge und Einstellungen (Sammlung, Eintrags-Id, Feldname, Zeitstempel, Wert). Mit Passwortsatz werden die Werte Ende-zu-Ende verschlüsselt; Sammlung, Id, Feld und Zeitstempel bleiben für den Server lesbar. Zugangsdaten, Schlüssel und lokale Stände werden nie übertragen; nur beim Koppeln im Heimnetz geht der Datenschlüssel einmal, verschlüsselt, an das gekoppelte Gerät.',
        to: 'Der Server, dessen Adresse du selbst einträgst und betreibst. Kein Dienst des Betreibers von Nemo. Beim Abgleich im Heimnetz stattdessen direkt deine gekoppelten Geräte im Heimnetz, immer verschlüsselt; der PC meldet sich dafür im Heimnetz, während du ein Gerät koppelst und solange eines gekoppelt ist. Austausch und Fernsteuerung laufen, wenn du sie einschaltest, über denselben Heimnetz-Zugang des PCs (eigene Sitzung).',
        when: 'Nur nach dem Verbinden unter Sync & Backup bzw. nach dem Koppeln im Heimnetz: beim Start, etwa jede Minute, bei Änderungen.',
      },
      lan: {
        title: 'Austausch und Fernbedienung im Heimnetz (optional)',
        what: 'Austausch: Notizen und Links, die du von einem gekoppelten Gerät an ein anderes schickst; die Karten bleiben 30 Tage auf den beiden Geräten und werden nicht abgeglichen, nicht gesichert und nicht an die KI gegeben. Fernbedienung: vom Handy Medien-, Lautstärke- und Sperrbefehle und „Bildschirm aus“; mit eigener Freigabe Maus- und Tastatureingaben, der Start von Programmen aus der Liste am PC sowie Ausschalten, Neustart, Energiesparen, Ruhezustand oder Abmelden (mit Countdown am PC). Der PC zeigt dem Handy dafür Lautstärke, Stummschaltung, Wiedergabe, Sperre, was freigegeben ist, die Namen in der Programmliste und ob Nemo am PC gerade beschäftigt ist. Eingaben werden nie gespeichert oder protokolliert.',
        to: 'Nur deine gekoppelten Geräte im selben Heimnetz, direkt und verschlüsselt. Kein Server, kein Dienst des Betreibers von Nemo.',
        when: 'Nur wenn du Austausch bzw. Fernbedienung einschaltest, das Gerät am PC freigibst und selbst etwas schickst oder steuerst. Ein gekoppeltes Handy ohne Freigabe erfährt nur, ob der PC überhaupt fernsteuerbar ist und ob die Fernbedienung dort an, freigegeben oder pausiert ist. Eine Freigabe für Maus und Tastatur reicht so weit wie dein Benutzerkonto am PC: das steuernde Gerät kann alles, was du dort per Hand könntest.',
      },
      push: {
        title: 'Web-Push-Erinnerungen (optional)',
        what: 'Titel, Text und Link der Erinnerungen der nächsten zwei Wochen sowie die Push-Adresse deines Browsers. Mit Passwortsatz verschlüsselt.',
        to: 'Dein Sync-Server und von dort der Push-Dienst deines Browser-Herstellers (z. B. Google, Mozilla, Apple, Microsoft).',
        when: 'Nur wenn du Push-Erinnerungen einschaltest.',
      },
      ics: {
        title: 'Kalender-Abo (iCal-Adresse)',
        what: 'Eine Abfrage der geheimen iCal-Adresse, die du einträgst. Im Browser läuft sie über deinen Sync-Server, in der Windows- und Android-App direkt. Die geholten Termine werden als Einträge gespeichert (und synchronisiert, wenn du Sync nutzt).',
        to: 'Der Anbieter deines Kalenders; im Browser zusätzlich dein eigener Sync-Server.',
        when: 'Nur wenn du ein Abo einträgst; danach etwa alle 30 Minuten.',
      },
      update: {
        title: 'Update-Abfrage bei GitHub',
        what: 'Eine einfache Abfrage der Versionsdatei und, bei einem Update, der Download. Es werden keine Daten aus der App mitgeschickt; GitHub sieht deine IP-Adresse und die üblichen Verbindungsdaten.',
        to: 'GitHub (github.com, api.github.com). Nur Windows- und Android-App; die Web-App aktualisiert sich selbst.',
        when: 'Beim Start und beim Zurückkehren in die App, höchstens einmal pro Tag. Abschaltbar unter Updates → „Automatisch nach Updates suchen“. Updates sind signiert und werden geprüft.',
      },
      'ai-cloud': {
        title: 'KI-Anbieter (Cloud)',
        what: 'Deine Frage oder dein Satz, das heutige Datum und eine kurze Beschreibung der Felder der aktiven Module (Namen und Typen, keine Inhalte), dazu dein API-Schlüssel im Kopf der Anfrage. Nie deine Einträge. Im Chat geht der Chat-Text an den Anbieter, und Daten aus der App nur, wenn du sie dort nach Vorschau mit „Mit Daten senden“ freigibst. Was du in eine Frage schreibst, geht mit.',
        to: 'Der Anbieter, den du selbst einrichtest (z. B. Anthropic, OpenAI, Google Gemini, Groq, OpenRouter, Mistral oder eine eigene Adresse). Kostenlose Tarife können Eingaben zum Training nutzen; das steht an der Karte des Anbieters.',
        when: 'Nur wenn du einen Anbieter mit Schlüssel eingerichtet hast und die KI eine Anfrage nicht lokal beantworten kann. Alles aus: Einstellungen → KI → „KI abschalten“. Ollama und das eingebaute Modell laufen lokal. Die Suche nach Ollama im Einrichtungsassistenten fragt nur localhost:11434 auf diesem Computer ab, und erst nach einem Klick.',
      },
      'ai-model': {
        title: 'Download des eingebauten Modells (Windows)',
        what: 'Eine Abfrage der Modelldatei, die du vorher bestätigst. Es werden keine Daten aus der App mitgeschickt. Das Modell läuft danach vollständig auf dem Gerät.',
        to: 'Hugging Face (huggingface.co und dessen Download-Server).',
        when: 'Nur nach deiner Bestätigung unter Einstellungen → KI.',
      },
      google: {
        title: 'Google-Verbindung (Windows)',
        what: 'Anmeldung bei Google mit deiner eigenen OAuth-Anwendung. Kalender (nur Lesen): Termine der gewählten Kalender, ab 60 Tage zurück bis 400 Tage voraus. E-Mail beim Import (Rechnungen, Abos, Termine, Verträge): nur auf deinen Klick Absender, Betreff, Datum, Abmelde-Kopfzeile und Vorschauzeile passender Mails. E-Mail im Modul „E-Mail“: Absender, Betreff und Vorschau der Mail-Liste, Text der Mails, die du öffnest, Anhänge, wenn du sie speicherst oder weiterleitest, und ob die letzte Nachricht von dir ist (nur auf dem Gerät). Gelesene Mail-Texte bleiben verschlüsselt auf diesem Gerät: kein Sync, keine Cloud-KI. „Bilder laden“ in einer Mail oder die Einstellung „Immer laden“ ruft die Bildadressen ab, die der Absender gewählt hat. Markieren, Archivieren, in den Papierkorb legen und Senden erst, wenn du „E-Mails verwalten“ oder „E-Mails senden“ einschaltest. Berechtigungen: calendar.readonly und gmail.readonly, je nach Auswahl; auf Wunsch gmail.modify und gmail.send.',
        to: 'Google (accounts.google.com, oauth2.googleapis.com, www.googleapis.com, gmail.googleapis.com); bei „Bilder laden“ oder „Immer laden“ die Bildserver des Absenders (sie sehen deine IP-Adresse). Der Betreiber von Nemo erhält nichts.',
        when: 'Nur nach dem Verbinden. Kalender-Abgleich im Hintergrund etwa alle 30 Minuten. E-Mail: beim Öffnen der Liste; solange die Kachel des Moduls auf der Übersicht steht, höchstens alle 10 Minuten; und, wenn du die Benachrichtigung über neue Mails einschaltest, im eingestellten Abstand. Trennen widerruft den Zugriff. Das Zugriffs-Token läuft ab, wenn dein Google-Projekt im Status „Testing“ ist (nach 7 Tagen): dann „Neu anmelden“.',
      },
      spotify: {
        title: 'Spotify (optional, Windows)',
        what: 'Anmeldung mit deiner eigenen Spotify-App (Client-ID, ohne Geheimnis). Danach fragt das Gerät bei Spotify, was gerade läuft (Titel, Interpret), und sendet auf Klick Pause, Weiter, Zurück oder Nächster. Im Player (nur auf Klick) liest es deine Playlists und gespeicherten Songs, sucht nach dem eingetippten Begriff und startet Titel; das Cover lädt es von Spotifys Bild-Server (i.scdn.co). Titel, Interpret, Cover und Suchbegriff bleiben auf dem Gerät: kein Sync, keine KI, keine Fehlerberichte.',
        to: 'Spotify (accounts.spotify.com, api.spotify.com; für Cover die Bildserver i.scdn.co, mosaic.scdn.co und image-cdn-*.spotifycdn.com).',
        when: 'Nur nach Verbinden und nur bei geöffneter, sichtbarer Übersicht: höchstens alle 30 Sekunden. Trennen unter Verbindungen → Spotify löscht die Anmeldung auf diesem Gerät; den Zugriff der App entziehst du in deinem Spotify-Konto (Spotify bietet keinen Widerruf durch die App).',
      },
      supporter: {
        title: 'Supporter-Code und Ko-fi',
        what: 'In der App nichts: der Code wird nur auf dem Gerät geprüft (ohne Netz). Wer über Ko-fi unterstützt, gibt Ko-fi seine Daten; ein kleiner Dienst des Betreibers erhält von Ko-fi die Benachrichtigung (u. a. Betrag und E-Mail-Adresse), verschickt den Code per E-Mail und speichert nur Prüfwerte statt Klartext.',
        to: 'Ko-fi (Zahlung), der Dienst des Betreibers auf Cloudflare Workers und der Mailversand Resend. Die App selbst sendet nichts.',
        when: 'Nur wenn du freiwillig über Ko-fi unterstützt oder auf „Code erneut senden“ klickst. Der Code wird mit deinen Einstellungen synchronisiert, wenn du Sync nutzt.',
      },
      currency: {
        title: 'Währungsrechner',
        what: 'Eine Abfrage der Euro-Wechselkurse ohne Daten aus der App. Die Kurse werden auf dem Gerät zwischengespeichert.',
        to: 'frankfurter.dev (öffentliche Kurse der Europäischen Zentralbank).',
        when: 'Beim Öffnen des Werkzeugs „Währung“.',
      },
      feeds: {
        title: 'Feeds: Vorschau und Feed-Suche',
        what: 'Ein einfacher Abruf der Adresse, die du eingibst oder im Startkatalog antippst: als Feed (neueste Artikel) und, wenn es eine Website ist, die Seite selbst, um ihren Feed zu finden. Keine Einträge, keine Liste deiner Feeds; der Server sieht deine IP-Adresse. Im Browser läuft der Abruf über deinen eigenen Sync-Server.',
        to: 'Die Website bzw. der Feed-Server der Quelle (im Browser zusätzlich dein eigener Server).',
        when: 'Nur auf Klick auf „Ansehen“ oder einen Namen im Katalog, nie im Hintergrund.',
      },
      weather: {
        title: 'Wetter-Zeile (optional)',
        what: 'Beim Suchen eines Ortes der eingegebene Ortsname; danach die auf etwa einen Kilometer gerundete Position des gewählten Ortes (für die Vorhersage der nächsten 7 Tage sowie Luftqualität und Pollen). Keine Einträge, keine Konto- oder Gerätedaten; open-meteo.com sieht deine IP-Adresse und die üblichen Verbindungsdaten.',
        to: 'open-meteo.com (Geocoding und Vorhersage; kostenlos, ohne Schlüssel). Amtliche Warnungen für einen Hauptort in Deutschland kommen vom Deutschen Wetterdienst (siehe „Amtliche Warnungen“), die Polarlicht-Vorhersage von NOAA SWPC ohne Ort (siehe „Polarlicht-Vorhersage“).',
        when: 'Nur wenn du einen Ort wählst: beim Suchen und danach etwa alle 30 Minuten, solange die Übersicht offen ist. Ohne Ort passiert nichts; abschaltbar unter Verbindungen → Wetter.',
      },
      'weather-warnings': {
        title: 'Wetter: amtliche Warnungen (Deutschland)',
        what: 'Die auf etwa einen Kilometer gerundete Position deines Hauptorts, um die dort geltenden Warnungen abzufragen (Ereignis, Stufe, Beginn, Ende). Keine Einträge, keine Konto- oder Gerätedaten; der Deutsche Wetterdienst sieht deine IP-Adresse und die üblichen Verbindungsdaten. Ob der Ort in Deutschland liegt, entscheidet Nemo auf dem Gerät; für Orte außerhalb und für weitere Orte wird nichts gefragt.',
        to: 'Deutscher Wetterdienst (maps.dwd.de).',
        when: 'Nur mit Hauptort in Deutschland und eingeschaltetem Schalter „Amtliche Warnungen (Deutschland)“ (standardmäßig an): zusammen mit der Vorhersage, etwa alle 30 Minuten, solange die Wetter-Seite oder die Übersicht offen ist. Abschaltbar unter Verbindungen → Wetter.',
      },
      'weather-aurora': {
        title: 'Wetter: Polarlicht-Vorhersage',
        what: 'Ein einfacher Abruf einer allgemeinen Datei (Kp-Index-Vorhersage für drei Tage), für alle gleich. Kein Ort, keine Einträge; NOAA sieht deine IP-Adresse. Ob Polarlicht möglich ist, rechnet Nemo auf dem Gerät aus.',
        to: 'NOAA Space Weather Prediction Center (services.swpc.noaa.gov).',
        when: 'Höchstens alle 3 Stunden, nur solange „Mond und Himmelsereignisse“ an ist und von deinem Hauptort aus überhaupt Polarlicht zu sehen sein kann.',
      },
      'clock-weather': {
        title: 'Uhr: Wetter bei Orten (optional)',
        what: 'Für jeden Ort der Uhr mit einer Position (aus Nemos Städteliste, ohne Ortssuche im Netz, oder beim Import mitgegeben) diese Position, auf etwa zehn Kilometer gerundet, um Temperatur und Wetterlage von jetzt abzufragen. Nicht der Name, den du dem Ort gibst, keine Einträge; open-meteo.com sieht deine IP-Adresse und die üblichen Verbindungsdaten. Die Werte bleiben auf diesem Gerät.',
        to: 'open-meteo.com (Vorhersage; kostenlos, ohne Schlüssel).',
        when: 'Nur wenn du „Wetter bei Orten zeigen“ in den Einstellungen der Uhr einschaltest (standardmäßig aus; der Schalter gilt mit Sync auf all deinen Geräten, jedes zeigt vorher einmal den Hinweis) und der Schalter „Wetter auf der Übersicht“ unter Verbindungen → Wetter an ist: höchstens einmal pro Stunde und Ort, nur solange die Seite der Uhr offen ist, nie im Hintergrund.',
      },
      maps: {
        title: 'Karten & Orte (optional)',
        what: 'Beim Öffnen der Karte die Kartenkacheln des gezeigten Ausschnitts (Zoomstufe und Kachelnummern, daraus lässt sich ablesen, welches Gebiet du ansiehst); bei der Ortssuche der eingetippte Suchbegriff (erst, wenn deine eigene Karte nichts dazu kennt, oder auf „Online weitersuchen“); beim Erzeugen einer eigenen Karte die Koordinaten jedes Teilstücks des gewählten Gebiets. Gespeicherte Orte und Routen bleiben auf dem Gerät und gehen nie an die KI.',
        to: 'OpenStreetMap (tile.openstreetmap.org, nominatim.openstreetmap.org, für die eigene Karte overpass-api.de) oder ein eigener Dienst, den du in den Einstellungen einträgst; mit eingetragener Kartendatei deren Server (je Kachel eine Bereichsanfrage). Der Dienst sieht deine IP-Adresse.',
        when: 'Nur wenn du den Reiter „Karte“ öffnest oder eine Ortssuche abschickst, die deine eigene Karte nicht beantwortet, nie im Hintergrund. Die Übersicht und die Listen fragen nichts ab. Karten-Apps (OpenStreetMap, Google Maps, Apple Karten) öffnen sich nur auf deinen Klick im Browser. Berechnest du eine Route auf der Karte, gehen Start, Ziel, Zwischenstopps (Koordinaten) und die Fortbewegungsart an routing.openstreetmap.de; suchst du Bus und Bahn, gehen Start, Ziel und die Uhrzeit an api.transitous.org. Erzeugst du eine eigene Karte, gehen je Teilstück die Koordinaten des Gebiets an overpass-api.de, nur solange die App offen ist. Alles nur auf Klick.',
      },
      browser: {
        title: 'Browser (optional)',
        what: 'Die Seiten, die du im eingebauten Browser öffnest: Adresse, Cookies und was die Seite sonst anfordert, wie in jedem Browser; bei der Suche der Suchbegriff an die gewählte Suchmaschine. Lesezeichen und Verlauf bleiben auf dem Gerät, gehen nie an die KI und werden nicht synchronisiert. Die Seiten laufen getrennt von deinen Nemo-Daten und sehen sie nicht.',
        to: 'Die Server der Seiten, die du öffnest, und die Suchmaschine deiner Wahl (Standard DuckDuckGo). Sie sehen deine IP-Adresse.',
        when: 'Nur wenn du das Modul „Browser“ einschaltest und eine Adresse oder einen Suchbegriff abschickst oder einem Link folgst. Die Tab-Vorschau (aus, siehe „Link- und Tab-Vorschau“) lädt Seiten offener Tabs selbst. Der Blocker hält bekannte Werbe- und Tracker-Server fern (nur Windows).',
      },
      breach: {
        title: 'Leck-Prüfung der Passwörter (optional)',
        what: 'Je Passwort die ersten 5 Zeichen seines SHA-1-Hashwerts (nie das Passwort, nie Benutzername, Titel oder Adresse). Die Antwort, alle bekannten Hash-Endungen zu diesen 5 Zeichen, vergleicht Nemo auf dem Gerät; nichts davon wird gespeichert.',
        to: 'api.pwnedpasswords.com (Have I Been Pwned). Der Dienst sieht deine IP-Adresse.',
        when: 'Nur wenn du in den Einstellungen von „Passwörter“ den Abgleich mit bekannten Datenlecks einschaltest, und dann nur, wenn du „Passwörter prüfen“ öffnest.',
      },
      previews: {
        title: 'Link- und Tab-Vorschau (optional)',
        what: 'Die Seite hinter einem gespeicherten Link bzw. einem offenen Browser-Tab und das Vorschaubild, das sie nennt, ohne Cookies und ohne Anmeldung. Name der Website und Kurzbeschreibung werden mit dem Lesezeichen gespeichert (und wie dieses abgeglichen und gesichert); das kleine Bild bleibt nur auf diesem Gerät; nichts davon geht an die KI. Tab-Vorschauen werden nicht gespeichert.',
        to: 'Der Server der Seite und der Server des Vorschaubilds; in der Browser-App über deinen eigenen Sync-Server. Sie sehen deine IP-Adresse (bzw. die des Servers).',
        when: 'Mit „Linkvorschau laden“ (aus) bei jedem Speichern eines Links. Einzeln auf Klick auf „Vorschau von der Seite holen“ (Menü „⋯“) oder beim Speichern eines geteilten Links (Häkchen vorab gesetzt); in der Browser-App nur mit eigenem Sync-Server. Tabs nur mit „Vorschaubilder für offene Tabs“ (aus): automatisch für jeden offenen, nicht privaten https-Tab, solange die Tab-Übersicht sichtbar ist (nur Windows).',
      },
      downloads: {
        title: 'Downloads (optional)',
        what: 'Die Adresse jedes Downloads, den du hinzufügst, und die üblichen Verbindungsdaten. Die Datei wird nur im gewählten Ordner gespeichert; Nemo öffnet oder startet sie nie. Die Liste der Downloads bleibt auf dem Gerät und geht nie an die KI.',
        to: 'Der Server, von dem du herunterlädst. Er sieht deine IP-Adresse.',
        when: 'Nur wenn du das Modul „Downloads“ einschaltest und auf „Herunterladen“ klickst oder einen pausierten Download fortsetzt. Nichts startet von selbst, auch nicht nach einem Neustart.',
      },
      'bank-share': {
        title: 'Bank-Datei teilen (nur lokal)',
        what: 'Nichts verlässt das Gerät. Teilst du eine Bank-Datei (CSV, CAMT-XML, OFX, QIF) aus einer anderen App mit Nemo, prüft Nemo zuerst Endung und Größe (höchstens 5 MB) und liest sie erst dann. Auf Android liegt bis zu deiner Antwort eine Kopie im privaten App-Ordner, danach wird sie gelöscht; in der installierten Web-App hält sie der Service Worker kurz im Arbeitsspeicher. Gebucht wird erst mit „Übernehmen“.',
        to: 'Niemand. Die Datei bleibt auf dem Gerät.',
        when: 'Nur wenn du selbst „Teilen → Nemo“ oder „Öffnen mit → Nemo“ wählst.',
      },
      'bank-folder': {
        title: 'Ordner für Bank-Exporte (nur lokal, PC)',
        what: 'Nichts verlässt das Gerät. Nemo schaut in den einen Ordner, den du gewählt hast, liest neue Bank-Dateien darin (nur lesen, höchstens 5 MB) und zeigt sie als Import-Zeile; gebucht wird erst mit „Übernehmen“. Nemo verschiebt oder löscht dort nie eine Datei. Welche Dateien es schon gesehen hat (Name, Größe, Änderungszeit), bleibt auf dem Gerät und wird nie abgeglichen.',
        to: 'Niemand. Die Dateien bleiben in ihrem Ordner.',
        when: 'Nur wenn du in den Finanzen-Einstellungen einen Ordner wählst (aus) und nur, solange die App läuft: beim Start, wenn das Fenster in den Vordergrund kommt, und jede Minute. Dateien, die beim Wählen schon im Ordner liegen, liest Nemo nicht von selbst ein.',
      },
      'payment-notes': {
        title: 'Zahlungen aus Benachrichtigungen (nur lokal, Android)',
        what: 'Nichts verlässt das Gerät. Android gibt Nemo dafür Zugriff auf alle Benachrichtigungen aller Apps; Nemo liest nur die der Apps, die du wählst, und behält daraus nur Betrag, Händler und Tag – solange ein Vorschlag wartet, auch, von welcher App er kam. Der Text der Benachrichtigung wird nie gespeichert. Vorschläge bleiben auf dem Gerät (höchstens 50, 14 Tage), werden nie abgeglichen, nie gesichert und gehen nie an die KI. Gebucht wird nur, was du mit „Buchen“ annimmst. Nemo wischt nie eine Benachrichtigung weg und antwortet nie darauf.',
        to: 'Niemand. Die Werte bleiben auf dem Gerät.',
        when: 'Nur wenn du es in den Finanzen-Einstellungen einschaltest (aus) und Android den Zugriff selbst erlaubst; nur für die gewählten Apps. Ausschalten löscht die wartenden Vorschläge; den Zugriff selbst nimmst du in den Android-Einstellungen zurück.',
      },
      torrent: {
        title: 'BitTorrent (optional)',
        what: 'Beim Herunterladen und Teilen: deine IP-Adresse und die Kennung (Info-Hash) des Torrents gegenüber anderen Teilnehmern und den Trackern aus dem Magnet-Link oder der Torrent-Datei; mit eingeschaltetem DHT außerdem Anfragen nach Teilnehmern im DHT-Netz. Was du lädst, bietest du anderen zugleich an. Die Liste deiner Torrents bleibt auf dem Gerät und geht nie an die KI.',
        to: 'Andere Teilnehmer (Peers), die Tracker aus dem Magnet-Link oder der Torrent-Datei und DHT-Knoten (zum Start dht.transmissionbt.com und dht.libtorrent.org). Mit „Port am Router öffnen“ zusätzlich dein Router im lokalen Netz (UPnP). Alle sehen deine IP-Adresse.',
        when: 'Nur wenn du den Torrent-Teil eingeschaltet und den Hinweis bestätigt hast. Die Engine startet, wenn du dann die Seite „Downloads“ öffnest; ein gespeicherter Torrent bleibt pausiert, bis du ihn fortsetzt. Das Teilen endet bei dem Verhältnis oder der Zeit, die du eingestellt hast. Die eigene öffentliche IP wird nur auf Klick abgefragt (api.ipify.org, siehe „ip“).',
      },
      ip: {
        title: 'Öffentliche IP anzeigen (Windows)',
        what: 'Eine Abfrage deiner öffentlichen IP-Adresse. Das Ergebnis wird nur angezeigt.',
        to: 'api.ipify.org.',
        when: 'Nur auf Klick im Modul „Festplatte“.',
      },
      links: {
        title: 'Links in den Browser',
        what: 'Beim Öffnen eines Links (z. B. Kartensuche eines Ortes, WhatsApp-Text für einen Geburtstag, Lesezeichen) übergibt die App die Adresse an deinen Browser; die App selbst lädt nichts.',
        to: 'Das Ziel des Links, z. B. Google Maps oder WhatsApp.',
        when: 'Nur auf deinen Klick.',
      },
    },
    licenses: {
      title: 'Rechtliches: Lizenzen',
      app: 'Nemo steht unter der MIT-Lizenz. Der Quellcode ist öffentlich auf GitHub.',
      appLicense: 'Lizenztext lesen',
      groups: {
        npm: 'Web-Bibliotheken (npm)',
        cargo: 'Bibliotheken der Windows- und Android-App (Cargo)',
        gradle: 'Android-Bibliotheken (Gradle)',
        assets: 'Schriften und Icons',
        models: 'KI-Modelle (werden nur auf Wunsch geladen)',
      },
      count: (n: number) => `${n} Einträge`,
      loading: 'Wird geladen …',
      failed: 'Die Liste konnte nicht geladen werden.',
      note: 'Die Liste wird beim Build aus den Sperrdateien erzeugt und geprüft; unbekannte oder nicht erlaubte Lizenzen brechen den Build ab.',
    },
    notices: {
      ok: 'Verstanden',
      more: 'Nachlesen: Einstellungen → Über Nemo → Rechtliches.',
      'cloud-ai': {
        title: 'Dein KI-Anbieter erhält gleich eine Anfrage',
        body: [
          'Nemo schickt jetzt eine Anfrage an den Anbieter, den du eingerichtet hast. Gesendet werden dein Satz, das heutige Datum und die Feldnamen der Module, nie deine Einträge. Im Chat geht der Chat-Text mit.',
          'Der Anbieter ist ein Dritter mit eigenen Datenschutzregeln. Manche kostenlosen Tarife nutzen Eingaben zum Training. Schreibe deshalb keine Geheimnisse in eine Frage.',
        ],
      },
      'connector-google': {
        title: 'Du verbindest ein Google-Konto',
        body: [
          'Nemo liest mit deiner eigenen Google-Anwendung, je nach Auswahl: Kalender (calendar.readonly) und/oder deine E-Mails samt Text und Anhängen (gmail.readonly). Senden und Aufräumen (gmail.send, gmail.modify) nur, wenn du „E-Mails senden“ oder „E-Mails verwalten“ einschaltest. Die Daten gehen von Google direkt an dieses Gerät, nicht an den Betreiber von Nemo.',
          'Google verarbeitet die Anmeldung nach eigenen Regeln. Steht dein Google-Projekt auf „Testing“, läuft die Anmeldung nach 7 Tagen ab; dann hilft „Neu anmelden“. Trennen widerruft den Zugriff.',
        ],
      },
      'connector-ics': {
        title: 'Dein Kalender-Abo wird regelmäßig abgefragt',
        body: [
          'Nemo ruft die iCal-Adresse etwa alle 30 Minuten ab. Solche Adressen sind oft geheime Links: trage sie nur ein, wenn du dem Anbieter vertraust.',
          'Im Browser läuft die Abfrage über deinen eigenen Sync-Server. Die Termine werden als Einträge gespeichert und mit synchronisiert, wenn du Sync nutzt.',
        ],
      },
      weather: {
        title: 'Dein Wetter-Ort wird abgefragt',
        body: [
          'Beim Suchen geht der Ortsname, danach etwa alle 30 Minuten die auf etwa einen Kilometer gerundete Position deines Ortes an open-meteo.com und, für amtliche Warnungen in Deutschland, an den Deutschen Wetterdienst. Nie deine Einträge.',
          'Ohne gewählten Ort wird nichts abgefragt. Du kannst die Anzeige jederzeit ausschalten oder den Ort entfernen.',
        ],
      },
      'clock-weather': {
        title: 'Die Uhr fragt das Wetter deiner Orte ab',
        body: [
          'Für jeden Ort mit einer Position (aus Nemos Städteliste oder beim Import mitgegeben) geht diese Position, auf etwa zehn Kilometer gerundet, an open-meteo.com, höchstens einmal pro Stunde und nur solange die Seite offen ist. Nie die Namen deiner Orte, nie deine Einträge.',
          'Orte ohne Position (etwa nur eine Zeitzone) bekommen kein Wetter. Ausschalten kannst du es jederzeit in den Einstellungen der Uhr.',
        ],
      },
      maps: {
        title: 'Die Karte lädt Kartenkacheln',
        body: [
          'Beim Öffnen der Karte lädt Nemo die Kartenkacheln des gezeigten Ausschnitts von OpenStreetMap, bei einer Ortssuche geht der Suchbegriff an dessen Suchdienst, sobald deine eigene Karte nichts dazu kennt. Der Dienst sieht deine IP-Adresse und welches Gebiet du ansiehst. Nie deine gespeicherten Orte.',
          'Die Liste deiner Orte und Routen ist rein lokal. Die Dienste kannst du in den Einstellungen des Moduls ändern.',
        ],
      },
      'maps-route': {
        title: 'Die Route wird berechnet',
        body: [
          'Für die Berechnung gehen Start, Ziel, Zwischenstopps (als Koordinaten) und die Art der Fortbewegung an den Routendienst von OpenStreetMap (FOSSGIS). Der Dienst sieht deine IP-Adresse und wohin du willst. Nie deine Notizen oder Namen.',
          'Es passiert nur auf deinen Klick, nie im Hintergrund. Den Dienst kannst du in den Einstellungen des Moduls ändern.',
        ],
      },
      'maps-transit': {
        title: 'Die Verbindungen werden gesucht',
        body: [
          'Für die Suche gehen Start, Ziel (als Koordinaten) und die aktuelle Uhrzeit an Transitous, einen offenen Fahrplan-Dienst. Der Dienst sieht deine IP-Adresse und wohin du willst. Nie deine Notizen oder Namen.',
          'Es passiert nur auf deinen Klick, nie im Hintergrund. Den Dienst kannst du in den Einstellungen des Moduls ändern.',
        ],
      },
      'maps-build': {
        title: 'Die eigene Karte wird erzeugt',
        body: [
          'Für jedes Teilstück gehen die Koordinaten des Gebiets an den Overpass-Dienst von OpenStreetMap (overpass-api.de), der die Kartendaten liefert. Der Dienst sieht deine IP-Adresse und welches Gebiet du dir erzeugst. Nie deine Orte, Routen oder Notizen.',
          'Es passiert nur auf deinen Klick und nur, solange die App offen ist; danach liegt die Karte auf deinem Gerät. Der Dienst ist gespendet und für leichte Nutzung gedacht. Du kannst ihn in den Einstellungen des Moduls ändern. Hast du dort eine eigene Kartendatei eingetragen, kommen die Teile von diesem Server statt vom Overpass-Dienst.',
        ],
      },
      'downloads-torrent': {
        title: 'BitTorrent: bitte kurz lesen',
        body: [
          'Nutze BitTorrent nur für legale Inhalte, zum Beispiel Linux-Distributionen, freie Software oder eigene Dateien. Urheberrechtsverletzungen sind strafbar und werden abgemahnt; das kann teuer werden.',
          'Beim Herunterladen lädst du zugleich hoch: Andere Teilnehmer sehen deine IP-Adresse. Nemo sucht nichts und empfiehlt keine Seiten; du gibst Magnet-Links und Torrent-Dateien selbst ein.',
        ],
      },
      supporter: {
        title: 'Unterstützer-Bereich',
        body: [
          'Unterstützung ist freiwillig, nichts in Nemo hängt an einer Zahlung. Der Code wird nur auf diesem Gerät geprüft.',
          'Die Zahlung läuft bei Ko-fi, einem Drittanbieter mit eigenen Datenschutzregeln. Die E-Mail mit dem Code verschickt ein kleiner Dienst des Betreibers über Resend. Nutzt du Sync, wandert der Code mit deinen Einstellungen auf deinen Server.',
        ],
      },
    },
    googleTesting:
      'Ist dein Google-Projekt im Status „Testing“, läuft die Anmeldung nach 7 Tagen ab, und nur eingetragene Testnutzer (höchstens 100) dürfen sich anmelden. Dann steht hier „Abgelaufen“, und „Neu anmelden“ genügt. Auf Dauer hilft der Status „In Produktion“.',
    chat: {
      cloudHint:
        'Solange kein lokales Modell antwortet, verlässt der Text dieses Chats das Gerät und geht an deinen Anbieter.',
      offHint: 'Soll gar nichts das Gerät verlassen?',
      offAction: 'KI abschalten …',
    },
    keywords: {
      imprint: ['Impressum', 'Kontakt', 'Anbieter', 'Anschrift', 'E-Mail', 'Rechtliches'],
      privacy: [
        'Datenschutz',
        'Datenfluss',
        'Drittanbieter',
        'Google',
        'GitHub',
        'Ko-fi',
        'KI-Anbieter',
        'Rechtliches',
      ],
    },
  },
  {
    // Legal wording is kept to German and English; the other languages show English.
    en: {
      title: 'Legal',
      imprint: {
        title: 'Legal: imprint and contact',
        intro:
          'Whom to contact with questions, including about privacy. Provider and address are in the imprint on the website.',
        email: 'Email',
        note: 'Nemo is a private, free, open-source project. Support is voluntary and unlocks no feature.',
        website: 'Imprint and privacy policy on the website',
      },
      privacy: {
        title: 'Legal: privacy notices',
        intro:
          'Nemo has no account and no server run by its maintainer that receives data from the app. Everything stays on your device. Here is what leaves it, when: none of it happens without your setting it up or clicking, except the update check and the currency tool (see there).',
        what: 'What',
        to: 'To whom',
        when: 'When',
        rights:
          'The maintainer receives no personal data through the app. Where the maintainer processes data (supporter service, website), the notices on the website apply. All other recipients are covered by their own privacy rules. Questions and access requests: use the contact address above.',
      },
      flows: {
        local: {
          title: 'Local storage',
          what: 'All entries, settings and credentials. Keys (API keys, sign-in data) are kept in the device keystore, not in the database.',
          to: 'Nobody. The data stays on this device (browser database or the app data folder).',
          when: 'Always. There is no account and no service run by the maintainer that receives app data.',
        },
        sync: {
          title: 'Sync (own server or home network)',
          what: 'Changes to your entries and settings (collection, entry id, field name, timestamp, value). With a passphrase the values are end-to-end encrypted; collection, id, field and timestamp stay readable for the server. Credentials, keys and local state are never transferred; only when you pair in the home network does the data key go once, encrypted, to the paired device.',
          to: 'The server whose address you enter and run yourself. Not a service run by the maintainer of Nemo. With home-network sync instead straight to your paired devices in the home network, always encrypted; for this the PC announces itself in the home network while you pair a device and as long as one is paired. Device drop and Remote, when you switch them on, go through the PC’s same home-network access (a separate session).',
          when: 'Only after you connect it under Sync & backup, or after pairing in the home network: at start, about every minute, and on changes.',
        },
        lan: {
          title: 'Device drop and Remote in the home network (optional)',
          what: 'Device drop: notes and links you send from one paired device to another; the cards stay on both devices for 30 days and are not synced, not backed up and not given to the AI. Remote: media, volume and lock commands and “screen off” from the phone; with their own grant mouse and keyboard input, starting programs from the list on the PC, and shutting down, restarting, sleep, hibernate or signing out (with a countdown on the PC). For this the PC shows the phone the volume, mute, playback, lock state, what is granted, the names in the program list and whether Nemo on the PC is busy. Input is never stored or logged.',
          to: 'Only your paired devices in the same home network, directly and encrypted. No server, no service run by the maintainer of Nemo.',
          when: 'Only when you switch on Device drop or Remote, grant the device on the PC and send or control something yourself. A paired phone without a grant only learns whether the PC can be controlled at all and whether Remote is on, granted or paused there. A mouse and keyboard grant reaches as far as your user account on the PC: the controlling device can do whatever you could do there by hand.',
        },
        push: {
          title: 'Web push reminders (optional)',
          what: 'Title, text and link of the reminders for the next two weeks, plus your browser push address. Encrypted when you use a passphrase.',
          to: 'Your sync server and, from there, your browser vendor’s push service (e.g. Google, Mozilla, Apple, Microsoft).',
          when: 'Only if you turn push reminders on.',
        },
        ics: {
          title: 'Calendar subscription (iCal address)',
          what: 'A request to the secret iCal address you enter. In the browser it goes through your sync server, in the Windows and Android apps directly. The fetched events are stored as entries (and synced if you use sync).',
          to: 'Your calendar provider; in the browser also your own sync server.',
          when: 'Only if you add a subscription; then about every 30 minutes.',
        },
        update: {
          title: 'Update check at GitHub',
          what: 'A plain request for the version file and, for an update, the download. No data from the app is sent; GitHub sees your IP address and the usual connection data.',
          to: 'GitHub (github.com, api.github.com). Windows and Android apps only; the web app updates itself.',
          when: 'At start and when you return to the app, at most once a day. Can be switched off under Updates → “Automatisch nach Updates suchen” (check for updates automatically). Updates are signed and verified.',
        },
        'ai-cloud': {
          title: 'AI provider (cloud)',
          what: 'Your question or sentence, today’s date and a short description of the fields of the active modules (names and types, no contents), plus your API key in the request header. Never your entries. In chat, the chat text goes to the provider, and app data only if you release it there after a preview with “Mit Daten senden” (send with data). Whatever you write in a question goes with it.',
          to: 'The provider you set up yourself (e.g. Anthropic, OpenAI, Google Gemini, Groq, OpenRouter, Mistral or a custom address). Free tiers may use inputs for training; this is shown on the provider’s card.',
          when: 'Only if you have set up a provider with a key and the AI cannot answer a request locally. Everything off: Settings → AI → “KI abschalten” (switch AI off). Ollama and the built-in model run locally. The Ollama search in the setup assistant only asks localhost:11434 on this computer, and only after a click.',
        },
        'ai-model': {
          title: 'Download of the built-in model (Windows)',
          what: 'A request for the model file, which you confirm first. No data from the app is sent. Afterwards the model runs entirely on the device.',
          to: 'Hugging Face (huggingface.co and its download servers).',
          when: 'Only after your confirmation under Settings → AI.',
        },
        google: {
          title: 'Google connection (Windows)',
          what: 'Sign-in to Google with your own OAuth application. Calendar (read only): events of the chosen calendars, from 60 days back to 400 days ahead. Email during import (bills, subscriptions, appointments, contracts): only when you click, sender, subject, date, unsubscribe header and preview line of matching mails. Email in the Mail module: sender, subject and preview of the mail list, the text of the mails you open, attachments when you save or forward them, and whether the last message is yours (on this device only). Mail texts you have read stay encrypted on this device: no sync, no cloud AI. “Load images” in a mail or the setting “Always load” fetches the image addresses the sender chose. Marking, archiving, moving to the bin and sending only once you switch on “Manage mail” or “Send mail”. Permissions: calendar.readonly and gmail.readonly, depending on your choice; gmail.modify and gmail.send if you want them.',
          to: 'Google (accounts.google.com, oauth2.googleapis.com, www.googleapis.com, gmail.googleapis.com); with “Load images” or “Always load” the sender’s image servers (they see your IP address). The maintainer of Nemo receives nothing.',
          when: 'Only after connecting. Calendar sync in the background about every 30 minutes. Mail: when you open the list; while the module’s tile is on the Overview, at most every 10 minutes; and, if you switch on “Notify about new mail”, at the interval you set. Disconnecting revokes access. The access token expires if your Google project is in “Testing” status (after 7 days): then use “Neu anmelden” (sign in again).',
        },
        spotify: {
          title: 'Spotify (optional, Windows)',
          what: 'Sign-in with your own Spotify app (client ID, no secret). After that the device asks Spotify what is playing (title, artist) and, on a click, sends pause, resume, previous or next. In the player (only on a click) it reads your playlists and saved songs, searches for the term you typed and starts tracks; the cover comes from Spotify’s image server (i.scdn.co). Title, artist, cover and search term stay on the device: no sync, no AI, no error reports.',
          to: 'Spotify (accounts.spotify.com, api.spotify.com; for covers the image servers i.scdn.co, mosaic.scdn.co and image-cdn-*.spotifycdn.com).',
          when: 'Only after connecting and only while the Overview is open and visible: at most every 30 seconds. Disconnecting under Connections → Spotify deletes the sign-in on this device; remove the app’s access in your Spotify account (Spotify offers no revoke by the app).',
        },
        supporter: {
          title: 'Supporter code and Ko-fi',
          what: 'In the app, nothing: the code is only checked on the device (offline). Whoever supports via Ko-fi gives Ko-fi their data; a small service run by the maintainer receives the notification from Ko-fi (among other things amount and email address), sends the code by email and stores only check values instead of plain text.',
          to: 'Ko-fi (payment), the maintainer’s service on Cloudflare Workers and the mail provider Resend. The app itself sends nothing.',
          when: 'Only if you support voluntarily via Ko-fi or click “Code erneut senden” (resend code). The code is synced with your settings if you use sync.',
        },
        currency: {
          title: 'Currency tool',
          what: 'A request for the euro exchange rates without any data from the app. The rates are cached on the device.',
          to: 'frankfurter.dev (public rates of the European Central Bank).',
          when: 'When you open the “Währung” (currency) tool.',
        },
        feeds: {
          title: 'Feeds: preview and feed lookup',
          what: 'A plain request for the address you enter or tap in the starter catalogue: as a feed (latest articles) and, for a website, the page itself to find its feed. No entries, no list of your feeds; the server sees your IP address. In the browser the request goes through your own sync server.',
          to: 'The website or feed server of the source (in the browser also your own server).',
          when: 'Only when you click “Preview” or a name in the catalogue, never in the background.',
        },
        weather: {
          title: 'Weather line (optional)',
          what: 'When you search for a place, the place name you typed; after that, the position of the chosen place rounded to about a kilometre (for the forecast of the next 7 days, plus air quality and pollen). No entries, no account or device data; open-meteo.com sees your IP address and the usual connection data.',
          to: 'open-meteo.com (geocoding and forecast; free, no key). Official warnings for a main place in Germany come from the Deutscher Wetterdienst (see “Official warnings”), the aurora forecast from NOAA SWPC without a place (see “Aurora forecast”).',
          when: 'Only when you choose a place: when you search and then about every 30 minutes while the Overview is open. Without a place nothing happens; can be switched off under Connections → Weather.',
        },
        'weather-warnings': {
          title: 'Weather: official warnings (Germany)',
          what: 'The position of your main place rounded to about a kilometre, to request the warnings in force there (event, level, onset, expiry). No entries, no account or device data; the Deutscher Wetterdienst sees your IP address and the usual connection data. Whether the place lies in Germany is decided on the device; for places outside and for further places nothing is requested.',
          to: 'Deutscher Wetterdienst, the German weather service (maps.dwd.de).',
          when: 'Only with a main place in Germany and the switch “Official warnings (Germany)” on (on by default): together with the forecast, about every 30 minutes while the weather page or the Overview is open. Can be switched off under Connections → Weather.',
        },
        'weather-aurora': {
          title: 'Weather: aurora forecast',
          what: 'A plain request for a general file (Kp index forecast for three days), the same for everyone. No place, no entries; NOAA sees your IP address. Whether an aurora is possible is calculated on the device.',
          to: 'NOAA Space Weather Prediction Center (services.swpc.noaa.gov).',
          when: 'At most every 3 hours, only while “Moon and sky events” is on and an aurora can be seen from your main place at all.',
        },
        'clock-weather': {
          title: 'Clock: weather at places (optional)',
          what: 'For every clock place with a position (from Nemo’s city list, no online place search, or given on import), that position rounded to about ten kilometres, to ask for the temperature and conditions right now. Not the name you give the place, no entries; open-meteo.com sees your IP address and the usual connection data. The values stay on this device.',
          to: 'open-meteo.com (forecast; free, no key).',
          when: 'Only when you switch on “Show weather at places” in the clock settings (off by default; with sync the switch applies to all your devices, each shows the notice once first) and the switch “Weather on the Overview” is on under Connections → Weather: at most once an hour per place, only while the clock page is open, never in the background.',
        },
        maps: {
          title: 'Maps & places (optional)',
          what: 'When you open the map, the map tiles of the shown area (zoom level and tile numbers, which reveal the area you look at); for the place search, the search term you typed (only once your own map knows nothing about it, or on “Online weitersuchen”); when you build your own map, the coordinates of every piece of the chosen area. Saved places and routes stay on the device and never go to the AI.',
          to: 'OpenStreetMap (tile.openstreetmap.org, nominatim.openstreetmap.org, for the own map overpass-api.de) or a service of your own that you enter in the settings; with a region file entered, its server (one range request per tile). The service sees your IP address.',
          when: 'Only when you open the “Karte” tab or submit a place search your own map cannot answer, never in the background. The Overview and the lists request nothing. Map apps (OpenStreetMap, Google Maps, Apple Maps) open in the browser only when you click. If you calculate a route on the map, start, destination, stops (coordinates) and the way of travel go to routing.openstreetmap.de; if you search bus and train, start, destination and the time go to api.transitous.org. If you build your own map, the coordinates of each piece go to overpass-api.de, only while the app is open. All of it on click only.',
        },
        browser: {
          title: 'Browser (optional)',
          what: 'The pages you open in the built-in browser: address, cookies and whatever else the page requests, as in any browser; for a search, the search term to the chosen search engine. Bookmarks and history stay on the device, never go to the AI and are not synced. The pages run separately from your Nemo data and cannot see it.',
          to: 'The servers of the pages you open and the search engine of your choice (default DuckDuckGo). They see your IP address.',
          when: 'Only when you switch on the “Browser” module and submit an address or a search term or follow a link. The tab preview (off, see “Link and tab previews”) fetches pages of open tabs itself. The blocker keeps known ad and tracker servers out (Windows only).',
        },
        breach: {
          title: 'Password leak check (optional)',
          what: 'For each password the first 5 characters of its SHA-1 hash (never the password, never user name, title or address). Nemo compares the answer, all known hash endings for those 5 characters, on the device; none of it is stored.',
          to: 'api.pwnedpasswords.com (Have I Been Pwned). The service sees your IP address.',
          when: 'Only when you switch on the comparison with known data leaks in the Passwords settings, and then only when you open “Check passwords”.',
        },
        previews: {
          title: 'Link and tab previews (optional)',
          what: 'The page behind a saved link or an open browser tab and the preview picture it names, without cookies and without login. Site name and short description are saved with the bookmark (and synced and backed up like it); the small picture stays on this device only; none of it goes to the AI. Tab previews are not stored.',
          to: 'The page’s server and the server of the preview picture; in the browser app through your own sync server. They see your IP address (or the server’s).',
          when: 'With “Load link previews” (off) on every save of a link. A single one on clicking “Fetch a preview from the page” (menu “⋯”) or when you save a shared link (box ticked in advance); in the browser app only with your own sync server. Tabs only with “Preview pictures for open tabs” (off): automatically for each open, non-private https tab while the tab overview is visible (Windows only).',
        },
        downloads: {
          title: 'Downloads (optional)',
          what: 'The address of every download you add, and the usual connection data. The file is only saved in the chosen folder; Nemo never opens or starts it. The list of downloads stays on the device and never goes to the AI.',
          to: 'The server you download from. It sees your IP address.',
          when: 'Only when you switch on the “Downloads” module and click “Download” or resume a paused download. Nothing starts by itself, not even after a restart.',
        },
        'bank-share': {
          title: 'Sharing a bank file (local only)',
          what: 'Nothing leaves the device. When you share a bank file (CSV, CAMT XML, OFX, QIF) from another app with Nemo, Nemo first checks its extension and size (at most 5 MB) and only then reads it. On Android a copy waits in the app’s private folder until you answer, then it is deleted; in the installed web app the service worker holds it briefly in memory. Nothing is booked before “Add them”.',
          to: 'No one. The file stays on the device.',
          when: 'Only when you choose “Share → Nemo” or “Open with → Nemo” yourself.',
        },
        'bank-folder': {
          title: 'Folder for bank exports (local only, PC)',
          what: 'Nothing leaves the device. Nemo looks into the one folder you chose, reads new bank files in it (read only, at most 5 MB) and shows them as an import line; nothing is booked before “Add them”. Nemo never moves or deletes a file there. Which files it has already seen (name, size, modified time) stays on the device and is never synced.',
          to: 'No one. The files stay in their folder.',
          when: 'Only when you choose a folder in the finance settings (off) and only while the app is running: at start, when the window comes to the front, and every minute. Files already in the folder when you choose it are not imported on their own.',
        },
        'payment-notes': {
          title: 'Payments from notifications (local only, Android)',
          what: 'Nothing leaves the device. For this, Android gives Nemo access to every notification from every app; Nemo reads only those of the apps you choose and keeps only the amount, the merchant and the day – while a suggestion waits, also which app it came from. The notification’s text is never stored. Suggestions stay on the device (at most 50, 14 days), are never synced, never backed up and never go to the AI. Only what you accept with “Record” is recorded. Nemo never dismisses a notification or replies to it.',
          to: 'No one. The values stay on the device.',
          when: 'Only when you switch it on in the finance settings (off) and allow the access in Android yourself; only for the apps you chose. Switching off deletes the waiting suggestions; to withdraw the access itself, use Android’s settings.',
        },
        torrent: {
          title: 'BitTorrent (optional)',
          what: 'While downloading and sharing: your IP address and the identifier (info hash) of the torrent towards other participants and the trackers named in the magnet link or torrent file; with DHT switched on also requests for participants in the DHT network. What you download you offer to others at the same time. The list of your torrents stays on the device and never goes to the AI.',
          to: 'Other participants (peers), the trackers from the magnet link or torrent file and DHT nodes (to start with dht.transmissionbt.com and dht.libtorrent.org). With "open port on the router" also your router on the local network (UPnP). All of them see your IP address.',
          when: 'Only when you switched the torrent part on and confirmed the notice. The engine starts when you then open the "Downloads" page; a saved torrent stays paused until you resume it. Sharing ends at the ratio or time you set. Your own public IP is only looked up on a click (api.ipify.org, see "ip").',
        },
        ip: {
          title: 'Show public IP (Windows)',
          what: 'A request for your public IP address. The result is only displayed.',
          to: 'api.ipify.org.',
          when: 'Only when you click, in the “Festplatte” (disk) module.',
        },
        links: {
          title: 'Links to the browser',
          what: 'When you open a link (e.g. a map search for a place, a WhatsApp text for a birthday, a bookmark), the app hands the address to your browser; the app itself loads nothing.',
          to: 'The target of the link, e.g. Google Maps or WhatsApp.',
          when: 'Only when you click.',
        },
      },
      licenses: {
        title: 'Legal: licences',
        app: 'Nemo is licensed under the MIT licence. The source code is public on GitHub.',
        appLicense: 'Read the licence text',
        groups: {
          npm: 'Web libraries (npm)',
          cargo: 'Libraries of the Windows and Android app (Cargo)',
          gradle: 'Android libraries (Gradle)',
          assets: 'Fonts and icons',
          models: 'AI models (downloaded only on request)',
        },
        count: (n: number) => `${n} entries`,
        loading: 'Loading …',
        failed: 'The list could not be loaded.',
        note: 'The list is generated from the lock files at build time and checked; an unknown or disallowed licence stops the build.',
      },
      notices: {
        ok: 'Understood',
        more: 'Read more: Settings → About Nemo → Legal.',
        'cloud-ai': {
          title: 'Your AI provider is about to receive a request',
          body: [
            'Nemo is now sending a request to the provider you set up. It contains your sentence, today’s date and the field names of the modules, never your entries. In chat the chat text goes along.',
            'The provider is a third party with its own privacy rules. Some free tiers use inputs for training. So do not write secrets into a question.',
          ],
        },
        'connector-google': {
          title: 'You are connecting a Google account',
          body: [
            'With your own Google application, Nemo reads, depending on your choice: calendar (calendar.readonly) and/or your emails including text and attachments (gmail.readonly). Sending and tidying up (gmail.send, gmail.modify) only if you switch on “Send mail” or “Manage mail”. The data goes from Google straight to this device, not to the maintainer of Nemo.',
            'Google processes the sign-in under its own rules. If your Google project is in “Testing” status, the sign-in expires after 7 days; “Sign in again” fixes that. Disconnecting revokes access.',
          ],
        },
        'connector-ics': {
          title: 'Your calendar subscription will be fetched regularly',
          body: [
            'Nemo fetches the iCal address about every 30 minutes. Such addresses are often secret links: only enter one if you trust the provider.',
            'In the browser the request goes through your own sync server. The events are stored as entries and synced too if you use sync.',
          ],
        },
        weather: {
          title: 'Your weather place will be requested',
          body: [
            'When you search, the place name goes to open-meteo.com; after that, about every 30 minutes, the position of your place rounded to about a kilometre, and for official warnings in Germany also to the Deutscher Wetterdienst. Never your entries.',
            'Without a chosen place nothing is requested. You can switch the line off or remove the place at any time.',
          ],
        },
        'clock-weather': {
          title: 'The clock asks for the weather at your places',
          body: [
            'For every place with a position (from Nemo’s city list or given on import), that position, rounded to about ten kilometres, goes to open-meteo.com, at most once an hour and only while the page is open. Never the names of your places, never your entries.',
            'Places without a position (such as a bare time zone) get no weather. You can switch it off any time in the clock settings.',
          ],
        },
        maps: {
          title: 'The map loads map tiles',
          body: [
            'When you open the map, Nemo loads the map tiles of the shown area from OpenStreetMap; for a place search the search term goes to its search service once your own map knows nothing about it. The service sees your IP address and the area you look at. Never your saved places.',
            'The list of your places and routes is purely local. You can change the services in the module settings.',
          ],
        },
        'maps-route': {
          title: 'The route is being calculated',
          body: [
            'For the calculation, start, destination, stops (as coordinates) and the way of travel go to the OpenStreetMap routing service (FOSSGIS). The service sees your IP address and where you want to go. Never your notes or names.',
            'It happens only on your click, never in the background. You can change the service in the module settings.',
          ],
        },
        'maps-transit': {
          title: 'The connections are being searched',
          body: [
            'For the search, start, destination (as coordinates) and the current time go to Transitous, an open timetable service. The service sees your IP address and where you want to go. Never your notes or names.',
            'It happens only on your click, never in the background. You can change the service in the module settings.',
          ],
        },
        'maps-build': {
          title: 'Your own map is being built',
          body: [
            'For every piece, the coordinates of the area go to the Overpass service of OpenStreetMap (overpass-api.de), which delivers the map data. The service sees your IP address and which area you build. Never your places, routes or notes.',
            'It happens only on your click and only while the app is open; afterwards the map lives on your device. The service is donated and meant for light use. You can change it in the module settings. If you entered your own region file there, the pieces come from that server instead of the Overpass service.',
          ],
        },
        'downloads-torrent': {
          title: 'BitTorrent: please read',
          body: [
            'Use BitTorrent only for legal content, for example Linux distributions, free software or your own files. Copyright infringement is a punishable offence and is met with cease-and-desist letters; that can be expensive.',
            'While you download you upload at the same time: other participants see your IP address. Nemo searches for nothing and recommends no sites; you enter magnet links and torrent files yourself.',
          ],
        },
        supporter: {
          title: 'Supporter area',
          body: [
            'Support is voluntary, nothing in Nemo depends on a payment. The code is only checked on this device.',
            'Payment runs through Ko-fi, a third party with its own privacy rules. The email with the code is sent by a small service run by the maintainer via Resend. If you use sync, the code travels with your settings to your server.',
          ],
        },
      },
      googleTesting:
        'If your Google project is in “Testing” status, the sign-in expires after 7 days, and only listed test users (at most 100) can sign in. Then “Abgelaufen” (expired) is shown here, and “Neu anmelden” (sign in again) is enough. In the long run, “In Produktion” (in production) status helps.',
      chat: {
        cloudHint:
          'Unless a local model answers, the text of this chat leaves the device and goes to your provider.',
        offHint: 'Should nothing leave the device at all?',
        offAction: 'Switch AI off …',
      },
      keywords: {
        imprint: ['Imprint', 'Legal notice', 'Contact', 'Provider', 'Address', 'Email', 'Legal'],
        privacy: [
          'Privacy',
          'Data flow',
          'Third party',
          'Google',
          'GitHub',
          'Ko-fi',
          'AI provider',
          'Legal',
        ],
      },
    },
  },
);
