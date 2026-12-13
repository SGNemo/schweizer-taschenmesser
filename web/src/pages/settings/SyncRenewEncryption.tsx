import { useEffect, useState } from 'react';
import {
  encryptionRenewable,
  renewEncryption,
  type RenewEncryptionResult,
} from '@/core/sync/service';
import { useSyncStatus } from '@/core/sync/status';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tSync } from '@/strings.sync';
import { Button, Dialog, NoReadAid, TextField } from '@/ui';
import styles from './settings.module.css';

/**
 * "Verschlüsselung erneuern" (enc:v2): only shown while the server still holds a `v: 2` vault and
 * can start a `v: 3` one in one step (`encryptionRenewable`, asked again after every sync). The shared
 * server token is typed here, used once and not kept.
 */
export function SyncRenewEncryption() {
  const toast = useUiStore((s) => s.toast);
  const lastSyncAt = useSyncStatus((s) => s.lastSyncAt);
  const [renewable, setRenewable] = useState(false);
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Exclude<RenewEncryptionResult, 'ok'> | undefined>();

  useEffect(() => {
    let live = true;
    encryptionRenewable()
      .then((yes) => live && setRenewable(yes))
      .catch(() => live && setRenewable(false));
    return () => {
      live = false;
    };
  }, [lastSyncAt]);

  function close() {
    setOpen(false);
    setToken('');
    setFailure(undefined);
  }

  async function confirm() {
    if (!token.trim()) return;
    setBusy(true);
    const result = await renewEncryption(token).catch(() => 'failed' as const);
    setBusy(false);
    if (result !== 'ok') return setFailure(result);
    close();
    setRenewable(false);
    toast(tSync.renewDone);
  }

  if (!renewable) return null;
  return (
    <div className={styles.form} data-testid="sync-renew">
      <p className={styles.legend}>{tSync.renewTitle}</p>
      <p className={styles.muted}>{tSync.renewIntro}</p>
      <div className={styles.row}>
        <Button onClick={() => setOpen(true)}>{tSync.renew}</Button>
      </div>
      <Dialog
        open={open}
        onClose={close}
        title={tSync.renewDialogTitle}
        footer={
          <>
            <Button onClick={close}>{t.actions.cancel}</Button>
            <Button
              variant="primary"
              disabled={!token.trim() || busy}
              onClick={() => void confirm()}
            >
              {tSync.renewConfirm}
            </Button>
          </>
        }
      >
        <p>{tSync.renewDialogText}</p>
        <p>{tSync.renewDialogVersions}</p>
        <NoReadAid>
          <TextField
            label={tSync.renewToken}
            hint={tSync.renewTokenHint}
            type="password"
            autoComplete="off"
            value={token}
            onChange={(e) => {
              setToken(e.target.value);
              setFailure(undefined);
            }}
          />
        </NoReadAid>
        {failure ? (
          <p role="alert" className={styles.error}>
            {tSync.renewFailed[failure]}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
