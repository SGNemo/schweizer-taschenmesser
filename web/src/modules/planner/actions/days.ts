/** The days themselves: setup, available time, windows, blockers, week templates and plan ops. */
import { randomId } from '@/core/db/util';
import { formatMinutes } from '@/core/i18n/format';
import { dayName } from '@/core/plan/explain';
import { spanMin, windowText, type TimeWindow } from '@/core/plan/windows';
import { saveCaptures, targetFor } from '@/quickCapture/targets';
import type { PlanOp } from '@/core/plan/instructions';
import { setSettings } from '@/core/settings/settings';
import type { SetupThing } from '../daySetup';
import { dayRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import type { PlanDayRow } from '../schema';
import { dayEndLabel, DEFAULT_PLANNER_SETTINGS, PLANNER_SCOPE } from '../settings';
import { tPlanner } from '@/strings.planner';
import { act, itemPatch, layOn, source } from './run';

/** The stored day row of a date with `patch` applied (created when missing). */
export async function dayPatch(date: string, patch: Partial<PlanDayRow>): Promise<void> {
  const row = await dayRepo.get(date);
  const data: PlanDayRow = {
    date,
    blockers: row?.blockers ?? [],
    ...(row?.availableMin !== undefined ? { availableMin: row.availableMin } : {}),
    ...(row?.note ? { note: row.note } : {}),
    ...(row?.from && row.to ? { from: row.from, to: row.to } : {}),
    ...patch,
  };
  const clean = Object.fromEntries(
    Object.entries(data).filter(([, v]) => v !== undefined),
  ) as PlanDayRow;
  await putRow(dayRepo, date, clean);
}

export const AVAILABLE_STEP = 30;

/**
 * „Übernehmen“ of „Tage einteilen“: the chosen minutes of the shown days (day rows only, never the weekday
 * settings), the dump's things through the quick-capture targets, each line as the capture reads it (one batch, all or nothing; „bis So“
 * makes the planner item's deadline hard, as in the field), the „Tagesende“ when one was chosen (a setting for every
 * day, package 6) and the run – one undoable action, one toast
 * „Eingeplant: Sa, So, Mo · Rückgängig“. A day that was not touched keeps what it had. `reshuffle` (a day gained
 * time, W10): the run distributes anew, so the day takes things – the sheet's preview showed every move.
 */
export function applyDaySetup(
  days: readonly { date: string; min: number }[],
  things: readonly SetupThing[],
  shown: readonly string[],
  titles: Record<string, string>,
  reshuffle = false,
  dayEnd?: string,
  /** The sheet's proposal lays something (what waited without a day, package 6). */
  proposes = false,
) {
  // Only a day end chosen: the toast says that, not „Eingeplant: …“ (nothing was planned).
  const onlyDayEnd =
    dayEnd !== undefined && days.length === 0 && things.length === 0 && !reshuffle && !proposes;
  const lead = !onlyDayEnd
    ? tPlanner.toast.planned(shown.map(dayName).join(', '))
    : dayEnd
      ? tPlanner.daySetup.dayEndSet(dayEndLabel(dayEnd))
      : tPlanner.daySetup.dayEndCleared;
  return act(
    lead,
    lead,
    titles,
    async () => {
      // „Tagesende festlegen“ (package 6): the one setting for every day, a recorded write, so the undo takes it back.
      if (dayEnd !== undefined)
        await setSettings(PLANNER_SCOPE, { dayEnd }, DEFAULT_PLANNER_SETTINGS);
      for (const d of days)
        await dayPatch(d.date, { availableMin: Math.max(0, Math.min(1440, d.min)) });
      if (things.length === 0) return undefined;
      // Ids in line order: ToDos saved in the same millisecond tie on their age and the engine then
      // breaks the tie by id – sorted, the plan keeps the order the preview showed. Every other line goes
      // through its own quick-capture target, as the capture saves it (W23): a Termin, a reminder (`once`),
      // a break („Pause …“: a blocker of its day) – no id, no ToDo. All of it is recorded in this one action.
      const ids = things.map(() => randomId()).sort();
      await saveCaptures(
        things.map((th, i) =>
          th.type === 'todo'
            ? { type: th.type, fields: th.fields, id: ids[i] }
            : { type: th.type, fields: th.fields },
        ),
        things.map((th) => th.fields.title).join('\n'),
      );
      const moduleId = targetFor('todo').moduleId;
      for (const [i, th] of things.entries()) {
        if (!th.hardDue || th.type !== 'todo') continue;
        await putRow(itemRepo, itemKeyOf(moduleId, ids[i]!), {
          source: { module: moduleId, id: ids[i]! },
          due: {
            date: th.hardDue,
            hard: true,
            ...(th.hardDueTime ? { time: th.hardDueTime } : {}),
          },
          order: 0,
        });
      }
      return {
        loose: things.flatMap((th, i) =>
          th.type === 'todo' ? [itemKeyOf(moduleId, ids[i]!)] : [],
        ),
      };
    },
    // „Tage einteilen“ spreads the typed things and what has no day yet; `reshuffle` (a day gained time) hands
    // over everything that is not „fest“ – the sheet's preview showed exactly that.
    { leadOnly: true, reshuffle, ops: [{ op: 'replan', reshuffle }] },
  );
}

export const setAvailable = (date: string, min: number, titles: Record<string, string>) =>
  act(
    tPlanner.day.available,
    min === 0
      ? tPlanner.toast.dayOff(dayName(date))
      : tPlanner.toast.available(dayName(date), formatMinutes(min, { compact: true })),
    titles,
    () => dayPatch(date, { availableMin: Math.max(0, Math.min(1440, min)) }),
  );

/** „Zeit wieder einplanen“: drops the day's own value, the weekday setting applies again. */
export const clearAvailable = (date: string, titles: Record<string, string>) =>
  act(tPlanner.day.dayOn, tPlanner.toast.dayOn(dayName(date)), titles, () =>
    dayPatch(date, { availableMin: undefined }),
  );

/** A blocker; with `times` ('HH:mm', from before to) it also keeps that stretch of the window free, its minutes = to − from. */
export const addBlocker = (
  date: string,
  label: string,
  min: number,
  titles: Record<string, string>,
  times?: { from: string; to: string },
) =>
  act(tPlanner.day.addBlocker, tPlanner.toast.blockerAdded, titles, async () => {
    const row = await dayRepo.get(date);
    const span = times ? spanMin(times) : undefined;
    const blocker =
      times && span !== undefined
        ? { id: randomId(), label, min: span, from: times.from, to: times.to }
        : { id: randomId(), label, min };
    await dayPatch(date, { blockers: [...(row?.blockers ?? []), blocker] });
  });

/** The day's own time window (package 5); the minutes stay as they are. */
export const setWindow = (date: string, window: TimeWindow, titles: Record<string, string>) =>
  act(tPlanner.day.window, tPlanner.toast.window(dayName(date), windowText(window)), titles, () =>
    dayPatch(date, { from: window.from, to: window.to }),
  );

/** Drops the day's own window: the weekday's window of the settings (or none) applies again. */
export const clearWindow = (date: string, titles: Record<string, string>) =>
  act(tPlanner.day.windowDefault, tPlanner.toast.windowCleared(dayName(date)), titles, () =>
    dayPatch(date, { from: undefined, to: undefined }),
  );

export const removeBlocker = (date: string, id: string, titles: Record<string, string>) =>
  act(tPlanner.day.removeBlocker(''), tPlanner.toast.blockerRemoved, titles, async () => {
    const row = await dayRepo.get(date);
    await dayPatch(date, { blockers: (row?.blockers ?? []).filter((b) => b.id !== id) });
  });

export const WEEK_TEMPLATES = ['work', 'vacation', 'sick'] as const;
export type WeekTemplate = (typeof WEEK_TEMPLATES)[number];

/**
 * „Woche prüfen“: stores the confirmed minutes of every shown day (only days that differ are written).
 * With a template (package 5) the toast is one calm sentence; „Arbeitswoche“ hands a day that is back
 * at its weekday minutes to the settings again (its own minutes are dropped, its own window stays). Only the shown
 * days are touched, never the settings; one undo for all of it.
 */
export const confirmWeek = (
  values: { date: string; availableMin: number; current: number; defaultMin?: number }[],
  titles: Record<string, string>,
  template?: WeekTemplate,
) =>
  act(
    tPlanner.check.title,
    template ? tPlanner.check.done[template] : tPlanner.toast.weekChecked,
    titles,
    async () => {
      for (const v of values) {
        if (template === 'work' && v.availableMin === v.defaultMin) {
          // Back to the weekday minutes; a day's own window stays (the sheet shows minutes only).
          const row = await dayRepo.get(v.date);
          if (row?.availableMin !== undefined) await dayPatch(v.date, { availableMin: undefined });
        } else if (v.availableMin !== v.current)
          await dayPatch(v.date, { availableMin: v.availableMin });
      }
    },
    { leadOnly: template !== undefined },
  );

/** `<module>:<id>` → its parts (the id may contain a colon; the module never does). */
export const refOf = (key: string) => {
  const at = key.indexOf(':');
  return { moduleId: key.slice(0, at), id: key.slice(at + 1) };
};

/**
 * „Übernehmen“ of a preview: the ops of a sentence (or „Neu verteilen“) are stored by the planner itself –
 * the day's minutes and blockers, the item flags, the thing's own date (like „Später“) and its estimate
 * through the source, the buffer in the settings – and planned in the same `undoable`, never through
 * `core/ai/write`. One toast with the undo.
 */
export function applyOps(
  ops: readonly PlanOp[],
  lead: string,
  titles: Record<string, string>,
  /** One calm sentence instead of the moves („Rest verteilen“: never a count of what was left). */
  leadOnly = false,
) {
  const reshuffle = ops.some((o) => o.op === 'replan' && o.reshuffle);
  // What the sentence hands to the engine is read from its ops like in the preview; a named move is laid here.
  const handed = ops.filter((o) => o.op !== 'pin');
  return act(
    lead,
    lead,
    titles,
    async () => {
      const touched: string[] = [];
      for (const op of ops) {
        switch (op.op) {
          case 'available':
            await dayPatch(op.date, { availableMin: op.min });
            break;
          case 'block': {
            const row = await dayRepo.get(op.date);
            const blocker = {
              id: randomId(),
              label: op.label,
              min: op.min,
              from: op.from,
              to: op.to,
            };
            await dayPatch(op.date, { blockers: [...(row?.blockers ?? []), blocker] });
            break;
          }
          case 'pin':
            // „schieb X auf Mi“: a move – the thing lies there, it is not „fest“ by that.
            touched.push(...((await layOn(refOf(op.key), op.date)).touched ?? []));
            break;
          case 'priority':
            await itemPatch(refOf(op.key), { priority: op.value });
            break;
          case 'exclude':
            await itemPatch(refOf(op.key), { excluded: true });
            break;
          case 'earliest': {
            const ref = refOf(op.key);
            await (await source(ref.moduleId))?.onAssign?.(ref.id, op.date);
            break;
          }
          case 'duration': {
            const ref = refOf(op.key);
            await (await source(ref.moduleId))?.onEstimate?.(ref.id, op.min);
            break;
          }
          case 'buffer':
            await setSettings(
              PLANNER_SCOPE,
              { bufferShare: String(op.pct) },
              DEFAULT_PLANNER_SETTINGS,
            );
            break;
          case 'replan':
            break;
          // „In Teile aufteilen …“ (package 6): the thing may be cut into parts from now on – a recorded write.
          case 'split':
            await itemPatch(refOf(op.key), { splittable: true });
            break;
        }
      }
      return { touched };
    },
    { reshuffle, leadOnly, ops: handed },
  );
}
