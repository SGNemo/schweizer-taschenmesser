import {
  Fragment,
  type ReactNode,
  type Ref,
  type TouchEvent,
  useContext,
  useId,
  useRef,
} from 'react';
import { t } from '@/strings';
import { Card, Icon, ItemList } from '@/ui';
import type { BoardBlocker, BoardDay, BoardRow } from '../board';
import { pickHint, roomParts, ROOM_ROWS, type HintCandidate } from '../room';
import { AppointmentLinks } from './appointmentLinks';
import { BlockRow, DayHead } from './DayPage';
import styles from '../routes/planner.module.css';

/** A sideways swipe on the room (phone) changes the day from this distance – the twin of the head's buttons. */
const SWIPE_PX = 60;

/**
 * The day room (planner day room, package 1a; CONCEPT §1, hand-off 01a „Room“): only this day, in DOM order – head, at
 * most one hint, the next step, „Heute noch“ (beyond `ROOM_ROWS` behind „n weitere“), the fixed times, the slots of the
 * routines group (package 2) and „Geschafft“ (package 5). The field follows the card in the page. Nothing of another
 * day is rendered here.
 */
export function DayRoom({
  day,
  tomorrow,
  renderRow,
  renderBlocker,
  onEditDay,
  dayEnd,
  headEnd,
  titleRef,
  nav,
  top,
  selection,
  hint,
  empty,
  hints,
  unfolded,
  onUnfold,
  routines,
  done,
  onSwipe,
}: {
  day: BoardDay;
  tomorrow: boolean;
  renderRow: (row: BoardRow, next: boolean) => ReactNode;
  renderBlocker?: (blocker: BoardBlocker) => ReactNode;
  onEditDay: () => void;
  dayEnd?: string;
  headEnd?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
  /** Previous / next day, „Zur Woche“. */
  nav: ReactNode;
  /** The goal line and the start point of the day (P2, „Nur das hier“), above the hint. */
  top?: ReactNode;
  /** „Auswählen“ / „Nur das hier …“ of this day: the bar while a selection is open. */
  selection?: ReactNode;
  /** The one hint (`RoomHint`), already picked by rank. */
  hint?: ReactNode;
  /** What the room says while the day holds no thing (R10, R10b, R10c, or the first-start state). */
  empty?: ReactNode;
  /** The muted rows „In ToDos: Do · Hierher legen“ of this day. */
  hints?: ReactNode;
  /** „n weitere“ was opened for this date (`planner.roomFold`). */
  unfolded: boolean;
  /** „n weitere“: his tap stores the date; nothing else writes it. */
  onUnfold: () => void;
  /** Slot of the routines group (package 2); empty until then. */
  routines?: ReactNode;
  /** Slot of „Geschafft“ (package 5); empty until then. */
  done?: ReactNode;
  onSwipe?: (dir: 1 | -1) => void;
}) {
  const id = useId();
  const laterRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | undefined>(undefined);
  const parts = roomParts(day);
  // A thing made „vor“ / „nach“ an appointment of this day stands beside its blocker (package 9) – the next step stays
  // in its own place.
  const links = useContext(AppointmentLinks);
  const beside = new Map<string, { blocker: BoardBlocker; rank: number }>();
  for (const r of parts.later) {
    const l = links.get(r.itemKey);
    const b = l
      ? day.blockers.find(
          (x) =>
            x.ref?.module === l.to.module &&
            x.ref.id === l.to.id &&
            (!x.ref.series || !l.on || l.on === day.date),
        )
      : undefined;
    if (l && b) beside.set(r.unitId, { blocker: b, rank: l.rel === 'before' ? 0 : 2 });
  }
  const later = parts.later.filter((r) => !beside.has(r.unitId));
  // The cap counts the next step: seven things in sight, the eighth folds (on every width).
  const room = Math.max(0, ROOM_ROWS - (parts.next ? 1 : 0));
  const folded = !unfolded && !selection && later.length > room;
  const shownLater = folded ? later.slice(0, room) : later;
  const blocks = [
    ...parts.later
      .filter((r) => beside.has(r.unitId))
      .map((r) => {
        const { blocker, rank } = beside.get(r.unitId)!;
        return { at: blocker.from, rank, key: r.unitId, node: renderRow(r, false) };
      }),
    ...day.blockers.map((b) => ({
      at: b.from,
      rank: 1,
      key: b.id,
      node: renderBlocker ? (
        <Fragment key={b.id}>{renderBlocker(b)}</Fragment>
      ) : (
        <BlockRow key={b.id} blocker={b} />
      ),
    })),
    ...parts.fixed.map((r) => ({
      at: r.fixed!.from,
      rank: 1,
      key: r.unitId,
      node: renderRow(r, false),
    })),
  ].sort((a, b) =>
    a.at && b.at
      ? a.at < b.at
        ? -1
        : a.at > b.at
          ? 1
          : a.rank - b.rank
      : a.at
        ? -1
        : b.at
          ? 1
          : a.rank - b.rank,
  );

  const onTouchStart = (e: TouchEvent) => {
    const touch = e.touches[0];
    const onRow = e.target instanceof Element && e.target.closest('li, button, a, input');
    start.current = touch && !onRow ? { x: touch.clientX, y: touch.clientY } : undefined;
  };
  const onTouchEnd = (e: TouchEvent) => {
    const from = start.current;
    const touch = e.changedTouches[0];
    start.current = undefined;
    if (!from || !touch || !onSwipe) return;
    const dx = touch.clientX - from.x;
    const dy = touch.clientY - from.y;
    if (Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) onSwipe(dx < 0 ? 1 : -1);
  };

  // „Heute noch“ on today; a later day keeps the sheet's „Danach“ (COPY names no word for it).
  const laterWord = day.isToday
    ? t.planner.room.laterToday
    : t.planner.sheet.thenFold(later.length);
  const nextLabel = `${id}-next`;
  const laterLabel = `${id}-later`;
  return (
    <Card
      className={styles.sheet}
      aria-labelledby={`${id}-title`}
      onTouchStart={onSwipe ? onTouchStart : undefined}
      onTouchEnd={onSwipe ? onTouchEnd : undefined}
    >
      <div
        role="group"
        aria-labelledby={`${id}-title`}
        data-testid={`day-${day.date}`}
        data-room=""
        data-today={day.isToday}
        data-off={day.off}
      >
        <DayHead
          day={day}
          tomorrow={tomorrow}
          titleId={id}
          onEditDay={onEditDay}
          nav={nav}
          {...(dayEnd ? { dayEnd } : {})}
          {...(headEnd ? { headEnd } : {})}
          {...(titleRef ? { titleRef } : {})}
        />
        {selection}
        {top}
        {hint}
        {parts.next ? (
          <section aria-labelledby={nextLabel} data-testid="room-next">
            <h3 id={nextLabel} className={styles.groupHead}>
              {t.planner.room.next}
            </h3>
            <ItemList label={t.planner.room.next}>{renderRow(parts.next, true)}</ItemList>
          </section>
        ) : (
          empty
        )}
        {shownLater.length > 0 ? (
          <section aria-labelledby={laterLabel} data-testid="room-later">
            <h3 id={laterLabel} className={styles.groupHead}>
              {laterWord}
            </h3>
            <div ref={laterRef}>
              <ItemList label={laterWord}>
                {shownLater.map((row) => renderRow(row, false))}
              </ItemList>
            </div>
            {folded ? (
              <button
                type="button"
                className={`${styles.fold} ${styles.more}`}
                data-testid="room-more"
                onClick={() => {
                  onUnfold();
                  // The button goes: the focus moves on to the first row it brought.
                  requestAnimationFrame(() => {
                    const rows = laterRef.current?.querySelectorAll<HTMLElement>('[data-row]');
                    rows?.item(room)?.focus();
                  });
                }}
              >
                <Icon name="chevronDown" size={16} />
                {t.planner.sheet.more(later.length - room)}
              </button>
            ) : null}
          </section>
        ) : null}
        {hints}
        {blocks.length > 0 ? (
          <ItemList label={t.planner.day.blockers}>
            {blocks.map((b) => (
              <Fragment key={b.key}>{b.node}</Fragment>
            ))}
          </ItemList>
        ) : null}
        {routines}
        {done}
      </div>
    </Card>
  );
}

/**
 * At most one hint in the room (CONCEPT §1, hand-off 01a „RoomHint“): the candidate of the lowest rank, nothing else.
 * Later packages add theirs by rank (the pass offer first, closing the day fourth). Plain text, never a live region.
 */
export function RoomHint({
  candidates,
}: {
  candidates: readonly (HintCandidate<ReactNode> | undefined | false)[];
}) {
  const hint = pickHint(candidates);
  return hint ? (
    <div data-testid="room-hint" data-hint={hint.id}>
      {hint.value}
    </div>
  ) : null;
}
