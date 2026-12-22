import type { Strings } from '@/strings';
import type { NotificationsStrings } from '@/strings.notifications';

export const notifications: Strings['notifications'] & NotificationsStrings = {
  summary: (count: number, titles: string[]) => ({
    title: `${count} reminders`,
    body: titles.slice(0, 3).join(' · ') + (titles.length > 3 ? ' …' : ''),
  }),
  title: 'Notifications',
  intro:
    'Reminders appear while the app is open or running in the background. With push they also arrive while it is closed.',
  introMore:
    'Without push, nothing arrives while the app is closed; what fell due meanwhile shows in the bell when you open it.',
  introAndroid:
    'On Android the app hands reminders to the system so they also arrive when the app is closed. This works when Nemo may send notifications and use “Alarms & reminders” and battery use is not restricted (Settings → Apps → Nemo).',
  introDesktop:
    'Reminders appear while Nemo is running, also in the background or the system tray.',
  introDesktopMore:
    'If the app is quit they don’t arrive; what fell due meanwhile shows in the bell at the next start.',
  lockScreen: 'Show content on the lock screen',
  channelHidden: 'Notifications (hidden on the lock screen)',
  channelQuietHidden: 'Pause (hidden on the lock screen)',
  channelPopup: 'Remind at (set time)',
  channelPopupHidden: 'Remind at (hidden on the lock screen)',
  channelLoud: 'Remind at, with vibration',
  channelLoudHidden: 'Remind at, with vibration (hidden on the lock screen)',
  lockScreenHint:
    'Off (Android 8 and later): on a locked phone Nemo’s notifications do not appear – they still sound (except in “Pause” and game mode) and are in the notification shade after unlocking. On: Android shows them the way you set up its lock screen. Applies to this device only.',
  enable: 'Turn on notifications',
  granted: 'On',
  denied: 'Blocked – please allow them for this site in your browser settings.',
  default: 'Not turned on yet',
  unsupported: 'Not supported by this browser.',
  test: 'Send test notification',
  testBody: 'It works.',
  push: {
    title: 'Push when the app is closed',
    intro:
      'Your sync server sends reminders even while the app is closed. For this, Nemo uploads the title and text of the next two weeks to it; with end-to-end encryption they arrive there encrypted only.',
    connect: 'Connect sync server',
    state: {
      unsupported: 'This browser doesn’t support Web Push.',
      'needs-sync': 'Push needs the connection to your sync server.',
      denied: 'Notifications are blocked – please allow them in your browser settings.',
      off: 'Off',
      on: 'Active on this device',
    } as Record<string, string>,
    enable: 'Turn on push',
    disable: 'Turn off push',
    test: 'Send test via the server',
    testSent: 'Sent – the notification should appear in a moment.',
    testFailed: 'The server couldn’t send (push service unreachable?).',
    errors: {
      unauthorized: 'The sync server rejected the token.',
      network: 'The sync server can’t be reached.',
      server: 'The sync server reported an error (is it up to date?).',
      'subscribe-failed':
        'The subscription couldn’t be created. Push needs HTTPS and a browser with a push service.',
      denied: 'Notifications were not allowed.',
      unsupported: 'This browser doesn’t support Web Push.',
      'needs-sync': 'Please connect to the sync server first.',
    } as Record<string, string>,
  },
};
