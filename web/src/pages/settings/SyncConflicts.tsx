import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '@/core/db/db';
import { moduleOfTable } from '@/core/backup/apply';
import {
  dismissAllConflicts,
  dismissConflict,
  listConflicts,
  restoreConflict,
  type ConflictRow,
} from '@/core/sync/conflicts';
import { allManifests } from '@/core/modules/registry';
import { useUiStore } from '@/stores/ui';
import { tSync } from '@/strings.sync';
import { Button } from '@/ui';
import styles from './settings.module.css';
import { tBackup } from '@/strings.backup';

const moduleLabel = (collection: string): string => {
  const id = moduleOfTable(collection);
  return id === 'core' ? tBackup.core : (allManifests.find((m) => m.id === id)?.name ?? id);
};

function show(value: unknown, field: string, truncated?: boolean): string {
  if (truncated) return tSync.conflictTooLarge;
  if (field === 'deletedAt') return value === null ? tSync.conflictEmpty : tSync.conflictDeleted;
  if (value === null || value === undefined || value === '') return tSync.conflictEmpty;
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return text.length > 120 ? `${text.slice(0, 117)}…` : text;
}

/** Where last-write-wins overwrote a value, with restore. Shown while connected. */
export function SyncConflicts() {
  const toast = useUiStore((s) => s.toast);
  const conflicts = useLiveQuery(() => listConflicts(db), []);
  const [note, setNote] = useState<string | undefined>();

  async function restore(c: ConflictRow) {
    const outcome = await restoreConflict(c.id!);
    if (outcome === 'restored') {
      setNote(undefined);
      toast(tSync.conflictRestored);
    } else setNote(tSync.conflictOutcome[outcome]);
  }

  if (conflicts === undefined) return null;
  return (
    <div className={styles.form} data-testid="sync-conflicts">
      <p className={styles.legend}>{tSync.conflictsTitle}</p>
      <p className={styles.muted}>{tSync.conflictsIntro}</p>
      {conflicts.length === 0 ? <p className={styles.muted}>{tSync.conflictsNone}</p> : null}
      {conflicts.map((c) => (
        <div key={c.id} className={styles.provider} data-testid="conflict-row">
          <strong>
            {moduleLabel(c.collection)} · {c.field}
          </strong>
          <span className={styles.muted}>{tSync.conflictKept[c.kept]}</span>
          <span>
            {tSync.conflictLost}: {show(c.lostValue, c.field, c.truncated)}
          </span>
          <span className={styles.muted}>
            {tSync.conflictNow}: {show(c.keptValue, c.field)}
          </span>
          <div className={styles.row}>
            <Button variant="primary" disabled={c.truncated} onClick={() => void restore(c)}>
              {tSync.conflictRestore}
            </Button>
            <Button onClick={() => void dismissConflict(c.id!)}>{tSync.conflictDismiss}</Button>
          </div>
        </div>
      ))}
      {conflicts.length > 1 ? (
        <div className={styles.row}>
          <Button onClick={() => void dismissAllConflicts()}>{tSync.conflictDismissAll}</Button>
        </div>
      ) : null}
      {note ? (
        <p role="status" className={styles.muted}>
          {note}
        </p>
      ) : null}
    </div>
  );
}
