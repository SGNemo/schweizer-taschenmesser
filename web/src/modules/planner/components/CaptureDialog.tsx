import { useRef, type ReactNode } from 'react';
import { UNDO_LIMIT } from '@/core/undo';
import { t } from '@/strings';
import { Button, Dialog } from '@/ui';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/** One line entered in the open sheet. */
export interface SheetEntry {
  id: number;
  /** What was typed. */
  text: string;
  /** Where it lies: the words the toast would say. */
  said: string;
  undo?: () => Promise<boolean>;
  state?: 'undoing' | 'undone' | 'failed';
  /** The toast's second offer („Anzeigen“, „In den Plan“, „Alles zeigen“). */
  action?: { label: string; run: () => void };
}

/**
 * The phone's capture (planner hub R1, QA 7 P6): the planner has no field in the page there, the plus of the bottom
 * bar („Ding“) opens it as a sheet. The dialog brings focus into the field, the trap, Esc / scrim / swipe to close and
 * the way back to the plus. It stays open after an entry, so the next one follows right away; each line says under the
 * field where it lies and can be taken back there. „Fertig“ closes.
 */
export function CaptureDialog({
  open,
  onClose,
  entries,
  onUndo,
  onAction,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Newest first. */
  entries: readonly SheetEntry[];
  onUndo: (entry: SheetEntry) => void;
  onAction: (entry: SheetEntry) => void;
  /** The field (`Capture` with `focusOnOpen`) and what the planner answers under it. */
  children: ReactNode;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const saidOf = (e: SheetEntry) =>
    e.state === 'undone' ? t.ui.undone : e.state === 'failed' ? t.ui.undoFailed : e.said;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={tPlanner.add.label}
      footer={
        <Button variant="secondary" onClick={onClose}>
          {tPlanner.add.done}
        </Button>
      }
    >
      {children}
      {/* Always mounted, so a new line is read out; only what is new, never the whole list. */}
      <div aria-live="polite" aria-atomic="false">
        {entries.length > 0 ? (
          <ul
            ref={listRef}
            className={styles.sheetLog}
            aria-label={tPlanner.add.logLabel}
            data-testid="capture-log"
          >
            {entries.map((entry, index) => (
              <li key={entry.id} className={styles.sheetEntry} tabIndex={-1}>
                <span className={styles.sheetEntryText}>
                  <span>{entry.text}</span>
                  <span className={styles.sheetEntrySaid}>{saidOf(entry)}</span>
                </span>
                {entry.action && !entry.state ? (
                  <Button variant="ghost" onClick={() => onAction(entry)}>
                    {entry.action.label}
                  </Button>
                ) : null}
                {/* The journal keeps the last `UNDO_LIMIT` actions: an older line offers nothing it cannot do. */}
                {entry.undo && !entry.state && index < UNDO_LIMIT ? (
                  <Button
                    variant="ghost"
                    aria-label={tPlanner.add.undoOf(entry.text)}
                    onClick={() => {
                      // The button goes: the focus stays at its line (never `body`, no keyboard sliding in).
                      (listRef.current?.children[index] as HTMLElement | undefined)?.focus();
                      onUndo(entry);
                    }}
                  >
                    {t.ui.undo}
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </Dialog>
  );
}
