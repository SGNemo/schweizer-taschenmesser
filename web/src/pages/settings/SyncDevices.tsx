import { formatTimestamp } from '@/core/i18n/format';
import { useEffect, useState } from 'react';
import {
  fetchDevices,
  lockDevice,
  restoreDevice,
  rotateThisDeviceToken,
  type RestoreDeviceResult,
} from '@/core/sync/service';
import { useSyncStatus } from '@/core/sync/status';
import { TOMBSTONE_RETENTION_MS } from '@/core/sync/tombstones';
import type { DeviceInfo } from '@/core/sync/types';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { tSync } from '@/strings.sync';
import { Badge, Button, Dialog, NoReadAid, TextField } from '@/ui';
import styles from './settings.module.css';

const formatWhen = (at: number) => formatTimestamp(new Date(at).getTime());

const restoreError = (r: Exclude<RestoreDeviceResult, 'ok'>) =>
  ({
    'wrong-token': tSync.deviceRestoreWrongToken,
    unsupported: tSync.deviceRestoreUnsupported,
    failed: tSync.deviceRestoreFailed,
  })[r];

/** Devices registered on the sync server, with lock-out. Only shown while connected. */
export function SyncDevices() {
  const toast = useUiStore((s) => s.toast);
  // `undefined` = loading, `null` = server without device support
  const [devices, setDevices] = useState<DeviceInfo[] | null | undefined>();
  const [lock, setLock] = useState<DeviceInfo | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [restore, setRestore] = useState<DeviceInfo | undefined>();
  const [sharedToken, setSharedToken] = useState('');
  const [restoreFailure, setRestoreFailure] = useState<
    Exclude<RestoreDeviceResult, 'ok'> | undefined
  >();
  const [restoring, setRestoring] = useState(false);
  // The list is read again after every sync, so devices that joined or were locked elsewhere show up.
  const lastSyncAt = useSyncStatus((s) => s.lastSyncAt);
  const revoked = useSyncStatus((s) => s.error) === 'revoked';
  const tokenMissing = useSyncStatus((s) => s.error === 'token-missing');

  useEffect(() => {
    let live = true;
    fetchDevices()
      .then((list) => live && setDevices(list ?? null))
      .catch(() => live && setDevices(null));
    return () => {
      live = false;
    };
  }, [lastSyncAt]);

  async function reload() {
    setDevices((await fetchDevices().catch(() => undefined)) ?? null);
  }

  async function confirmLock() {
    if (!lock) return;
    const target = lock;
    setLock(undefined);
    setError(undefined);
    const ok = await lockDevice(target.id).catch(() => false);
    if (ok) toast(tSync.deviceLocked);
    else setError(tSync.deviceLockFailed);
    await reload();
  }

  function openRestore(d: DeviceInfo) {
    setSharedToken('');
    setRestoreFailure(undefined);
    setRestore(d);
  }

  function closeRestore() {
    setRestore(undefined);
    setSharedToken('');
  }

  async function confirmRestore() {
    if (!restore || !sharedToken.trim()) return;
    setRestoring(true);
    const result = await restoreDevice(restore.id, sharedToken).catch(() => 'failed' as const);
    setRestoring(false);
    if (result !== 'ok') {
      setRestoreFailure(result);
      return;
    }
    closeRestore();
    toast(tSync.deviceRestored);
    await reload();
  }

  async function rotate() {
    setError(undefined);
    if (await rotateThisDeviceToken().catch(() => false)) toast(tSync.rotated);
    else setError(tSync.deviceLockFailed);
  }

  // A locked device (or one without a readable token) cannot ask the server, and the status above
  // already says why.
  if (devices === undefined || revoked || tokenMissing) return null;
  return (
    <div className={styles.form} data-testid="sync-devices">
      <p className={styles.legend}>{tSync.devicesTitle}</p>
      {devices === null ? (
        <p className={styles.muted}>{tSync.devicesUnsupported}</p>
      ) : (
        <>
          <p className={styles.muted}>{tSync.devicesIntro}</p>
          {devices.map((d) => {
            const idleDays = d.lastSeenAt
              ? Math.floor((now() - d.lastSeenAt) / (24 * 3600_000))
              : undefined;
            const stale =
              d.revokedAt === null &&
              !d.current &&
              idleDays !== undefined &&
              idleDays * 24 * 3600_000 > TOMBSTONE_RETENTION_MS;
            return (
              <div key={d.id} className={styles.provider} data-testid={`device-${d.id}`}>
                <div className={styles.row}>
                  <strong>{d.name}</strong>
                  {d.current ? <Badge tone="accent">{tSync.deviceThis}</Badge> : null}
                  {d.revokedAt !== null ? (
                    <Badge tone="neutral">{tSync.deviceRevoked(formatWhen(d.revokedAt))}</Badge>
                  ) : null}
                </div>
                <span className={styles.muted}>{tSync.deviceId(d.id)}</span>
                <span className={styles.muted}>
                  {tSync.deviceLastSeen(
                    d.lastSeenAt ? formatWhen(d.lastSeenAt) : tSync.deviceNever,
                  )}
                </span>
                {stale ? (
                  <span className={styles.error}>{tSync.deviceStale(idleDays!)}</span>
                ) : null}
                {d.revokedAt === null ? (
                  <div className={styles.row}>
                    <Button variant="danger" onClick={() => setLock(d)}>
                      {tSync.deviceLock}
                    </Button>
                    {d.current ? (
                      <Button onClick={() => void rotate()}>{tSync.rotateToken}</Button>
                    ) : null}
                  </div>
                ) : (
                  <div className={styles.row}>
                    <Button onClick={() => openRestore(d)}>{tSync.deviceRestore}</Button>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      <Dialog
        open={lock !== undefined}
        onClose={() => setLock(undefined)}
        title={tSync.deviceLockTitle(lock?.name ?? '')}
        footer={
          <>
            <Button onClick={() => setLock(undefined)}>{t.actions.cancel}</Button>
            <Button variant="danger" onClick={() => void confirmLock()}>
              {tSync.deviceLock}
            </Button>
          </>
        }
      >
        <p>{tSync.deviceLockText}</p>
      </Dialog>
      <Dialog
        open={restore !== undefined}
        onClose={closeRestore}
        title={tSync.deviceRestoreTitle(restore?.name ?? '')}
        footer={
          <>
            <Button onClick={closeRestore}>{t.actions.cancel}</Button>
            <Button
              variant="primary"
              disabled={!sharedToken.trim() || restoring}
              onClick={() => void confirmRestore()}
            >
              {tSync.deviceRestore}
            </Button>
          </>
        }
      >
        <p>{tSync.deviceRestoreText}</p>
        <NoReadAid>
          <TextField
            label={tSync.deviceRestoreToken}
            type="password"
            autoComplete="off"
            value={sharedToken}
            onChange={(e) => {
              setSharedToken(e.target.value);
              setRestoreFailure(undefined);
            }}
          />
        </NoReadAid>
        {restoreFailure ? (
          <p role="alert" className={styles.error}>
            {restoreError(restoreFailure)}
          </p>
        ) : null}
      </Dialog>
    </div>
  );
}
