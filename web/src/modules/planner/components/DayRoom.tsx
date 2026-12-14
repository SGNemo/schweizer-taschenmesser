import {
  Fragment,
  type ReactNode,
  type Ref,
  type TouchEvent,
  useContext,
  useId,
  useRef,
} from 'react';
import { clock, isOver, timeLeft, type FocusSession } from '@/core/focus/session';
import { useNow } from '@/core/focus/useNow';
import { t } from '@/strings';
import { formatDay } from '@/core/time/dates';
import { Card, Icon, IconButton, type IconName, ItemList } from '@/ui';
import type { BoardBlocker, BoardDay, BoardRow } from '../board';
import { pickHint, roomParts, ROOM_ROWS, type HintCandidate } from '../room';
import { AppointmentLinks } from './appointmentLinks';
import { BlockRow } from './DayPage';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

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
  renderRow,
  renderBlocker,
  bar,
  headEnd,
  titleRef,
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
  stage,
  startActions,
  closed,
  preview,
  waiting,
}: {
  day: BoardDay;
  renderRow: (row: BoardRow, next: boolean) => ReactNode;
  renderBlocker?: (blocker: BoardBlocker) => ReactNode;
  /** The room bar's controls: previous day (not on today), next day („Heute“ and the way up are the page's view switch). */
  bar: { onPrev?: () => void; onNext: () => void };
  /** At the bar's end (the page's ⋯ on the phone). */
  headEnd?: ReactNode;
  titleRef?: Ref<HTMLHeadingElement>;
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
  /**
   * The round, „Los“ or the round's choice at a row (package 1b): that row stands as the next step while it is shown – a
   * view only, nothing is reordered – and the stage stands under it in the card, in place of its actions.
   */
  stage?: { unitId: string; node: ReactNode };
  /** „Anfangen · 5 Min“ / „Los“ under the next step (today only; package 1b). */
  startActions?: ReactNode;
  /**
   * „Tag abgeschlossen.“ (package 5, COPY D7/D8): the day was closed on this device. It stands in the next step's
   * place; rows left on today stay listed and can be ticked, without a next step.
   */
  closed?: ReactNode;
  /** A proposal's preview („Vorschlag ansehen“, QA 7 P15): above the day, under its bar. */
  preview?: ReactNode;
  /** „Noch ohne Tag“, folded (QA 7 P15, direction B): under the day's rows, its „Vorschlag ansehen“ with it. */
  waiting?: ReactNode;
}) {
  const id = useId();
  const laterRef = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | undefined>(undefined);
  // A day with nothing of its own and only the plan rest (QA 8 H3) shows the rest as one line, not as a next-step card:
  // the appointments and routines stay on the first screen. „n offen von früher“ opens it (the same fold as „n weitere“).
  const restOnly =
    !closed &&
    !unfolded &&
    !selection &&
    !stage &&
    (day.rest?.length ?? 0) > 0 &&
    day.rows.every((r) => r.fixed);
  const whole = roomParts(restOnly ? { ...day, rest: undefined } : day);
  // A closed day has no next step: every open row stands under „Heute noch“ (view only, nothing is reordered).
  const base = closed
    ? { ...whole, next: undefined, later: [...(whole.next ? [whole.next] : []), ...whole.later] }
    : whole;
  // The row of a round shown is the next step for the round's duration (view only).
  const staged = stage ? base.later.find((r) => r.unitId === stage.unitId) : undefined;
  const parts = staged
    ? {
        ...base,
        next: staged,
        later: [...(base.next ? [base.next] : []), ...base.later.filter((r) => r !== staged)],
      }
    : base;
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
  // The plan rest (QA 8 H3) stands behind „n weitere“ until it is opened: a long rest never pushes the day's own
  // things, the routines and the fixed times out of sight (the next step may still be a rest row on an empty day).
  const restKeys = new Set((day.rest ?? []).map((r) => r.unitId));
  const closedUp = !unfolded && !selection;
  const inSight = closedUp ? later.filter((r) => !restKeys.has(r.unitId)) : later;
  const capped = closedUp && inSight.length > room;
  const shownLater = capped ? inSight.slice(0, room) : inSight;
  const hiddenCount = later.length - shownLater.length;
  const folded = closedUp && hiddenCount > 0;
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
    ? tPlanner.room.laterToday
    : tPlanner.sheet.thenFold(later.length).split(' · ')[0]!;
  const nextLabel = `${id}-next`;
  const laterLabel = `${id}-later`;
  const fixedLabel = `${id}-fixed`;
  // The look (planner-day-look LOOK §1): the room bar; on the desktop two visual columns in DOM order – the hint, the
  // next step and „Heute noch“ on the left, the fixed times, routines and „Geschafft“ on the right; one column on the
  // phone. Tone steps only: white cards, sunken fixed times and hints.
  return (
    <div
      role="group"
      aria-labelledby={`${id}-title`}
      className={styles.room}
      data-testid={`day-${day.date}`}
      data-room=""
      data-today={day.isToday}
      data-off={day.off}
      onTouchStart={onSwipe ? onTouchStart : undefined}
      onTouchEnd={onSwipe ? onTouchEnd : undefined}
    >
      {/* Where you are – the date with the „Heute“ chip – and ‹ › as a pair. The way up to the week is the page's view
      switch above („Tag | Woche | 4 Wochen“, the same place as in the overview). */}
      <div className={styles.roomBar} data-testid="room-nav">
        <span className={styles.roomWhere}>
          <h2
            id={`${id}-title`}
            className={styles.roomDate}
            ref={titleRef}
            tabIndex={titleRef ? -1 : undefined}
          >
            {formatDay(day.date, 'EEEE, d. MMMM')}
          </h2>
          {day.isToday ? <span className={styles.roomChip}>{tPlanner.room.today}</span> : null}
        </span>
        <span className={styles.roomPager}>
          {bar.onPrev ? (
            <IconButton
              className={styles.bandControl}
              label={tPlanner.room.prevDay}
              onClick={bar.onPrev}
            >
              <Icon name="chevronLeft" size={20} />
            </IconButton>
          ) : null}
          <IconButton
            className={styles.bandControl}
            label={tPlanner.room.nextDay}
            onClick={bar.onNext}
          >
            <Icon name="chevronRight" size={20} />
          </IconButton>
        </span>
        <span className={styles.roomSpacer} />
        {headEnd ? <span className={styles.roomEnd}>{headEnd}</span> : null}
      </div>
      {selection}
      {preview}
      <div className={styles.roomCols}>
        <div className={styles.roomCol}>
          {top}
          {hint}
          <section aria-labelledby={nextLabel} data-testid="room-next">
            <h3 id={nextLabel} className={styles.caps}>
              {tPlanner.room.next}
            </h3>
            {parts.next ? (
              <Card className={styles.roomHero}>
                <ItemList label={tPlanner.room.next}>{renderRow(parts.next, true)}</ItemList>
                {stage && stage.unitId === parts.next.unitId ? stage.node : startActions}
              </Card>
            ) : closed ? (
              <div className={styles.roomEmpty} data-testid="room-closed">
                {closed}
              </div>
            ) : (
              <div className={styles.roomEmpty}>
                {restOnly ? (
                  <button
                    type="button"
                    className={`${styles.fold} ${styles.more}`}
                    data-testid="room-rest-fold"
                    onClick={onUnfold}
                  >
                    <Icon name="chevronDown" size={16} />
                    {tPlanner.room.restFold(day.rest!.length)}
                  </button>
                ) : (
                  empty
                )}
              </div>
            )}
          </section>
          {shownLater.length > 0 || folded ? (
            <section aria-labelledby={laterLabel} data-testid="room-later">
              <h3 id={laterLabel} className={styles.caps}>
                {laterWord}
                <span className={styles.capsCount}>{` · ${later.length}`}</span>
              </h3>
              <Card className={styles.roomList}>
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
                        rows?.item(shownLater.length)?.focus();
                      });
                    }}
                  >
                    <Icon name="chevronDown" size={16} />
                    {tPlanner.sheet.more(hiddenCount)}
                  </button>
                ) : null}
              </Card>
            </section>
          ) : null}
          {hints}
          {waiting}
        </div>
        <div className={styles.roomCol}>
          {/* No picture here (QA round 7): the column's room goes to the fixed times and deadlines. */}
          {blocks.length > 0 ? (
            <section aria-labelledby={fixedLabel} data-testid="room-fixed">
              <h3 id={fixedLabel} className={styles.caps}>
                {tPlanner.room.fixedTimes}
              </h3>
              {/* Sunken rows on the page's ground (LOOK §1 „Feste Zeiten“): no card around them. */}
              <ul className={styles.roomFixed} aria-label={tPlanner.room.fixedTimes}>
                {blocks.map((b) => (
                  <Fragment key={b.key}>{b.node}</Fragment>
                ))}
              </ul>
            </section>
          ) : null}
          {routines}
          {done}
        </div>
      </div>
    </div>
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

