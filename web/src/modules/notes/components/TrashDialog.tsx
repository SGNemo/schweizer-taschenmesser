import { useCallback, useEffect, useState } from 'react';
import { listTrash, restoreEntry, type TrashEntry } from '@/core/trash/trash';
import { Button, Dialog, EmptyState } from '@/ui';
import styles from './Dialogs.module.css';
import { tNotes } from '@/strings.notes';

/** Deleted pages (the shared "Zuletzt gelöscht" window) with a restore button. */
export function TrashDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [entries, setEntries] = useState<TrashEntry[] | null>(null);
  const reload = useCallback(
    () => listTrash().then((all) => all.filter((e) => e.kind === 'note')),
    [],
  );

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void reload().then((list) => {
      if (!cancelled) setEntries(list);
    });
    return () => {
      cancelled = true;
    };
  }, [open, reload]);

  return (
    <Dialog open={open} onClose={onClose} title={tNotes.trashTitle}>
      {entries && entries.length === 0 ? <EmptyState title={tNotes.trashEmpty} /> : null}
      {entries && entries.length > 0 ? (
        <ul className={styles.trashList} aria-label={tNotes.trashTitle}>
          {entries.map((e) => (
            <li key={e.id} className={styles.trashRow}>
              <span>
                {e.title || tNotes.untitled}
                <br />
                <span className={styles.trashMeta}>{tNotes.trashDays(e.daysLeft)}</span>
              </span>
              <Button
                onClick={async () => {
                  await restoreEntry(e);
                  setEntries(await reload());
                }}
              >
                {tNotes.trashRestore}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </Dialog>
  );
}
