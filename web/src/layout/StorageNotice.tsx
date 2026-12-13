import { useSyncExternalStore } from 'react';
import {
  currentStorageNotice,
  dismissStorageNotice,
  subscribeStorageNotice,
} from '@/core/db/storageAlerts';
import { tDiag } from '@/strings.diagnostics';
import { Button } from '@/ui';
import styles from './StorageNotice.module.css';

/**
 * Storage notices that must not time out (`core/db/storageAlerts.ts`): another window upgraded the database (this
 * page can no longer save: reload), an upgrade waits for other windows, or the disk is full. Mounted in a root of
 * its own (`main.tsx`), so it also shows while the app still waits for the database.
 */
export function StorageNotice() {
  const notice = useSyncExternalStore(subscribeStorageNotice, currentStorageNotice);
  const s = tDiag.use().storage;
  if (!notice) return null;
  const text = { versionchange: s.versionChange, blocked: s.blocked, quota: s.quota }[notice];
  return (
    <div className={styles.notice} role="alert" data-testid="storage-notice">
      <p className={styles.text}>
        {text}
        {notice === 'quota' ? <span className={styles.hint}>{s.quotaHint}</span> : null}
      </p>
      <div className={styles.actions}>
        {notice === 'versionchange' ? (
          <Button variant="primary" onClick={() => location.reload()}>
            {s.reload}
          </Button>
        ) : null}
        {notice === 'quota' ? (
          <Button onClick={() => dismissStorageNotice()}>{s.close}</Button>
        ) : null}
      </div>
    </div>
  );
}
