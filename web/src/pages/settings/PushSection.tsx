import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  disablePush,
  enablePush,
  PushError,
  pushStatus,
  sendTestPush,
  type PushStatus,
} from '@/core/notifications/push';
import { settingsPath } from '@/core/settings/registry/paths';
import { tNotifications } from '@/strings.notifications';
import { Button, Card } from '@/ui';
import { Actions, StateBanner } from './ConnectParts';
import styles from './settings.module.css';

/** Optional Web Push via the sync server (see core/notifications/push.ts). */
export function PushSection() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<PushStatus | undefined>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | undefined>();

  const refresh = useCallback(async () => setStatus(await pushStatus()), []);
  useEffect(() => {
    let alive = true;
    void pushStatus().then((s) => alive && setStatus(s));
    return () => {
      alive = false;
    };
  }, []);

  async function run(action: () => Promise<string | void>) {
    setBusy(true);
    setMessage(undefined);
    try {
      const text = await action();
      if (text) setMessage({ text, error: false });
    } catch (e) {
      const code = e instanceof PushError ? e.code : 'server';
      setMessage({
        text: tNotifications.push.errors[code] ?? tNotifications.push.errors.server!,
        error: true,
      });
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  const state = status?.state;
  return (
    <Card title={tNotifications.push.title}>
      <div className={styles.form}>
        <p className={styles.muted}>{tNotifications.push.intro}</p>
        {state ? (
          <StateBanner
            tinted={false}
            tone={state === 'on' ? 'ok' : state === 'denied' ? 'attention' : 'neutral'}
            title={tNotifications.push.state[state] ?? ''}
            testId="push-status"
            action={
              state === 'needs-sync' ? (
                <Button onClick={() => void navigate(settingsPath('sync', 'sync'))}>
                  {tNotifications.push.connect}
                </Button>
              ) : undefined
            }
          />
        ) : null}
        <Actions>
          {state === 'off' || state === 'denied' ? (
            <Button disabled={busy || state === 'denied'} onClick={() => void run(enablePush)}>
              {tNotifications.push.enable}
            </Button>
          ) : null}
          {state === 'on' ? (
            <>
              <Button
                disabled={busy}
                onClick={() =>
                  void run(async () =>
                    (await sendTestPush())
                      ? tNotifications.push.testSent
                      : Promise.reject(new PushError('server')),
                  )
                }
              >
                {tNotifications.push.test}
              </Button>
              <Button disabled={busy} onClick={() => void run(disablePush)}>
                {tNotifications.push.disable}
              </Button>
            </>
          ) : null}
        </Actions>
        {message ? (
          <p
            role={message.error ? 'alert' : 'status'}
            className={message.error ? styles.error : styles.muted}
          >
            {message.text}
          </p>
        ) : null}
      </div>
    </Card>
  );
}
