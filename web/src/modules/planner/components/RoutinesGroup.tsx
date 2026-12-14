import { useId, useState, type ReactNode } from 'react';
import { Card, RowMenu, type RowMenuItem } from '@/ui';
import { Icon } from '@/ui/icons';
import { ItemList } from '@/ui/Patterns';
import type { BoardRow } from '../board';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * The day's routines group (planner day room 2a, CONCEPT §3, LOOK §1 „Routinen“): one disclosure line – chevron,
 * „Routinen“, „{n} offen · {m} erledigt“ (or „Alle erledigt“), ⋯ – folded by default. Open: one tick line per member in
 * the source's order. The fold is the page's (device-local `_meta`); nothing here writes.
 */
export function RoutinesGroup({
  members,
  done,
  open,
  onToggle,
  renderMember,
  menu,
}: {
  members: readonly BoardRow[];
  /** Turns done on this day (today only). */
  done: number;
  open: boolean;
  onToggle: () => void;
  renderMember: (row: BoardRow) => ReactNode;
  /** The group's ⋯: „Im Plan zeigen …“. */
  menu: RowMenuItem[];
}) {
  const id = useId();
  // A weekly turn (`PlannableItem.week`, habits 2b) stands under „Diese Woche“ (COPY G4).
  const weekly = members.filter((r) => !!r.entry?.week);
  const daily = members.filter((r) => !r.entry?.week);
  const [menuOpen, setMenuOpen] = useState(false);
  const listId = `${id}-list`;
  const state =
    members.length === 0
      ? tPlanner.routines.allDone
      : tPlanner.routines.state(members.length, done);
  return (
    <section aria-labelledby={`${id}-head`} data-testid="room-routines">
      <div className={styles.routinesHead}>
        <button
          id={`${id}-head`}
          type="button"
          className={styles.routinesToggle}
          aria-expanded={open}
          aria-controls={listId}
          onClick={onToggle}
          data-testid="routines-toggle"
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          {/* A11Y: the name carries the state („Routinen, 3 offen, 1 erledigt“); the visible parts are its picture. */}
          <span className="sr-only">
            {members.length === 0
              ? tPlanner.routines.stateNameAllDone
              : tPlanner.routines.stateName(members.length, done)}
          </span>
          <span className={styles.routinesTitle} aria-hidden="true">
            {tPlanner.routines.title}
          </span>
          <span className={styles.routinesState} aria-hidden="true">
            {state}
          </span>
        </button>
        {menu.length > 0 ? (
          <RowMenu
            label={tPlanner.routines.menu(tPlanner.routines.title)}
            items={menu}
            open={menuOpen}
            onOpenChange={setMenuOpen}
          />
        ) : null}
      </div>
      <div id={listId} hidden={!open}>
        {open && members.length > 0 ? (
          <Card className={styles.roomList}>
            {daily.length > 0 ? (
              <ItemList label={tPlanner.routines.title}>{daily.map(renderMember)}</ItemList>
            ) : null}
            {weekly.length > 0 ? (
              <>
                {/* The list below carries the name; this is its picture (no heading in the room's outline). */}
                <p className={styles.caps} aria-hidden="true">
                  {tPlanner.routines.thisWeek}
                </p>
                <ItemList label={tPlanner.routines.thisWeek}>{weekly.map(renderMember)}</ItemList>
              </>
            ) : null}
          </Card>
        ) : null}
      </div>
    </section>
  );
}
