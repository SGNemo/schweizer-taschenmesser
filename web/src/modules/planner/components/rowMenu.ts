import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { areaOfPileId } from '@/core/modules/pile';
import { unpile } from '../pileSwitch';
import { hasOpenSteps, STEPS_FRESH, stepsPath } from './steps';
import { planLength } from '../schema';
import { dayName } from '@/core/plan/explain';
import { t } from '@/strings';
import type { RowMenuItem } from '@/ui';
import {
  exclude,
  include,
  later,
  markDone,
  markDue,
  setLocked,
  sourceAbilities,
  type SourceAbility,
  unmarkDue,
} from '../actions';
import type { BoardRow, WaitingRow } from '../board';
import { beginPlanFocus, planFocusPath } from '../focus';
import type { RowChoiceState } from './RowChoice';
import { tPlanner } from '@/strings.planner';

/** Which sources take a tick, „Später“, „Als Pause …“ or „Dauer …“ (an invoice, a cancellation: no – that stays in its module). */
/** The length „Dauer …“ starts on: the one the row shows (a measured one too, package 8). */
const currentLength = (
  row: { item?: Parameters<typeof planLength>[0] },
  e: { durationMin?: number | undefined },
): number | undefined => planLength(row.item, e.durationMin);

export function useAbilities() {
  const [abilities, setAbilities] = useState<Record<string, SourceAbility>>();
  useEffect(() => {
    let live = true;
    void sourceAbilities().then((a) => live && setAbilities(a));
    return () => {
      live = false;
    };
  }, []);
  return {
    // Until they are known every source counts as able (no jump for ToDo rows); `markDone` checks again.
    canDone: (moduleId: string) => abilities?.[moduleId]?.done ?? true,
    canAssign: (moduleId: string) => abilities?.[moduleId]?.assign ?? true,
    // Shown only once the source is known to take them (a missing ability hides, never offers in vain).
    canRemove: (moduleId: string) => abilities?.[moduleId]?.remove === true,
    canEstimate: (moduleId: string) => abilities?.[moduleId]?.estimate === true,
    canSplit: (moduleId: string) => abilities?.[moduleId]?.split === true,
    /** „Schritt dazu“ in the open row (QA 7 W4): only a source with `onStepAdd`. */
    canStepAdd: (moduleId: string) => abilities?.[moduleId]?.stepAdd === true,
    canLater: (moduleId: string) => abilities?.[moduleId]?.later === true,
    /** The sources answered (the pass waits for it: its counts are what is written). */
    ready: !!abilities,
  };
}

export type Abilities = ReturnType<typeof useAbilities>;

/**
 * Builds the ⋯ menu of a row; `date` = the row's day (a waiting row has none: then today, named). The steps of
 * every day come first („Los“, „Verschieben …“, „Später“, „Dauer …“, „Aufteilen …“), the rest under „Mehr“ (QA 7
 * P14: a second level „Mehr …“, nested by `withLinks`). `tick`: the row's lead is the tick, so „Erledigt“ is not said
 * twice. The row adds its action's word in front and its links under „Verknüpft“ (`ThingRow`, K1b).
 */
