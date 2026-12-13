import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `sync` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`defaultDeviceName`, `badge`, `state`, `pending`) stay in `t.sync` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/sync.ts`.
 */
export const deSync = {
  title: 'Synchronisation',
  intro:
    'Optional: gleiche deine Daten über deinen eigenen Sync-Server ab (im Heimnetz oder über ein privates Netzwerk wie Tailscale). Ohne Server bleibt alles lokal auf diesem Gerät.',
  serverUrl: 'Server-Adresse',
  serverUrlHint: 'z. B. https://mein-pc.tailnet.ts.net',
  httpWarning:
    'Mit „http://“ geht das Token unverschlüsselt über das Netz. Nutze https:// (z. B. Tailscale) – nur für diesen Rechner (localhost) ist http in Ordnung.',
  token: 'Zugangstoken',
  deviceName: 'Gerätename',
  deviceNameHint: 'So erscheint dieses Gerät in der Geräteliste.',
  deviceNames: { desktop: 'Windows-App', android: 'Android-Handy', web: 'Browser' } as Record<
    string,
    string
  >,
  encrypt: 'Ende-zu-Ende-Verschlüsselung',
  encryptHint:
    'Werte werden auf dem Gerät verschlüsselt, der Server sieht nur verschlüsselte Daten. Nur auf einem leeren Server möglich.',
  plainWarning:
    'Ohne Ende-zu-Ende-Verschlüsselung liegen deine Daten auf dem Server im Klartext. Nutze sie, wenn der Server nicht nur dir gehört oder nicht verschlüsselt gespeichert wird.',
  passphrase: 'Passwortsatz (mehrere Wörter)',
  passphraseHint:
    'Mindestens 12 Zeichen, am besten mehrere Wörter. Ohne den Passwortsatz sind die Daten nicht wiederherstellbar.',
  passphraseJoinHint: 'Nur nötig, wenn der Server verschlüsselt ist.',
  connect: 'Verbinden',
  connecting: 'Verbinde …',
  connected: (host: string) => `Verbunden mit ${host}`,
  encryptedBadge: 'Verschlüsselt',
  plainBadge: 'Unverschlüsselt',
  lastSync: 'Zuletzt abgeglichen',
  never: 'noch nicht',
  syncNow: 'Jetzt synchronisieren',
  disconnect: 'Trennen',
  signOut: 'Dieses Gerät abmelden',
  signOutHint:
    'Sperrt das Token dieses Geräts auf dem Server und trennt es. Deine lokalen Daten bleiben erhalten.',
  signOutTokenMissing:
    'Abmelden ist gerade nicht möglich: Das Server-Token fehlt auf diesem Gerät. Verbinde es neu (Feld „Zugangstoken“) oder sperre es von einem anderen Gerät aus.',
  signOutFailed: 'Abmelden hat nicht geklappt. Versuche es erneut.',
  disconnectHint: 'Deine lokalen Daten bleiben erhalten; der Server wird nicht verändert.',
  detailsTitle: 'Status',
  lastResult: (applied: number, pushed: number) =>
    applied === 0 && pushed === 0
      ? 'Zuletzt: alles aktuell, nichts Neues'
      : `Zuletzt: ${applied === 1 ? '1 Änderung' : `${applied} Änderungen`} übernommen, ${pushed} gesendet`,
  rejected: (n: number) =>
    n === 1
      ? '1 empfangene Änderung konnte nicht entschlüsselt werden und wurde übersprungen.'
      : `${n} empfangene Änderungen konnten nicht entschlüsselt werden und wurden übersprungen.`,
  quarantined: (n: number) =>
    n === 1
      ? '1 Eintrag bleibt vorerst nur auf diesem Gerät, meist weil er zu groß ist; alles andere wird synchronisiert. Wird er kleiner (z. B. ohne großes Bild), wird er gesendet.'
      : `${n} Einträge bleiben vorerst nur auf diesem Gerät, meist weil sie zu groß sind; alles andere wird synchronisiert. Wird einer kleiner (z. B. ohne großes Bild), wird er gesendet.`,
  failuresInRow: (n: number) => (n === 1 ? '1 Fehlversuch' : `${n} Fehlversuche in Folge`),
  serverSize: 'Daten auf dem Server',
  serverSizeValue: (records: number, size: string) =>
    `${records === 1 ? '1 Eintrag' : `${records} Einträge`}, ${size}`,
  devicesTitle: 'Geräte',
  devicesIntro:
    'Alle Geräte, die mit diesem Server synchronisieren. Ein gesperrtes Gerät kann nicht mehr synchronisieren; seine bereits gesendeten Daten bleiben erhalten.',
  devicesUnsupported:
    'Dieser Server kennt keine Geräteverwaltung (ältere Version). Aktualisiere den Server, um Geräte zu sperren.',
  deviceThis: 'dieses Gerät',
  deviceLastSeen: (when: string) => `Zuletzt aktiv: ${when}`,
  deviceNever: 'noch nie',
  deviceRevoked: (when: string) => `Gesperrt am ${when}`,
  deviceStale: (days: number) =>
    `Seit ${days} Tagen nicht aktiv. Sperre es, wenn du es nicht mehr nutzt: Sehr alte Geräte können gelöschte Einträge zurückbringen.`,
  deviceLock: 'Sperren',
  deviceLockTitle: (name: string) => `„${name}“ sperren?`,
  deviceLockText:
    'Das Gerät kann danach nicht mehr synchronisieren. Bereits gesendete Daten bleiben auf dem Server. Zum erneuten Verbinden braucht das Gerät das Server-Token.',
  deviceLocked: 'Gerät gesperrt.',
  deviceLockFailed: 'Das Gerät konnte nicht gesperrt werden.',
  deviceRestore: 'Wieder zulassen',
  deviceRestoreTitle: (name: string) => `„${name}“ wieder zulassen?`,
  deviceRestoreText:
    'Das Gerät kann danach wieder synchronisieren, mit seinem bisherigen Zugang. Lass es nur wieder zu, wenn du es selbst in der Hand hast. Dafür brauchst du das Server-Token; es wird nicht gespeichert.',
  deviceRestoreToken: 'Server-Token',
  deviceRestored: 'Gerät wieder zugelassen.',
  deviceRestoreWrongToken:
    'Das ist nicht das Server-Token. Nur das Server-Token kann ein Gerät wieder zulassen.',
  deviceRestoreUnsupported:
    'Dieser Server kann gesperrte Geräte nicht wieder zulassen. Aktualisiere den Server.',
  deviceRestoreFailed: 'Das Gerät konnte nicht wieder zugelassen werden.',
  deviceId: (id: string) => `Geräte-ID: ${id}`,
  rotateToken: 'Token dieses Geräts erneuern',
  rotated: 'Token erneuert.',
  renewTitle: 'Verschlüsselung erneuern',
  renewIntro:
    'Dein Server kann eine stärkere Verschlüsselung: Jeder Wert wird zusätzlich an seine Änderungszeit gebunden, so lassen sich ältere Werte nicht unbemerkt wieder einspielen. Dein Passwortsatz bleibt gleich.',
  renew: 'Verschlüsselung erneuern',
  renewDialogTitle: 'Verschlüsselung erneuern?',
  renewDialogText:
    'Die App gleicht einmal ab, leert dann den Server und lädt alles neu verschlüsselt hoch – deine Daten auf diesem Gerät bleiben erhalten. Die anderen Geräte bleiben verbunden und folgen von selbst, sobald sie die aktuelle App-Version haben – ältere Versionen melden bis dahin einen Serverfehler.',
  renewToken: 'Server-Token',
  renewTokenHint:
    'Das Token aus der Einrichtung deines Sync-Servers. Nur damit lässt sich der Server leeren; es wird nicht gespeichert.',
  renewConfirm: 'Erneuern',
  renewBusy: 'Wird erneuert … das kann etwas dauern.',
  renewDone: 'Verschlüsselung erneuert.',
  renewDoneLater:
    'Verschlüsselung erneuert. Das Hochladen geht weiter, sobald der Server erreichbar ist.',
  renewFailed: {
    'wrong-token': 'Das ist nicht das Server-Token. Nur das Server-Token kann den Server leeren.',
    unsupported: 'Dieser Server kann das noch nicht. Aktualisiere den Server.',
    'sync-failed':
      'Der Abgleich vorher hat nicht ganz geklappt. Es wurde nichts geändert – versuch es später noch einmal.',
    'wrong-key':
      'Der Schlüssel dieses Geräts passt nicht zum Server. Es wurde nichts geändert – verbinde dieses Gerät neu.',
    failed: 'Das hat nicht geklappt. Versuch es noch einmal.',
  } as Record<string, string>,
  conflictsTitle: 'Konflikte',
  conflictsIntro:
    'Wenn zwei Geräte dasselbe Feld gleichzeitig geändert haben, gewinnt die neuere Änderung. Der überschriebene Wert steht hier und lässt sich wiederherstellen.',
  conflictsNone: 'Keine offenen Konflikte.',
  conflictKept: {
    remote: 'Die Änderung eines anderen Geräts hat deine überschrieben.',
    local: 'Deine Änderung hat die eines anderen Geräts überschrieben.',
  } as Record<string, string>,
  conflictLost: 'Überschrieben',
  conflictNow: 'Jetzt gilt',
  conflictEmpty: '(leer)',
  conflictDeleted: '(gelöscht)',
  conflictTooLarge: 'Wert zu groß zum Aufbewahren',
  conflictRestore: 'Wiederherstellen',
  conflictDismiss: 'Verwerfen',
  conflictDismissAll: 'Alle verwerfen',
  conflictRestored: 'Wert wiederhergestellt.',
  conflictOutcome: {
    'already-current': 'Der Wert gilt bereits.',
    'record-gone': 'Der Eintrag existiert nicht mehr.',
    'not-restorable': 'Dieser Wert lässt sich nicht wiederherstellen.',
  } as Record<string, string>,
  errors: {
    network: 'Server nicht erreichbar.',
    blocked:
      'Nemo darf diese Adresse nicht erreichen, weil du die Frage dazu abgelehnt hast. Beim nächsten Start fragt Nemo noch einmal.',
    revoked:
      'Dieses Gerät wurde gesperrt. Trenne es und verbinde es neu, wenn du es wieder zulassen willst.',
    'rate-limited': 'Zu viele Anfragen oder Fehlversuche – es wird automatisch erneut versucht.',
    unauthorized:
      'Der Server hat das Token abgelehnt. Trenne die Verbindung und verbinde das Gerät neu mit dem aktuellen Server-Token (Feld „Zugangstoken“).',
    'token-missing':
      'Das Server-Token ist auf diesem Gerät gerade nicht verfügbar. Falls das so bleibt, trenne die Verbindung und verbinde das Gerät neu mit dem Server-Token (Feld „Zugangstoken“).',
    server: 'Der Server hat einen Fehler gemeldet.',
    clock: 'Die Uhr dieses Geräts geht mehr als eine Stunde vor. Bitte Datum und Uhrzeit prüfen.',
    refused:
      'Die Änderungen dieses Geräts werden nicht angenommen. Bring Nemo auf allen Geräten und einen eigenen Sync-Server auf den neuesten Stand.',
    decrypt:
      'Entschlüsselung fehlgeschlagen – stimmt der Passwortsatz? Wenn ja, verbinde dieses Gerät neu.',
    'no-key':
      'Die Daten auf dem Server sind verschlüsselt. Bitte trennen und neu mit dem Passwortsatz verbinden.',
    unsupported: 'Nicht unterstützt.',
    unknown: 'Unbekannter Fehler.',
  } as Record<string, string>,
  failures: {
    'invalid-url': 'Bitte eine gültige Adresse mit http:// oder https:// eingeben.',
    unreachable:
      'Server nicht erreichbar. Wird die App per HTTPS geöffnet, muss auch der Server per HTTPS erreichbar sein (z. B. mit „tailscale serve“).',
    blocked:
      'Nemo darf diese Adresse nicht erreichen, weil du die Frage dazu abgelehnt hast. Beim nächsten Start fragt Nemo noch einmal.',
    unauthorized: 'Das Token wurde abgelehnt.',
    'passphrase-required': 'Dieser Server ist verschlüsselt. Bitte den Passwortsatz eingeben.',
    'passphrase-too-short': 'Der Passwortsatz braucht mindestens 12 Zeichen.',
    'wrong-passphrase': 'Falscher Passwortsatz.',
    'server-has-plain-data':
      'Auf dem Server liegen bereits unverschlüsselte Daten. Verschlüsselung ist nur auf einem leeren Server möglich.',
    revoked: 'Dieses Gerät ist auf dem Server gesperrt.',
    'rate-limited': 'Zu viele Fehlversuche. Bitte in einer Minute erneut versuchen.',
    'vault-outdated':
      'Der Server nutzt noch das alte Verschlüsselungsformat. Setze den Server zurück, um es neu aufzubauen.',
    'server-error': 'Der Server hat einen Fehler gemeldet.',
  } as Record<string, string>,
  resetServer: 'Server zurücksetzen und verschlüsselt neu aufbauen',
  resetTitle: 'Server zurücksetzen?',
  resetText:
    'Alle Daten auf dem Server werden gelöscht. Deine lokalen Daten bleiben erhalten und werden erneut hochgeladen; andere Geräte laden ihre Daten beim nächsten Sync ebenfalls wieder hoch.',
  resetConfirm: 'Zurücksetzen',
} as const;

/** Shape of these texts in every language. */
export type SyncStrings = Shape<typeof deSync>;

/** `sync` page texts in the current language (catalog part `sync`, then German). */
export const tSync: typeof deSync = localizeArea(deSync, 'sync');
