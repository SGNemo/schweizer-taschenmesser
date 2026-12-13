import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { listMailAccounts } from '@/core/mail/accounts';
import { mailLabels } from '@/core/mail/service';
import type { MailLabel } from '@/core/mail/types';
import { setSettings, useSettings } from '@/core/settings/settings';
import { hasFeature } from '@/core/mail/service';
import type { MailFeature } from '@/core/mail/types';
import { settingsPath } from '@/core/settings/registry/paths';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Button, Checkbox, Dialog } from '@/ui';
import { cacheStats, clearMailCache } from '../cache';
import { settings, type MailSettings } from '../settings';
import styles from './mail.module.css';

/** Accounts, permission, cache and notifications of the mail module in one place. */
export function MailSettingsPanel({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useUiStore((st) => st.toast);
  const accounts = useLiveQuery(() => listMailAccounts(), []) ?? [];
  const [stats, setStats] = useState({ threads: 0, bodies: 0 });
  const [prefsRaw] = useSettings('module.mail', settings.schema, settings.defaults);
  const prefs = prefsRaw as MailSettings | undefined;
  const [labelState, setLabelState] = useState<{ key: string; labels: MailLabel[] } | undefined>();
  const first = accounts[0];
  const labels = first && labelState?.key === first.key ? labelState.labels : [];
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (open) void cacheStats().then(setStats);
  }, [open]);

  // The labels to choose from (the first mailbox's; the choice holds for every mailbox with that label).
  const firstKey = first?.key;
  useEffect(() => {
    if (!open || !prefs?.notify || !first) return;
    let alive = true;
    void mailLabels(first)
      .then(
        (l) =>
          alive &&
          setLabelState({
            key: first.key,
            labels: l.filter(
              (x) =>
                x.kind === 'user' || x.id === 'INBOX' || x.id === 'IMPORTANT' || x.id === 'STARRED',
            ),
          }),
      )
      .catch(() => undefined);
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `first` is rebuilt every render; `firstKey` identifies it
  }, [open, prefs?.notify, firstKey]);

  async function clear() {
    await clearMailCache();
    setStats(await cacheStats());
    setConfirm(false);
    toast(t.mail.panel.cleared);
  }

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        title={t.mail.panel.title}
        footer={<Button onClick={onClose}>{t.mail.panel.close}</Button>}
      >
        <div className={styles.panel}>
          <section>
            <h3>{t.mail.panel.accounts}</h3>
            {accounts.length === 0 ? (
              <p>{t.mail.panel.noAccounts}</p>
            ) : (
              <ul>
                {accounts.map((a, i) => (
                  <li key={a.key}>{a.email ?? t.mail.page.accountN(i + 1)}</li>
                ))}
              </ul>
            )}
            <p className={styles.hint}>{t.mail.panel.accountsHint}</p>
            <Link to={settingsPath('verbindungen', 'connectors')} onClick={onClose}>
              {t.mail.panel.manage}
            </Link>
          </section>
          <section>
            <h3>{t.mail.panel.scopes}</h3>
            <p>{t.mail.panel.scopesBody}</p>
            {accounts.length > 0 ? (
              <>
                <p className={styles.meta}>{t.mail.panel.permissions}</p>
                <ul data-testid="mail-permissions">
                  {accounts.map((a, i) => {
                    const on = (f: MailFeature) =>
                      hasFeature(a, f) ? t.mail.panel.permOn : t.mail.panel.permOff;
                    return (
                      <li key={a.key}>
                        {a.email ?? t.mail.page.accountN(i + 1)}: {t.mail.panel.permRead}{' '}
                        {t.mail.panel.permOn}, {t.mail.panel.permManage} {on('mail-modify')},{' '}
                        {t.mail.panel.permSend} {on('mail-send')}
                      </li>
                    );
                  })}
                </ul>
              </>
            ) : null}
          </section>
          <section>
            <h3>{t.mail.panel.cache}</h3>
            <p>{t.mail.panel.cacheBody(stats.threads, stats.bodies)}</p>
            <div className={styles.row}>
              <Button
                disabled={stats.threads + stats.bodies === 0}
                onClick={() => setConfirm(true)}
              >
                {t.mail.panel.clear}
              </Button>
            </div>
          </section>
          <section>
            <h3>{t.mail.panel.notifications}</h3>
            {prefs?.notify ? (
              <>
                <p>{t.mail.panel.notifyActive(Number(prefs.notifyEvery))}</p>
                {labels.length > 0 ? (
                  <fieldset className={styles.labelPick}>
                    <legend>{t.mail.panel.notifyLabels}</legend>
                    {labels.map((l) => (
                      <Checkbox
                        key={l.id}
                        label={t.mail.page.labels[l.id] ?? l.name}
                        checked={prefs.notifyLabels.includes(l.id)}
                        onChange={(e) =>
                          void setSettings('module.mail', {
                            notifyLabels: e.target.checked
                              ? [...prefs.notifyLabels, l.id]
                              : prefs.notifyLabels.filter((x) => x !== l.id),
                          })
                        }
                      />
                    ))}
                  </fieldset>
                ) : null}
                <p className={styles.hint}>{t.mail.panel.notifyHow}</p>
                <Link to={settingsPath('benachrichtigungen', 'notifications')} onClick={onClose}>
                  {t.mail.panel.notifyQuiet}
                </Link>
              </>
            ) : (
              <p>{t.mail.panel.notificationsBody}</p>
            )}
          </section>
        </div>
      </Dialog>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t.mail.panel.clearTitle}
        footer={<Button onClick={() => setConfirm(false)}>{t.actions.cancel}</Button>}
      >
        <div className={styles.panel}>
          <p>{t.mail.panel.clearBody}</p>
          <Button variant="danger" data-autofocus onClick={() => void clear()}>
            {t.mail.panel.clear}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
