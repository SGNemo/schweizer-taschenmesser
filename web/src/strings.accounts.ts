import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `accounts` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`meta`, `setupStep`) stay in `t.accounts` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/accounts.ts`.
 */
export const deAccounts = {
  pickEntry: 'Zugang auswählen',
  addFirst: 'Ersten Zugang eintragen',
  detail: 'Details',
  title: 'Passwörter',
  setup: {
    title: 'Tresor einrichten',
    intro:
      'Deine Zugangsdaten werden mit einem Master-Passwort verschlüsselt (Argon2id, AES-256). Das Master-Passwort und die Schlüssel verlassen dieses Gerät nie; Sync und Backup enthalten nur verschlüsselte Daten.',
    warning:
      'Das Master-Passwort kann nicht zurückgesetzt werden. Wenn du es vergisst, sind die Daten unwiederbringlich verloren.',
    password: 'Master-Passwort',
    confirm: 'Master-Passwort wiederholen',
    create: 'Tresor erstellen',
    creating: 'Schlüssel wird berechnet …',
    mismatch: 'Die Passwörter stimmen nicht überein.',
    weakNotice:
      'Dieses Passwort lässt sich in kurzer Zeit erraten. Du kannst es trotzdem nehmen – oder einen Vorschlag aus mehreren Wörtern: leichter zu merken, schwerer zu knacken.',
    suggest: 'Mehrwort-Vorschlag',
    suggested: (phrase: string) =>
      `Dein Vorschlag: ${phrase}. Er steht schon in beiden Feldern. Notiere ihn dir, bevor du weitermachst.`,
    weakAck: 'Ich nehme das schwache Passwort trotzdem',
    weakNeedAck: 'Bestätige oben, dass du das schwache Passwort trotzdem nehmen willst.',
    tooShort: (n: number) => `Mindestens ${n} Zeichen.`,
    exists: 'Es gibt bereits einen Tresor (z. B. von einem anderen Gerät).',
  },
  lock: {
    title: 'Tresor gesperrt',
    intro: 'Gib dein Master-Passwort ein, um deine Zugangsdaten zu sehen.',
    password: 'Master-Passwort',
    unlock: 'Entsperren',
    unlocking: 'Wird entsperrt …',
    wrong: 'Falsches Master-Passwort.',
    throttled: (seconds: number) => `Zu viele Versuche. Bitte in ${seconds} s erneut versuchen.`,
    corrupt: 'Der Tresor lässt sich nicht lesen (beschädigt oder unbekanntes Format).',
    lockNow: 'Sperren',
    locked: 'Tresor gesperrt.',
  },
  /** „Master-Passwort vergessen?“: the vault is deleted with every entry; there is no way around the password. */
  reset: {
    forgot: 'Master-Passwort vergessen?',
    open: 'Tresor zurücksetzen',
    title: 'Tresor zurücksetzen?',
    noWayBack:
      'Ohne Master-Passwort kann niemand deine Einträge öffnen – auch Nemo nicht. Es gibt keinen anderen Weg zurück.',
    entries: (n: number) =>
      n === 0
        ? 'Der Tresor ist leer. Er wird gelöscht, auf diesem Gerät und auf allen Geräten, die mit ihm synchronisieren.'
        : `${n === 1 ? 'Dein Eintrag wird' : `Alle ${n} Einträge werden`} gelöscht, auf diesem Gerät und auf allen Geräten, die mit ihm synchronisieren. Das lässt sich nicht rückgängig machen.`,
    biometric:
      'Das Entsperren per Fingerabdruck oder Windows Hello wird auf diesem Gerät ausgeschaltet.',
    next: 'Danach legst du einen neuen Tresor mit neuem Master-Passwort an. Fällt dir das Passwort doch noch ein, brich hier ab.',
    confirm: 'Tresor löschen',
    done: 'Tresor gelöscht. Lege jetzt ein neues Master-Passwort fest.',
  },
  add: 'Zugang eintragen',
  edit: 'Zugang bearbeiten',
  head: {
    locked: 'Gesperrt',
    unlocked: 'Entsperrt',
    autoLock: (min: number) =>
      min <= 0
        ? 'Sperrt automatisch in unter einer Minute'
        : `Sperrt automatisch in etwa ${min} Min.`,
    bridgeOn: 'Browser-Erweiterung: an',
  },
  groups: { label: 'Gruppen', all: 'Alle', favorites: 'Favoriten' },
  audit: {
    open: 'Passwörter prüfen',
    title: 'Passwörter prüfen',
    intro:
      'Alles wird nur hier auf diesem Gerät gerechnet. Es werden keine Passwörter angezeigt, gesendet oder gespeichert.',
    running: (done: number, total: number) => `Prüfe ${done} von ${total} …`,
    nothing: 'Nichts aufgefallen. Gut so.',
    weak: (n: number) => `Schwach (${n})`,
    reused: (n: number) => `Mehrfach verwendet (${n})`,
    old: (n: number) => `Älter als ein Jahr (${n})`,
    unavailable:
      'Die Stärkeprüfung braucht einmal Internet, um ihre Wörterbücher zu laden. Wiederverwendung und Alter wurden trotzdem geprüft.',
    openEntry: 'Öffnen',
    breached: (n: number) => `In einem bekannten Datenleck gefunden (${n})`,
    breachHint:
      'Diese Passwörter tauchen in öffentlich bekannten Datenlecks auf. Es lohnt sich, sie bei Gelegenheit zu ersetzen.',
    breachUnavailable:
      'Der Abgleich mit bekannten Datenlecks ist gerade nicht verfügbar. Alles andere wurde trotzdem geprüft.',
    breachChecking: 'Gleiche mit bekannten Datenlecks ab …',
    breachNote:
      'Abgleich mit bekannten Datenlecks ist an: Pro Passwort verlassen nur die ersten 5 Zeichen eines Hashes das Gerät.',
  },
  emergency: {
    open: 'Notfallblatt',
    title: 'Notfallblatt',
    intro:
      'Ein Blatt mit den Schritten für den Notfall. Es enthält keine Passwörter. Drucke es aus und bewahre es getrennt vom Gerät auf.',
    heading: 'Notfallblatt: Passwort-Tresor',
    entries: (n: number) => `Einträge im Tresor: ${n}`,
    date: (d: string) => `Stand: ${d}`,
    steps: [
      'Lege regelmäßig ein verschlüsseltes Backup an (Werkzeuge → Backup) und bewahre die Datei an einem zweiten Ort auf.',
      'Das Master-Passwort steht nicht in diesem Blatt und kann nicht zurückgesetzt werden. Hinterlege es getrennt, z. B. bei einer Vertrauensperson.',
      'Neues Gerät: App installieren, Tresor mit dem Backup wiederherstellen, mit dem Master-Passwort entsperren.',
      'Ist das Master-Passwort verloren, sind die Daten nicht mehr lesbar.',
    ],
    save: 'Als Datei speichern',
    file: 'notfallblatt-tresor.html',
    saved: 'Notfallblatt gespeichert.',
    backup: 'Zum Backup',
  },
  search: 'Passwörter durchsuchen',
  empty: 'Noch keine Zugänge.',
  emptyFiltered: 'Nichts gefunden.',
  undecryptable: (n: number) =>
    n === 1
      ? '1 Eintrag lässt sich mit diesem Tresor nicht entschlüsseln (z. B. von einem zweiten, parallel angelegten Tresor).'
      : `${n} Einträge lassen sich mit diesem Tresor nicht entschlüsseln (z. B. von einem zweiten, parallel angelegten Tresor).`,
  removeBroken: 'Unlesbare Einträge löschen',
  fields: {
    title: 'Name',
    username: 'Benutzername',
    password: 'Passwort',
    url: 'Website',
    notes: 'Notizen',
    tags: 'Ordner / Tags',
    tagsHint: 'Mit Komma trennen.',
    favorite: 'Favorit',
    totp: 'Einmalcode (TOTP)',
    totpHint: 'Geheimer Schlüssel (Base32) oder otpauth://-Link.',
    totpInvalid: 'Kein gültiger TOTP-Schlüssel.',
  },
  copy: 'Kopieren',
  copyUser: 'Benutzername kopieren',
  copyPassword: 'Passwort kopieren',
  copyCode: 'Code kopieren',
  shortcutsHint: 'Tasten: U Benutzername, P Passwort, T Code, O Website öffnen.',
  show: 'Anzeigen',
  hide: 'Verbergen',
  openSite: 'Website öffnen',
  codeExpires: (s: number) => `noch ${s} s`,
  generator: {
    title: 'Passwort-Generator',
    open: 'Generator',
    use: 'Übernehmen',
    regenerate: 'Neu erzeugen',
    mode: 'Art',
    password: 'Zeichen',
    passphrase: 'Wörter',
    length: 'Länge',
    lower: 'Kleinbuchstaben',
    upper: 'Großbuchstaben',
    digits: 'Ziffern',
    symbols: 'Sonderzeichen',
    ambiguous: 'Ähnliche Zeichen vermeiden (Il1O0)',
    words: 'Anzahl Wörter',
    separator: 'Trennzeichen',
    capitalize: 'Großgeschrieben',
    number: 'Zahl anhängen',
    bits: (n: number) => `≈ ${Math.round(n)} Bit Entropie`,
    needOne: 'Mindestens eine Zeichenart wählen.',
    newPassword: 'Neues Passwort',
    copyOnly: 'Nur kopieren',
    saveAsAccount: 'Als Account speichern',
    history: 'Zuletzt erzeugt',
    historyHint: 'Nur im Arbeitsspeicher – beim Sperren weg.',
  },
  strength: {
    label: 'Stärke',
    levels: ['Sehr schwach', 'Schwach', 'Mittel', 'Stark', 'Sehr stark'] as string[],
    crack: (time: string) => `Offline-Knackzeit ca. ${time}`,
    warnings: {
      straightRow: 'Gerade Tastaturreihen sind leicht zu erraten.',
      keyPattern: 'Kurze Tastaturmuster sind leicht zu erraten.',
      simpleRepeat: 'Wiederholte Zeichen wie „aaa“ sind leicht zu erraten.',
      extendedRepeat: 'Wiederholte Muster wie „abcabcabc“ sind leicht zu erraten.',
      sequences: 'Übliche Zeichenfolgen wie „abc“ sind leicht zu erraten.',
      recentYears: 'Aktuelle Jahreszahlen sind leicht zu erraten.',
      dates: 'Datumsangaben sind leicht zu erraten.',
      topTen: 'Dieses Passwort wird sehr oft benutzt.',
      topHundred: 'Dieses Passwort wird häufig benutzt.',
      common: 'Dieses Passwort ist weit verbreitet.',
      similarToCommon: 'Dieses Passwort ähnelt einem weit verbreiteten.',
      wordByItself: 'Einzelne Wörter sind leicht zu erraten.',
      namesByThemselves: 'Einzelne Namen sind leicht zu erraten.',
      commonNames: 'Häufige Namen und Nachnamen sind leicht zu erraten.',
      userInputs: 'Persönliche Angaben oder Seitennamen gehören nicht ins Passwort.',
      pwned: 'Dieses Passwort stand in einem Datenleck im Internet.',
    } as Record<string, string>,
    lessThanSecond: 'weniger als eine Sekunde',
    centuries: 'Jahrhunderte',
  },
  biometric: {
    title: 'Biometrisches Entsperren',
    unlock: 'Mit Biometrie entsperren',
    promptTitle: 'Tresor entsperren',
    promptSubtitle: 'Bestätige mit Fingerabdruck, Gesicht oder Windows Hello.',
    enable: 'Biometrisches Entsperren aktivieren',
    disable: 'Biometrisches Entsperren deaktivieren',
    enabledNote:
      'Aktiv: Der Tresor lässt sich mit Biometrie entsperren. Das Master-Passwort bleibt jederzeit möglich.',
    enterPassword: 'Master-Passwort zur Bestätigung',
    enabled: 'Biometrisches Entsperren ist aktiv.',
    disabled: 'Biometrisches Entsperren ist aus.',
    cancelled: 'Abgebrochen.',
    invalid:
      'Biometrisches Entsperren ist nicht mehr gültig (z. B. wurden Fingerabdrücke geändert). Bitte mit dem Master-Passwort entsperren und neu aktivieren.',
    unavailable:
      'Nicht verfügbar: Dafür braucht es die installierte App (Windows Hello oder Fingerabdruck/Gesicht auf Android) mit eingerichteter Biometrie.',
    windowsNote:
      'Unter Windows fragt Windows Hello vor dem Öffnen nach; das schützt vor fremden Personen am entsperrten PC, ersetzt aber nicht das Master-Passwort.',
  },
  tools: {
    open: 'Import, Export & Sicherheit',
    title: 'Import, Export & Sicherheit',
    import: 'Importieren',
    export: 'Exportieren',
    csvImport: 'CSV importieren (Bitwarden, KeePass, 1Password)',
    csvExport: 'Als Bitwarden-CSV exportieren (Klartext!)',
    csvWarning:
      'Die CSV-Datei enthält alle Passwörter unverschlüsselt. Bewahre sie nur so kurz wie nötig auf und lösche sie danach sicher.',
    csvConfirm: 'Ich verstehe: Passwörter werden unverschlüsselt gespeichert.',
    backupExport: 'Verschlüsseltes Backup exportieren',
    backupImport: 'Verschlüsseltes Backup importieren',
    backupPassword: 'Passwort für das Backup',
    backupPasswordHint:
      'Unabhängig vom Master-Passwort. Ohne dieses Passwort lässt sich die Datei nicht öffnen.',
    backupPasswordImport: 'Passwort des Backups',
    importDone: (added: number, duplicates: number, skipped: number) =>
      `${added} importiert${duplicates ? `, ${duplicates} bereits vorhanden` : ''}${skipped ? `, ${skipped} übersprungen (nicht unterstützter Typ)` : ''}.`,
    importFailedCsv:
      'Diese CSV-Datei kenne ich nicht (erwartet: Bitwarden, KeePass oder 1Password).',
    importFailedBackup:
      'Backup konnte nicht geöffnet werden (falsches Passwort oder beschädigte Datei).',
    exported: 'Export gespeichert.',
    changePassword: 'Master-Passwort ändern',
    oldPassword: 'Aktuelles Master-Passwort',
    newPassword: 'Neues Master-Passwort',
    passwordChanged: 'Master-Passwort geändert.',
    passwordNotChanged:
      'Der Tresor wurde gesperrt, bevor das neue Passwort gespeichert war. Es gilt weiter dein bisheriges Passwort.',
    working: 'Wird berechnet …',
  },
  bridge: {
    open: 'Browser-Erweiterung',
    title: 'Browser-Erweiterung verbinden',
    intro:
      'Die Erweiterung für Brave (und andere Chromium-Browser) legt neue Zugänge in diesem Tresor an und füllt Logins aus. Sie hat keinen eigenen Tresor und speichert nichts. Ohne diese App und ohne entsperrten Tresor tut sie nichts.',
    enable: 'Verbindung zur Browser-Erweiterung aktivieren',
    enableHint:
      'Trägt die App bei Brave, Chrome, Edge und Chromium als Gegenstelle ein (nur für dein Windows-Konto, ohne Administratorrechte).',
    extensionId: 'Erwartete Erweiterungs-ID',
    status: 'Status',
    statusOff: 'Aus – nichts lauscht, nichts ist eingetragen.',
    statusOn: 'Bereit. Die Erweiterung kann sich jetzt verbinden.',
    browsers: 'Eingetragen für',
    registered: 'ja',
    notRegistered: 'nein',
    stale:
      'Der eingetragene Pfad passt nicht mehr zu dieser App (z. B. Ordner verschoben). Neu eintragen behebt das.',
    reregister: 'Neu eintragen',
    reregistered: 'Neu eingetragen.',
    paired: 'Bestätigte Erweiterungen',
    pairedNone: 'Noch keine Erweiterung bestätigt.',
    disconnect: 'Trennen',
    pairingTitle: 'Erweiterung verbinden?',
    pairingText: (id: string) =>
      `Eine Browser-Erweiterung mit der ID ${id} möchte auf diesen Tresor zugreifen. Verbinde nur, wenn der Code unten auch im Popup der Erweiterung steht.`,
    pairingCode: 'Code',
    pairingConfirm: 'Verbinden',
    pairingDecline: 'Ablehnen',
    pairingToast: 'Eine Browser-Erweiterung möchte sich verbinden.',
    connected: 'Erweiterung verbunden.',
    errors: {
      'register-failed': 'Die App konnte sich nicht bei den Browsern eintragen.',
      'channel-taken':
        'Die Verbindung ist belegt – von einem anderen Programm oder einem zweiten Nemo (z. B. der Dev-Preview). Schließe es und schalte die Verbindung erneut ein; hilft das nicht, melde andere Windows-Konten ab oder starte den PC neu.',
      failed:
        'Die Verbindung konnte nicht gestartet werden. Versuche es erneut; hilft das nicht, starte Nemo neu.',
    },
    startErrors: {
      'channel-taken':
        'Die Verbindung zur Browser-Erweiterung ist belegt – von einem anderen Programm oder einem zweiten Nemo (z. B. der Dev-Preview). Schließe es und schalte die Verbindung hier aus und wieder ein; hilft das nicht, melde andere Windows-Konten ab oder starte den PC neu.',
      failed:
        'Die Verbindung zur Browser-Erweiterung konnte nicht gestartet werden. Schalte sie hier aus und wieder ein.',
    },
  },
} as const;

/** Shape of these texts in every language. */
export type AccountsStrings = Shape<typeof deAccounts>;

/** `accounts` page texts in the current language (catalog part `accounts`, then German). */
export const tAccounts: typeof deAccounts = localizeArea(deAccounts, 'accounts');
