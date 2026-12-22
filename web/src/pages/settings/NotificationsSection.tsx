import { useState } from 'react';
import { setLockScreenContent, useLockScreenContent } from '@/core/notifications/lockScreen';
import type { NotificationPermissionState } from '@/core/notifications/service';
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import { tNotifications } from '@/strings.notifications';
import { Button, Card, HelpHint, SettingRow, SettingsGroup, Switch } from '@/ui';
import { StateBanner } from './ConnectParts';
import { GameModeCard } from './GameModeCard';
import { PushSection } from './PushSection';
import styles from './settings.module.css';

/** What the short line leaves out, behind a "?". Android's conditions stay in full: without them nothing arrives. */
function introMore(): string | undefined {
  const platform = getPlatform();
  if (platform.kind === 'android') return undefined;
  return platform.isNative ? tNotifications.introDesktopMore : tNotifications.introMore;
}

function introText(): string {
  const platform = getPlatform();
  if (platform.kind === 'android') return tNotifications.introAndroid;
  return platform.isNative ? tNotifications.introDesktop : tNotifications.intro;
}

function NotificationsCard() {
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getPlatform().notifications.permission(),
  );
  const more = introMore();
  return (
    <Card>
      <div className={styles.form}>
        <StateBanner
          tone={permission === 'granted' ? 'ok' : permission === 'denied' ? 'attention' : 'neutral'}
          title={tNotifications[permission]}
          line={
            <>
              {introText()}
              {more ? (
                <>
                  {' '}
                  <HelpHint text={more} label={t.help.label} />
                </>
              ) : null}
            </>
          }
          titleTestId="notification-status"
          // Settings identity v3.1: the state and its one action in one card.
          action={
            permission === 'default' ? (
              <Button
                variant="primary"
                onClick={async () =>
                  setPermission(await getPlatform().notifications.requestPermission())
                }
              >
                {tNotifications.enable}
              </Button>
            ) : permission === 'granted' ? (
              <Button
                onClick={() =>
                  void getPlatform().notifications.show({
                    title: t.appName,
                    body: tNotifications.testBody,
                    tag: 'test',
                  })
                }
              >
                {tNotifications.test}
              </Button>
            ) : undefined
          }
        />
      </div>
    </Card>
  );
}

/** NS6: Android only – whether a locked phone shows a reminder's text (device-local, off). */
function LockScreenCard() {
  const on = useLockScreenContent();
  return (
    <Card>
      <SettingRow
        id="notifications--lockScreen"
        label={tNotifications.lockScreen}
        description={tNotifications.lockScreenHint}
      >
        <Switch
          label={tNotifications.lockScreen}
          labelHidden
          checked={on}
          onChange={setLockScreenContent}
        />
      </SettingRow>
    </Card>
  );
}

export function NotificationsSection() {
  return (
    <SettingsGroup id="notifications" title={tNotifications.title} bare>
      <NotificationsCard />
      {getPlatform().kind === 'android' ? <LockScreenCard /> : null}
      <GameModeCard />
      {getPlatform().isNative ? null : <PushSection />}
    </SettingsGroup>
  );
}