/**
 * One hint line of the room (planner-day-look LOOK §1 „Hint“): 44 px, sunken; an icon, the sentence, one text action
 * (the overload line: two). Overload keeps the warning ink with its icon – never colour alone.
 */
export function HintLine({
  icon,
  text,
  action,
  second,
  close,
  warn,
  testId,
}: {
  icon: IconName;
  text: string;
  action?: { label: string; onClick: () => void };
  /** A second text action after the first (QA 7 P5: „Rest verteilen · Nur das hier …“ on the overload line). */
  second?: { label: string; onClick: () => void };
  /** ✕ at the line's end (the routines offer, package 2a): ends the hint on this device. */
  close?: { label: string; onClick: () => void };
  warn?: boolean;
  testId?: string;
}) {
  return (
    <p
      className={warn ? `${styles.roomHint} ${styles.roomHintWarn}` : styles.roomHint}
      data-testid={testId}
    >
      <Icon name={icon} size={18} />
      {/* The sentence, then its actions (calm depth): each action stays whole; the group wraps only between actions. */}
      <span className={styles.hintBody}>
        <span>{text}</span>
        {action || second ? (
          <span className={styles.hintActions}>
            {/* The gap parts the sentence from the actions; „·“ stands only between two actions. */}
            {action ? (
              <button type="button" className={styles.textLink} onClick={action.onClick}>
                {action.label}
              </button>
            ) : null}
            {second ? (
              <>
                {action ? <span aria-hidden="true">{'\u00a0· '}</span> : null}
                <button type="button" className={styles.textLink} onClick={second.onClick}>
                  {second.label}
                </button>
              </>
            ) : null}
          </span>
        ) : null}
      </span>
      {close ? (
        <button
          type="button"
          className={styles.hintClose}
          aria-label={close.label}
          onClick={close.onClick}
        >
          <Icon name="close" size={16} />
        </button>
      ) : null}
    </p>
  );
}

/**
 * „Läuft: {title} · 12:40 · Zur Runde“ (planner-day-look COPY L4): a round that is not shown here – of another thing,
 * or folded away with Esc. Its own clock, so the page does not draw itself anew every second.
 */
export function RoundLine({ session, onOpen }: { session: FocusSession; onOpen: () => void }) {
  const tick = useNow(1000, true);
  const time = isOver(session, tick) ? t.focus.mode.indicatorOver : clock(timeLeft(session, tick));
  return (
    <HintLine
      icon="clock"
      testId="room-round-line"
      text={tPlanner.room.running(session.title, time)}
      action={{ label: tPlanner.room.toRound, onClick: onOpen }}
    />
  );
}
