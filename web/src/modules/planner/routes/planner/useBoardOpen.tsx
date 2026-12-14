/**
 * PlannerBoard, stage: The tab „Noch offen“, „Frist vorbei“, the band's days, the shown day and `?item=` looked for.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useEffect, useRef } from 'react';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, SelectionBar, GroupedList, ItemList, Tabs } from '@/ui';
import { allToday, later, takeOff } from '../../actions';
import type { BoardRow, OpenRow } from '../../board';
import { ThingRow } from '../../components/ThingRow';
import { topicBand } from '../../components/topicView';
import type { EntityRef } from '@/core/entitylinks/types';
import { openTabName } from '../../openLine';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { TAKE_OFF_AFTER, SPAN } from './constants';
import type { BoardRows } from './useBoardRows';

export function useBoardOpen(c: BoardRows) {
  const {
    bandDays,
    board,
    canAssign,
    canDone,
    data,
    dayPicking,
    done,
    doneButton,
    dueClock,
    expandOf,
    giveTopic,
    holdFocusRef,
    location,
    lockOf,
    lookForRef,
    lookSinceRef,
    mover,
    now,
    read,
    rowMenu,
    sayLine,
    selected,
    selecting,
    setChoice,
    setDayChosen,
    setDayPicking,
    setKeeping,
    setParams,
    setSayLine,
    setSelected,
    setSelecting,
    showSpreadOpen,
    shownDay,
    tab,
    titles,
    topicRefOf,
    topics,
  } = c;

  const openRows = data?.board.open ?? [];
  // The selection belongs to the tab and its rows: leaving the tab, or the tab emptying (a sync, an undo), ends it
  // (adjusting state during render).
  if ((tab !== 'open' || (data && openRows.length === 0)) && (selecting || selected.size > 0)) {
    setSelecting(false);
    setSelected(new Set());
  }
  const renderOpen = (row: OpenRow) => {
    const tick = !!row.entry && canDone(row.entry.moduleId);
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        reason=""
        whyOpen={false}
        dueClock={dueClock}
        // Under its day's head the row need not repeat the day; among the fixed things (several days) it says it.
        was={row.pinned ? row.date : undefined}
        // Package 3: tick, title, „war Mo“, lock and a move button – no ⋯; two taps to a day, also on the phone.
        menu={[]}
        // No day is in sight on this tab: `M` and the move button, no drag.
        draggable={mover(row, undefined)}
        expand={expandOf(row.unitId, row.entry)}
        lock={lockOf(row, row.date)}
        onMove={
          row.entry ? () => setChoice({ kind: 'move', entry: row.entry!, on: row.date }) : undefined
        }
        // Open for more than 14 days: the quiet offer to let it go back to „Noch ohne Tag“.
        onTakeOff={
          row.entry && data && row.date < addDaysStr(data.today, -TAKE_OFF_AFTER)
            ? () => void takeOff(row.entry!, titles)
            : undefined
        }
        select={
          selecting
            ? {
                selected: selected.has(row.unitId),
                onChange: (on) =>
                  setSelected((cur) => {
                    const next = new Set(cur);
                    if (on) next.add(row.unitId);
                    else next.delete(row.unitId);
                    return next;
                  }),
              }
            : undefined
        }
        onDone={tick ? () => done(row) : undefined}
        onLater={
          row.entry && canAssign(row.entry.moduleId)
            ? () => void later(row.entry!, titles)
            : undefined
        }
      />
    );
  };
  const openDates = [...new Set(openRows.filter((r) => !r.pinned).map((r) => r.date))].sort();
  const openFixed = openRows.filter((r) => r.pinned);
  // A row that was moved leaves this list: the focus goes to the next row's menu (or stays on the tabs), so
  // putting several things back one after another keeps its place.
  const openRef = useRef<HTMLDivElement>(null);
  const openSeen = useRef(openRows.length);
  useEffect(() => {
    if (tab === 'open' && openRows.length < openSeen.current) {
      // The next row's move button; when the list is empty now, the tab itself (the focus never falls to the page).
      const next =
        openRef.current?.querySelector<HTMLElement>('[data-row-move]') ??
        openRef.current?.parentElement?.querySelector<HTMLElement>('nav [aria-current="page"]');
      if (next && !openRef.current?.contains(document.activeElement)) next.focus();
    }
    openSeen.current = openRows.length;
  }, [tab, openRows.length]);
  /** The rows a group's „Alle“ selects (in the selection only). */
  const selectAll = (rows: readonly OpenRow[]) =>
    setSelected((cur) => new Set([...cur, ...rows.map((r) => r.unitId)]));
  const groupAction = (rows: readonly OpenRow[], label: string) =>
    selecting ? (
      <button
        type="button"
        className={styles.textLink}
        aria-label={tPlanner.open.selectGroup(label)}
        onClick={() => selectAll(rows)}
      >
        {tPlanner.open.selectGroupShort}
      </button>
    ) : undefined;
  // One entry per thing (a thing in parts has several rows; it moves whole).
  const openEntries = (rows: readonly OpenRow[]) => [
    ...new Map(rows.flatMap((r) => (r.entry ? [[r.itemKey, r.entry] as const] : []))).values(),
  ];
  // Only rows still in the tab count (a row that left by a sync or an undo is no part of the choice).
  const chosen = openRows.filter((r) => selected.has(r.unitId));
  const endSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const openBlock = (
    <div data-testid="planner-open" ref={openRef}>
      {openRows.length === 0 ? (
        <p className={styles.reason}>{tPlanner.open.empty}</p>
      ) : selecting ? (
        <SelectionBar count={new Set(chosen.map((r) => r.itemKey)).size} onCancel={endSelection}>
          <Button
            onClick={() => {
              const rows = chosen;
              setChoice({ kind: 'moveMany', entries: openEntries(rows), onDone: endSelection });
            }}
          >
            {tPlanner.open.moveSelected}
          </Button>
          {doneButton(openEntries(chosen), endSelection)}
          {(() => {
            const refs = openEntries(chosen)
              .map(topicRefOf)
              .filter((r): r is EntityRef => !!r);
            return refs.length ? (
              <Button variant="secondary" onClick={() => void giveTopic(refs, endSelection)}>
                {tPlanner.topic.menu}
              </Button>
            ) : null;
          })()}
        </SelectionBar>
      ) : (
        <div className={styles.openActions} data-testid="open-actions">
          <Button onClick={() => void allToday(openEntries(openRows), titles)}>
            {tPlanner.open.allToday}
          </Button>
          <Button variant="ghost" onClick={() => void showSpreadOpen()}>
            {tPlanner.suggest.look}
          </Button>
          <Button variant="ghost" onClick={() => setSelecting(true)}>
            {tPlanner.open.select}
          </Button>
        </div>
      )}
      {/* The selection's count lives in its bar; while nothing is chosen yet the bar is not there – the cancel is. */}
      {selecting && chosen.length === 0 ? (
        <p className={styles.openActions}>
          <Button variant="ghost" onClick={endSelection}>
            {t.actions.cancel}
          </Button>
        </p>
      ) : null}
      {openRows.length === 0 ? null : (
        <GroupedList
          listId="planner-open"
          groups={[
            ...(openFixed.length
              ? [
                  {
                    id: 'fixed',
                    label: tPlanner.open.fixedGroup,
                    count: openFixed.length,
                    countHidden: true,
                    ...(selecting
                      ? { action: groupAction(openFixed, tPlanner.open.fixedGroup) }
                      : {}),
                    children: <ItemList>{openFixed.map(renderOpen)}</ItemList>,
                  },
                ]
              : []),
            ...openDates.map((date) => {
              const rows = openRows.filter((r) => !r.pinned && r.date === date);
              const label = `${dayName(date)} ${formatDay(date, 'd.')}`;
              return {
                id: date,
                label,
                count: rows.length,
                countHidden: true,
                ...(selecting ? { action: groupAction(rows, label) } : {}),
                children: <ItemList>{rows.map(renderOpen)}</ItemList>,
              };
            }),
          ]}
        />
      )}
    </div>
  );
  // The tab says that something is there by naming the days, never with a count.
  const tabs = (
    <Tabs
      label={tPlanner.tabs.label}
      value={tab}
      options={[
        { value: 'plan', label: tPlanner.tabs.plan },
        {
          value: 'open',
          // That something is there: a quiet dot, never a count; the name says it in words („… Dinge von Mo, Di“).
          label: tPlanner.tabs.open,
          ...(openRows.length ? { mark: true, name: openTabName(openRows) } : {}),
        },
      ]}
      onChange={(next) =>
        setParams(
          (p) => {
            const q = new URLSearchParams(p);
            if (next === 'open') q.set('tab', 'open');
            else q.delete('tab');
            return q;
          },
          { replace: true, state: location.state },
        )
      }
    />
  );

  // A row of „Frist vorbei“: the one row form, neutral; it sits on no day, so no tick, no „Später“, no duration.
  const renderLate = (row: BoardRow) => {
    const menu = rowMenu(row, undefined, undefined, { late: true });
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        reason=""
        whyOpen={false}
        dueClock={dueClock}
        menu={menu}
        noDuration
        draggable={mover(row, menu)}
        expand={expandOf(row.unitId, row.entry)}
      />
    );
  };

  const waiting = board?.waiting ?? [];
  const late = board?.late ?? [];
  const overflow = data?.last?.today === data?.today ? (data?.last?.overflowMin ?? 0) : 0;
  // The week from today decides what the page says about itself (four weeks are read for the views, package 4).
  const nothingPlanned =
    board !== undefined && board.days.slice(0, SPAN).every((d) => d.rows.length === 0);
  // Things on passed days („Noch offen“) or in a later week are no empty plan: the first-start state would say
  // he has nothing.
  const openCount = board?.open.length ?? 0;
  const boardEmpty =
    nothingPlanned &&
    !!board?.days.every((d) => d.rows.length === 0) &&
    waiting.length === 0 &&
    late.length === 0 &&
    openCount === 0;
  // With a topic shown the band's bars carry only its things (hand-off 11, `bar`); the face, hatch, name and drop
  // preview keep the whole day („the day is as full as it is“), as the sheet's „frei“ does.
  const bandTiles =
    topics.filter && bandDays
      ? topicBand(bandDays, read?.view ?? read?.board.days ?? [])
      : bandDays;
  /** The week in view from today on („Zeiten dieser Woche“, the context column). */
  const viewWeek = bandDays?.filter((d) => d.date >= (data?.today ?? now)).slice(0, SPAN);

  // `?item=<rowKey>` (the mark „Im Plan · Mi“ of any module, `core/entitylinks/PlanMark.tsx`): that row is brought into
  // view and gets the focus once the board shows it – on the day of `?day=`, in „Noch offen“ with `?tab=open`, or under
  // „Noch ohne Tag“, which unfolds for it. Read once, the other parameters are cleared as before.
  useEffect(() => {
    // For a moment after the jump the board may still draw its rows anew (a slow device): while nothing else holds
    // the focus, it goes back to the row – never taken from anything the person focused (UI timing only).
    const held = holdFocusRef.current;
    if (held && performance.now() < held.until) {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost)
        document
          .querySelector<HTMLElement>(`[data-row-key="${CSS.escape(held.key)}"] [data-row]`)
          ?.focus({ preventScroll: true });
    }
    // Once what holds the row is drawn: the day sheet on „Plan“, the board's open rows on „Noch offen“.
    if (!lookForRef.current || !(tab === 'open' ? data : shownDay)) return;
    const rows = [
      ...document.querySelectorAll<HTMLElement>(
        `[data-row-key="${CSS.escape(lookForRef.current)}"]`,
      ),
    ];
    // A copy in sight first (a row can be drawn twice, the band beside the sheet); else the one in a folded group.
    const row = rows.find((r) => !r.closest('[hidden]')) ?? rows[0];
    // The rows arrive with the board's reads: a short wait for the row before it counts as gone (UI timing only).
    lookSinceRef.current ??= performance.now();
    if (!row && performance.now() - lookSinceRef.current < 3000) return;
    // Asked once: the board is drawn, so a row that is not there (taken off meanwhile) is not waited for longer.
    const key = lookForRef.current;
    lookForRef.current = undefined;
    if (!row) return;
    holdFocusRef.current = { key, until: performance.now() + 2000 };
    const bring = () => {
      row.scrollIntoView?.({ block: 'center' });
      row.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
    };
    // A row in a folded group („Noch ohne Tag“, the foot of the sheet): the group opens as by his tap, and the row is
    // brought into view once it is shown (planner hub 2, package 10b – the mark's M3).
    const fold = row.closest<HTMLElement>('[hidden]');
    if (fold) {
      fold
        .closest('section')
        ?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')
        ?.click();
      requestAnimationFrame(bring);
    } else bring();
  });
  /** „Nur das hier …“ (use case „Tag kippt“): tick what stays on the day, the rest goes in one move. */
  const startKeep = (date: string) => {
    setDayChosen(new Set());
    setKeeping(true);
    setDayPicking(date);
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  };
  // The day selection belongs to the shown day of the tab „Plan“: another day or the other tab ends it (adjusting
  // state during render).
  if (dayPicking && (tab !== 'plan' || (shownDay && shownDay.date !== dayPicking))) {
    setDayPicking(undefined);
    setDayChosen(new Set());
    setKeeping(false);
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  }
  const endDayPick = () => {
    setDayPicking(undefined);
    setDayChosen(new Set());
    setKeeping(false);
    // The sentence's hint („Mit „Nur das hier“ wählst du …“) goes with the selection it pointed to.
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  };

  return {
    ...c,
    bandTiles,
    boardEmpty,
    endDayPick,
    late,
    nothingPlanned,
    openBlock,
    openCount,
    openRows,
    overflow,
    renderLate,
    startKeep,
    tabs,
    viewWeek,
    waiting,
  };
}

export type BoardOpen = ReturnType<typeof useBoardOpen>;
