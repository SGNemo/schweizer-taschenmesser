import { useId, useRef, useState } from 'react';
import type { PlanDoneEntry } from '@/core/modules/contributions';
import { Button, Card } from '@/ui';
import { Icon } from '@/ui/icons';
import { ItemList, ItemRow } from '@/ui/Patterns';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * „Geschafft“ (planner day room 5, CONCEPT §5, COPY D1/D2): below the routines group, one disclosure line – chevron,
 * „Geschafft“, the count of this day – folded by default; open, one line per thing finished on the day. „Wieder
 * öffnen“ only where its source can take the tick back (`reopen`); the others are reopened in their module. The fold is
 * this view's own state: nothing here writes. Never a count over days.
 */
export function DoneGroup({
  done,
  onReopen,
}: {
  done: readonly PlanDoneEntry[];
  onReopen: (d: PlanDoneEntry) => Promise<unknown>;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  // A second tap while the first reopen runs does nothing (one journal entry per reopen).
  const [pending, setPending] = useState<ReadonlySet<string>>(new Set());
  const toggle = useRef<HTMLButtonElement>(null);
  const listId = `${id}-list`;
  const reopen = (d: PlanDoneEntry) => {
    if (pending.has(d.itemKey)) return;
    setPending((p) => new Set([...p, d.itemKey]));
    // The row goes: the focus moves to the group's line.
    toggle.current?.focus();
    void onReopen(d).finally(() =>
      setPending((p) => new Set([...p].filter((k) => k !== d.itemKey))),
    );
  };
  return (
    <section aria-labelledby={`${id}-head`} data-testid="room-done">
      <div className={styles.routinesHead}>
        <button
          id={`${id}-head`}
          ref={toggle}
          type="button"
          className={styles.routinesToggle}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          data-testid="done-toggle"
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          <span className="sr-only">{tPlanner.done.stateName(done.length)}</span>
          <span className={styles.routinesTitle} aria-hidden="true">
            {tPlanner.done.title}
          </span>
          <span className={styles.routinesState} aria-hidden="true">
            {tPlanner.done.state(done.length)}
          </span>
        </button>
      </div>
      <div id={listId} hidden={!open}>
        {open ? (
          <Card className={styles.roomList}>
            <ItemList label={tPlanner.done.title}>
              {done.map((d) => (
                <ItemRow
                  key={d.itemKey}
                  rowKey={d.itemKey}
                  title={d.title}
                  done
                  actions={
                    d.reopen ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={tPlanner.done.reopenName(d.title)}
                        disabled={pending.has(d.itemKey)}
                        onClick={() => reopen(d)}
                      >
                        {tPlanner.done.reopen}
                      </Button>
                    ) : undefined
                  }
                />
              ))}
            </ItemList>
          </Card>
        ) : null}
      </div>
    </section>
  );
}
