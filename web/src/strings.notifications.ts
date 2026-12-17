import { localizeArea } from '@/core/i18n/area';
import type { Shape } from '@/core/i18n/shape';

/**
 * German source of the `notifications` texts that only pages loaded on demand read, so they stay off the start path. The parts the start needs (`summary`) stay in `t.notifications` (`strings.ts`).
 * English stays in the catalog part `i18n/locales/en/notifications.ts`.
 */
export const deNotifications = {
  title: 'Benachrichtigungen',
  intro:
    'Erinnerungen erscheinen als Benachrichtigung, solange die App geöffnet ist oder im Hintergrund läuft. Ohne Push kommt bei geschlossener App nichts; was in der Zwischenzeit fällig wurde, siehst du beim nächsten Öffnen in der Glocke. Mit Push (siehe unten) kommen sie auch dann.',
  introAndroid:
    'Auf Android plant die App Erinnerungen beim System ein, damit sie auch bei geschlossener App kommen. Das klappt, wenn Nemo Benachrichtigungen und „Wecker & Erinnerungen“ darf und der Akku nicht eingeschränkt ist (Einstellungen → Apps → Nemo).',
  introDesktop:
    'Erinnerungen erscheinen als Benachrichtigung, solange Nemo läuft, auch im Hintergrund oder im Infobereich. Ist die App beendet, kommen sie nicht; was in der Zwischenzeit fällig wurde, siehst du beim nächsten Start in der Glocke.',
  lockScreen: 'Inhalt auf dem Sperrbildschirm zeigen',
  channelHidden: 'Benachrichtigungen (Sperrbildschirm verborgen)',
  channelQuietHidden: 'Pause (Sperrbildschirm verborgen)',
  channelPopup: 'Erinnern um (Uhrzeit)',
  channelPopupHidden: 'Erinnern um (Sperrbildschirm verborgen)',
  channelLoud: 'Erinnern um, mit Vibration',
  channelLoudHidden: 'Erinnern um, mit Vibration (Sperrbildschirm verborgen)',
  lockScreenHint:
    'Aus (ab Android 8): Auf dem gesperrten Handy erscheinen Nemo-Benachrichtigungen nicht – sie klingen trotzdem (außer bei „Pause“ und im Spielmodus) und stehen nach dem Entsperren in der Benachrichtigungsleiste. An: Android zeigt sie so, wie du es für den Sperrbildschirm eingestellt hast. Gilt nur für dieses Gerät.',
  enable: 'Benachrichtigungen aktivieren',
  granted: 'Aktiviert',
  denied: 'Blockiert – bitte in den Browser-Einstellungen für diese Seite erlauben.',
  default: 'Noch nicht aktiviert',
  unsupported: 'Wird von diesem Browser nicht unterstützt.',
  test: 'Testbenachrichtigung senden',
  testBody: 'Es funktioniert.',
  push: {
    title: 'Push bei geschlossener App',
    intro:
      'Optional: Dein Sync-Server schickt Erinnerungen per Web Push, auch wenn die App geschlossen ist. Dafür lädt die App die anstehenden Benachrichtigungen der nächsten zwei Wochen (Titel und Text) zu deinem Server hoch – mit Ende-zu-Ende-Verschlüsselung nur verschlüsselt.',
    state: {
      unsupported: 'Dieser Browser unterstützt kein Web Push.',
      'needs-sync':
        'Push braucht die Verbindung zu deinem Sync-Server (Einstellungen → Sync & Backup).',
      denied: 'Benachrichtigungen sind blockiert – bitte in den Browser-Einstellungen erlauben.',
      off: 'Aus',
      on: 'Aktiv auf diesem Gerät',
    } as Record<string, string>,
    enable: 'Push aktivieren',
    disable: 'Push deaktivieren',
    test: 'Test über den Server senden',
    testSent: 'Gesendet – die Benachrichtigung sollte gleich erscheinen.',
    testFailed: 'Der Server konnte nicht senden (Push-Dienst nicht erreichbar?).',
    errors: {
      unauthorized: 'Das Token des Sync-Servers wurde abgelehnt.',
      network: 'Der Sync-Server ist nicht erreichbar.',
      server: 'Der Sync-Server hat einen Fehler gemeldet (ist er auf dem neuesten Stand?).',
      'subscribe-failed':
        'Das Abonnement konnte nicht angelegt werden. Push braucht HTTPS und einen Browser mit Push-Dienst.',
      denied: 'Benachrichtigungen wurden nicht erlaubt.',
      unsupported: 'Dieser Browser unterstützt kein Web Push.',
      'needs-sync': 'Bitte zuerst mit dem Sync-Server verbinden.',
    } as Record<string, string>,
  },
} as const;

/** Shape of these texts in every language. */
export type NotificationsStrings = Shape<typeof deNotifications>;

/** `notifications` page texts in the current language (catalog part `notifications`, then German). */
export const tNotifications: typeof deNotifications = localizeArea(
  deNotifications,
  'notifications',
);