export function useRowMenu(ctx: {
  today: string | undefined;
  titles: Record<string, string>;
  abilities: Abilities;
  why: string | undefined;
  setWhy: (unitId: string | undefined) => void;
  setChoice: (choice: RowChoiceState) => void;
  /**
   * T12 / T1 of a thing (package 11): the page decides – only a linkable source, never a pile row. Empty: none here.
   */
  topic?: (entry: NonNullable<(BoardRow | WaitingRow)['entry']>) => RowMenuItem[];
}) {
  const navigate = useNavigate();
  const { titles, abilities, why, setWhy, setChoice } = ctx;
  return (
    row: BoardRow | WaitingRow,
    date?: string,
    reason?: string,
    opts: {
      tick?: boolean;
      late?: boolean;
      open?: boolean;
      /** The row shows no lock control (phone, not „fest“): „Bleibt am {Tag}“ stays in ⋯ (behind „Mehr …“). */
      lockInMenu?: boolean;
    } = {},
  ): RowMenuItem[] => {
    const e = row.entry;
    if (!e || !ctx.today) return [];
    // A pile (package 2): Verschieben …, Dauer …, Fest, „Wieder einzeln zeigen“ (P11) – no „Nicht planen“, no tick;
    // the way out is P11 or the switch.
    const pileArea = e.moduleId === 'planner' && e.kind === 'pile' ? areaOfPileId(e.id) : undefined;
    if (pileArea)
      return [
        {
          id: 'move',
          label: t.planner.row.move,
          shortcut: 'M',
          onSelect: () => setChoice({ kind: 'move', entry: e, ...(date ? { on: date } : {}) }),
        },
        {
          id: 'estimate',
          label: t.planner.row.estimate,
          onSelect: () =>
            setChoice({
              kind: 'estimate',
              entry: e,
              current: currentLength(row, e) ?? row.minutes,
            }),
        },
        ...(date && 'pinned' in row && !row.pinned
          ? [
              {
                id: 'pin',
                label: t.planner.row.pin(dayName(date)),
                onSelect: () => void setLocked(e, true, titles),
              },
            ]
          : []),
        {
          id: 'unpile',
          label: t.planner.pile.unpile,
          onSelect: () => void unpile(pileArea),
        },
      ];
    // „Frist vorbei“: the thing sits on no day, so nothing here moves, nails or orders it. What is left:
    // open it, or take it out of the plan.
    if (opts.late)
      return [
        { id: 'open', label: t.planner.row.open, onSelect: () => void navigate(e.to) },
        { id: 'exclude', label: t.planner.row.exclude, onSelect: () => void exclude(e, titles) },
      ];
    // A fixed block (S4): its day and time are the source's – nothing here moves, nails, orders or dates it. What is
    // left: its length (the source's own), take it out of the plan, open it.
    if (e.fixed && 'fixed' in row && row.fixed)
      return [
        ...(abilities.canDone(e.moduleId) && !opts.tick
          ? [{ id: 'done', label: t.planner.row.done, onSelect: () => void markDone(e, titles) }]
          : []),
        ...(abilities.canEstimate(e.moduleId)
          ? [
              {
                id: 'estimate',
                label: t.planner.row.estimate,
                onSelect: () =>
                  setChoice({
                    kind: 'estimate',
                    entry: e,
                    ...(currentLength(row, e) !== undefined
                      ? { current: currentLength(row, e)! }
                      : {}),
                  }),
              },
            ]
          : []),
        {
          id: 'exclude',
          label: t.planner.row.exclude,
          group: t.planner.row.more,
          onSelect: () => void exclude(e, titles),
        },
        { id: 'open', label: t.planner.row.open, onSelect: () => void navigate(e.to) },
      ];
    const day = date ?? ctx.today;
    // A deadline or a break is set for today or later: a row of a passed day (today's plan rest, QA 8 H3) proposes today.
    const ahead = day < ctx.today ? ctx.today : day;
    const hard = row.item?.due?.hard === true;
    // A deadline the source holds (invoice, cancellation) is not the planner's to lift or set.
    const sourceHard = e.due?.hard === true;
    const excluded = row.item?.excluded === true;
    const open = why === row.unitId;
    const top: RowMenuItem[] = [
      // B3 „Los“ first (package 5a): a thing with a step left opens the focus page in step mode.
      ...(hasOpenSteps(e)
        ? [
            {
              id: 'go',
              label: tPlanner.steps.go,
              onSelect: () => void navigate(stepsPath(row.unitId), STEPS_FRESH),
            },
          ]
        : []),
      // „Verschieben …“ first (package 5; also `M` on the row and dragging): the day chips; the thing lies on the chosen
      // day from then on, nothing else moves.
      ...(excluded
        ? []
        : [
            {
              id: 'move',
              label: t.planner.row.move,
              shortcut: 'M',
              onSelect: () =>
                setChoice({
                  kind: 'move',
                  entry: e,
                  ...(date ? { on: date } : {}),
                }),
            },
          ]),
      // „Erinnern um …“ (planner reminders): a time on the row's day; a waiting thing is laid on today with it.
      ...(excluded
        ? []
        : [
            {
              id: 'remind',
              label: tPlanner.remind.menu,
              onSelect: () =>
                setChoice({
                  kind: 'remind',
                  entry: e,
                  date: ahead,
                  ...('remindAt' in row && row.remindAt ? { current: row.remindAt } : {}),
                  ...('remindLoud' in row && row.remindLoud ? { loud: true as const } : {}),
                }),
            },
          ]),
      ...(abilities.canDone(e.moduleId) && !opts.tick
        ? [{ id: 'done', label: t.planner.row.done, onSelect: () => void markDone(e, titles) }]
        : []),
      ...(abilities.canAssign(e.moduleId)
        ? [{ id: 'later', label: t.planner.row.later, onSelect: () => void later(e, titles) }]
        : []),
      ...(abilities.canEstimate(e.moduleId)
        ? [
            {
              id: 'estimate',
              label: t.planner.row.estimate,
              onSelect: () =>
                setChoice({
                  kind: 'estimate',
                  entry: e,
                  ...(currentLength(row, e) !== undefined
                    ? { current: currentLength(row, e)! }
                    : {}),
                }),
            },
          ]
        : []),
    ];
    const more: RowMenuItem[] = [
      // „Aufteilen …“ leads „Mehr“ since „Erinnern um …“ took its place on the first level (planner reminders: the
      // first level keeps at most six entries, QA 7 P14).
      // „Aufteilen …“ (use case „Tag kippt“, P1; was „Kleiner machen …“): the first step today, the rest its own thing.
      ...(abilities.canSplit(e.moduleId)
        ? [
            {
              id: 'smaller',
              label: tPlanner.smaller.menu,
              onSelect: () =>
                setChoice({
                  kind: 'smaller',
                  entry: e,
                  estimate: abilities.canEstimate(e.moduleId),
                  // The length the row shows: the split measures against the same one (`makeSmaller`).
                  ...(currentLength(row, e) !== undefined ? { whole: currentLength(row, e)! } : {}),
                }),
            },
          ]
        : []),
      // T12 „Thema: Umzug“ and T1 „Thema …“ (package 11) follow.
      ...(ctx.topic?.(e) ?? []),
      // „Tagesabschnitt …“ (package 4b; behind „Mehr …“ since QA 7 P14): one entry, the choice opens in `RowChoice`; only on a row of a day
      // (a waiting row has no day to order in yet).
      ...(date
        ? [
            {
              id: 'dayPart',
              label: t.planner.row.dayPart,
              onSelect: () =>
                setChoice({
                  kind: 'part',
                  entry: e,
                  ...(row.item?.part ? { current: row.item.part } : {}),
                }),
            },
          ]
        : []),
      ...(excluded
        ? [{ id: 'include', label: t.planner.row.include, onSelect: () => void include(e, titles) }]
        : [
            // „fest“ is the lock on the row itself (one tap, `ThingRow`). Where the row shows no lock (the phone's stimulus
            // budget keeps it for rows that are „fest“), locking stays here.
            // Not on today's plan rest (QA 8 H3): „Bleibt am Mo“ would keep it on a day that has passed.
            ...(opts.lockInMenu &&
            'pinned' in row &&
            !row.pinned &&
            !('restFrom' in row && row.restFrom)
              ? [
                  {
                    id: 'pin',
                    label: t.planner.row.pin(dayName(day)),
                    onSelect: () =>
                      void setLocked(
                        e,
                        true,
                        titles,
                        'derived' in row && row.derived ? day : undefined,
                      ),
                  },
                ]
              : []),
            {
              id: 'exclude',
              label: t.planner.row.exclude,
              onSelect: () => void exclude(e, titles),
            },
          ]),
      ...(sourceHard
        ? []
        : [
            hard
              ? {
                  id: 'unmarkDue',
                  label: t.planner.row.unmarkDue,
                  onSelect: () => void unmarkDue(e, titles),
                }
              : {
                  id: 'markDue',
                  label: t.planner.row.markDueOn(dayName(e.due?.date ?? ahead)),
                  onSelect: () => void markDue(e, e.due?.date ?? ahead, titles),
                },
          ]),
      ...(abilities.canRemove(e.moduleId)
        ? [
            {
              id: 'asBreak',
              label: t.planner.row.asBreak,
              onSelect: () => setChoice({ kind: 'break', entry: e, date: ahead }),
            },
          ]
        : []),
      ...(reason
        ? [
            {
              id: 'why',
              label: t.planner.row.why,
              checked: open,
              onSelect: () => setWhy(open ? undefined : row.unitId),
            },
          ]
        : []),
      ...(date
        ? [
            {
              id: 'focus',
              label: t.planner.row.focus,
              onSelect: () => {
                const title =
                  row.of > 1
                    ? `${row.title} · ${t.planner.row.part(row.k + 1, row.of)}`
                    : row.title;
                void beginPlanFocus({ unitId: row.unitId, title, minutes: row.minutes }).then(() =>
                  navigate(planFocusPath(row.unitId)),
                );
              },
            },
          ]
        : []),
      { id: 'open', label: t.planner.row.open, onSelect: () => void navigate(e.to) },
    ];
    return [
      ...top,
      ...more.map((item, i) => (i === 0 ? { ...item, group: t.planner.row.more } : item)),
    ];
  };
}
