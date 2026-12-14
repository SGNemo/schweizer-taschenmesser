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
  const [failure, setFailure] = useState<
    Exclude<RenewEncryptionResult, 'ok' | 'ok-upload-pending'> | undefined
  >();

  useEffect(() => {
    let live = true;
    encryptionRenewable()
      .then((yes) => live && setRenewable(yes))
      .catch(() => live && setRenewable(false));
    return () => {
      live = false;
    };
  }, [lastSyncAt]);

  function reset() {
    setOpen(false);
    setToken('');
    setFailure(undefined);
  }

  /** The run does not stop with the dialog: it stays open until the run has ended. */
  function close() {
    if (!busy) reset();
  }

  async function confirm() {
    if (!token.trim()) return;
    setBusy(true);
    const result = await renewEncryption(token).catch(() => 'failed' as const);
    setBusy(false);
    if (result !== 'ok' && result !== 'ok-upload-pending') return setFailure(result);
    reset();
    setRenewable(false);
    toast(result === 'ok' ? tSync.renewDone : tSync.renewDoneLater);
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
            <Button onClick={close} disabled={busy}>
              {t.actions.cancel}
            </Button>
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
        <NoReadAid>
          <TextField
            label={tSync.renewToken}
            hint={tSync.renewTokenHint}
            type="password"
            autoComplete="off"
            value={token}
            disabled={busy}
            onChange={(e) => {
              setToken(e.target.value);
              setFailure(undefined);
            }}
          />
        </NoReadAid>
        {/* in the page from the start: a live region that arrives filled is often not read out */}
        <p role="status" className={styles.muted}>
          {busy ? tSync.renewBusy : ''}
        </p>
        {failure ? (
          <p role="alert" className={styles.error}>
            {tSync.renewFailed[failure]}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
