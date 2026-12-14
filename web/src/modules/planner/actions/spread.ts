/** Spreading and moving several things: a day, what is open, the rest, „Nur das hier“, smaller parts. */
import { getMeta, setMeta } from '@/core/db/metaKv';
import {
  activeManifests,
  plannableSource,
  type PlannableEntry,
} from '@/core/modules/contributions';
import { loadModuleStates } from '@/core/modules/activation';
import type { ModuleManifest } from '@/core/modules/types';
import { addDays } from '@/core/plan/dates';
import { dayName } from '@/core/plan/explain';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { assignmentRepo, itemKeyOf, itemRepo } from '../repo';
import { planLength, type AssignmentRow } from '../schema';
import type { Place } from '../pastePlan';
import { tPlanner } from '@/strings.planner';
import { placeAt } from './paste';
import { act, itemPatch, layOn, rowsOf, short, source } from './run';

/**
 * „Rest verteilen“ of one day (the line „2 h 10 mehr als planbar“): the things of that day that are not „fest“ go to the
 * proposer – that day first, else a later one; nothing before it. The preview showed exactly this; one undo. The toast
 * says what stayed: the fixed ones („1 bleibt am Mi“), a thing without room („… kein Platz“).
 */
export function spreadDay(
  date: string,
  loose: readonly string[],
  fixed: number,
  titles: Record<string, string>,
) {
  // The toast says what is true at „Übernehmen“: the fixed ones counted then, nothing „verteilt“ when nothing went.
  let still: string[] = [];
  let fixedNow = fixed;
  const lineOf = () =>
    still.length === 0
      ? fixedNow > 0
        ? tPlanner.spread.fixed(fixedNow, dayName(date))
        : tPlanner.preview.nothing
      : fixedNow > 0
        ? `${tPlanner.spread.done}\n${tPlanner.spread.fixed(fixedNow, dayName(date))}`
        : tPlanner.spread.done;
  return act(
    tPlanner.rest.link,
    tPlanner.spread.done,
    titles,
    async () => {
      // As it is now, not as the preview found it: a thing locked, moved or cut into parts meanwhile is not handed
      // over (the preview's own rule: one unlocked row on that day).
      still = [];
      for (const key of loose) {
        const rows = await rowsOf(key);
        if (rows.length === 1 && rows[0]!.of === 1 && rows[0]!.date === date) {
          if (rows[0]!.locked) fixedNow += 1;
          else still.push(key);
        }
      }
      return { loose: still, notBefore: date };
    },
    { leadOnly: true, proposes: true, leadAfter: async () => lineOf() },
  );
}

/**
 * „Auf einen Tag …“ of a selection, and „Alle auf heute“ of the tab „Noch offen“ (planner rethink, package 3): every
 * named thing lies on `date` – each keeps its lock, nothing else moves. One action, one undo, one toast.
 */
export function moveMany(
  entries: readonly PlannableEntry[],
  date: string,
  titles: Record<string, string>,
  lead = tPlanner.open.movedMany(entries.length, dayName(date)),
) {
  return act(t.planner.row.move, lead, titles, async () => {
    const touched: string[] = [];
    for (const e of entries) touched.push(...((await layOn(e, date)).touched ?? []));
    return { touched };
  });
}

/** „Alle auf heute“: every thing of the tab „Noch offen“ lies on today – one tap, one undo (CONCEPT §3). */
export const allToday = (entries: readonly PlannableEntry[], titles: Record<string, string>) =>
  moveMany(entries, today(), titles, tPlanner.open.allTodayDone);

/**
 * „Verteilen …“ of the tab „Noch offen“: its things that are not „fest“ go to the proposer – today first, nothing
 * before it. The preview showed exactly this; at „Übernehmen“ only what still lies unlocked on a passed day is
 * handed over (a thing laid or locked meanwhile stays out). The fixed ones stay and are named; one undo.
 */
export function spreadOpen(keys: readonly string[], fixed: number, titles: Record<string, string>) {
  const day = today();
  let still: string[] = [];
  let fixedNow = fixed;
  const lineOf = () =>
    still.length === 0
      ? fixedNow > 0
        ? tPlanner.spread.fixed(fixedNow)
        : tPlanner.preview.nothing
      : fixedNow > 0
        ? `${tPlanner.spread.done}\n${tPlanner.spread.fixed(fixedNow)}`
        : tPlanner.spread.done;
  return act(
    tPlanner.open.spread,
    tPlanner.spread.done,
    titles,
    async () => {
      still = [];
      for (const key of keys) {
        const rows = await rowsOf(key);
        if (rows.length !== 1 || rows[0]!.of !== 1 || rows[0]!.date >= day) continue;
        if (rows[0]!.locked) fixedNow += 1;
        else still.push(key);
      }
      return { loose: still, notBefore: day };
    },
    { leadOnly: true, proposes: true, leadAfter: async () => lineOf() },
  );
}

/**
 * „Vom Tag nehmen“ (offered on a thing open for more than 14 days): its rows go, the thing is „Noch ohne Tag“ again.
 * The source hears it (a date the planner wrote goes with the row, the person's own date stays). One undo.
 */
export const takeOff = (e: PlannableEntry, titles: Record<string, string>) =>
  act(tPlanner.open.takeOff, tPlanner.open.takenOff(short(e.title)), titles, async () => {
    const key = itemKeyOf(e.moduleId, e.id);
    for (const r of await rowsOf(key)) await assignmentRepo.remove(r.id);
    return { touched: [key] };
  });

/** A row the pass may move or take off: the thing's one whole row, not „fest“, on a day before `before`. */
const passable = (rows: readonly AssignmentRow[], before: string) =>
  rows.length === 1 && rows[0]!.of === 1 && rows[0]!.locked !== true && rows[0]!.date < before;

/**
 * „Ohne Tag lassen“ of the pass's step 3 (planner day room 3): the things lying on a passed day are taken off it – one
 * journal entry, one toast. A row that is „fest“ and the parts of a split thing stay (staysPut); a thing without a
 * row is untouched. The source hears it as with `takeOff`.
 */
export function takeOffMany(
  keys: readonly string[],
  titles: Record<string, string>,
  /** Rows on days before this one (the pass: today; „Tag abschließen“: tomorrow, so today's rows too). */
  before: string = today(),
) {
  const day = before;
  let gone = 0;
  return act(
    tPlanner.pass.leaveNoDay,
    tPlanner.pass.tookOff(keys.length),
    titles,
    async () => {
      gone = 0;
      const touched: string[] = [];
      for (const key of keys) {
        const rows = await rowsOf(key);
        if (!passable(rows, day)) continue;
        await assignmentRepo.remove(rows[0]!.id);
        touched.push(key);
        gone += 1;
      }
      return { touched };
    },
    { leadOnly: true, leadAfter: async () => tPlanner.pass.tookOff(gone) },
  );
}

/**
 * „Übernehmen“ of the pass's step 3 („Auf die nächsten Tage verteilen“): the spread of `spreadOpen`, but from
 * `notBefore` (tomorrow: today was step 2) and for things without a row as well. Exactly the previewed keys are handed
 * over, as they are now: a thing laid on today or a later day meanwhile, „fest“ or split stays out (named as fixed).
 * What finds no room stays where it is (the run's held-back things). One journal entry.
 */
export function spreadRest(
  keys: readonly string[],
  notBefore: string,
  titles: Record<string, string>,
  /** As `takeOffMany`: rows on days before this one move (the pass: today; „Tag abschließen“: tomorrow). */
  before: string = today(),
) {
  const day = before;
  let still: string[] = [];
  let fixedNow = 0;
  const lineOf = () =>
    still.length === 0
      ? fixedNow > 0
        ? tPlanner.pass.fixed(fixedNow)
        : tPlanner.preview.nothing
      : fixedNow > 0
        ? `${tPlanner.spread.done}\n${tPlanner.pass.fixed(fixedNow)}`
        : tPlanner.spread.done;
  return act(
    tPlanner.pass.spread,
    tPlanner.spread.done,
    titles,
    async () => {
      still = [];
      fixedNow = 0;
      for (const key of keys) {
        const rows = await rowsOf(key);
        if (rows.length === 0 || passable(rows, day)) still.push(key);
        else if (rows.some((r) => r.date < day)) fixedNow += 1;
      }
      return { loose: still, notBefore };
    },
    { leadOnly: true, proposes: true, leadAfter: async () => lineOf() },
  );
}

/** „Aufteilen …“: the lengths the first step offers (QA 7 W4, P7), and the one chosen until he picks another. */
export const SPLIT_CHOICES = [5, 15, 30] as const;
export const SPLIT_DEFAULT = 15;

/**
 * The rest's estimate after „Aufteilen …“ took `step` minutes off `whole` (QA 7 W4): what is left; `undefined` when the
 * thing had no estimate or the step takes all of it – then no length is written, so the whole never grows.
 */
export const restMinutes = (whole: number | undefined, step: number): number | undefined =>
  whole === undefined || step >= whole ? undefined : whole - step;

/** The lengths „Aufteilen …“ offers for a thing of `whole` minutes: only those shorter than the whole (QA 7 W4). */
export const splitChoices = (whole: number | undefined): number[] =>
  SPLIT_CHOICES.filter((min) => whole === undefined || min < whole);

/**
 * „Aufteilen …“ (use case „Tag kippt“, P1; QA 7 W4): the thing becomes its first step – same id, so it keeps its day,
 * lock and order in the plan – and the rest becomes a new thing of the old title, „Noch ohne Tag“ or „Nächste Wochen“.
 * The step takes `minutes` (5 / 15 / 30), the rest what is left of the estimate (`restMinutes`; a step that would take
 * all of it writes no length, so the whole never grows); the deadline stays
 * with the rest only (the source's `onSplitOff`). The titles are the source's, never the planner's. One action, one
 * undo.
 */
export async function makeSmaller(
  e: PlannableEntry,
  todayTitle: string,
  rest: 'week' | 'later',
  titles: Record<string, string>,
  minutes: number = SPLIT_DEFAULT,
): Promise<boolean> {
  const s = await source(e.moduleId);
  const step = todayTitle.trim();
  if (!s?.onSplitOff || !step || step === e.title.trim()) return false;
  const m = tPlanner.smaller;
  let split = false;
  return act(
    m.menu,
    m.done(short(step), rest === 'later' ? m.doneLater : m.doneWeek),
    titles,
    async () => {
      // The length the plan knew: a length the plan held itself wins over the source's estimate (`run.ts`).
      const key = itemKeyOf(e.moduleId, e.id);
      const row = await itemRepo.get(key);
      const held = row?.durationMin;
      const whole = planLength(row, e.durationMin);
      const left = restMinutes(whole, minutes);
      const id = await s.onSplitOff!(e.id, step);
      split = !!id;
      if (!id) return { touched: [] };
      if (rest === 'later') await s.onLater?.(id, true);
      if (s.onEstimate && (whole === undefined || left !== undefined)) {
        await s.onEstimate(e.id, minutes);
        if (left !== undefined) await s.onEstimate(id, left);
        // The plan's own length would hide the step's new one.
        if (held !== undefined) await itemPatch(e, { durationMin: undefined, measured: undefined });
      }
      return { touched: [itemKeyOf(e.moduleId, e.id), itemKeyOf(e.moduleId, id)] };
    },
    // Done or gone meanwhile: nothing was split, the toast says so instead of the step.
    { leadOnly: true, leadAfter: async () => (split ? undefined : tPlanner.preview.nothing) },
  );
}

/** Where „Nur das hier …“ sends the rest: the next day, „Noch ohne Tag“ or „Nächste Wochen“. */
export type RestTarget = 'next' | 'week' | 'later';

/** The things „Nur das hier“ named as starting points: date → item key (device-local; passed days are dropped). */
export const START_KEY = 'planner.start';
export type StartPoints = Record<string, string>;

/** Sets or clears (`itemKey` undefined) the starting point of a day. */
export async function setStartPoint(date: string, itemKey: string | undefined): Promise<void> {
  const day = today();
  const now = (await getMeta<StartPoints>(START_KEY)) ?? {};
  const next = Object.fromEntries(Object.entries(now).filter(([d]) => d >= day && d !== date));
  if (itemKey) next[date] = itemKey;
  await setMeta(START_KEY, next);
}

/**
 * „Nur das hier …“ (use case „Tag kippt“, TARGET §2): what he ticked stays on `date`, every other named thing of that
 * day goes in one move – to the next day, to „Noch ohne Tag“ or to „Nächste Wochen“ (a source without that step: no
 * day). Things that are „fest“ stay and are named. One action, one undo; the first thing that stays becomes the day's
 * starting point.
 */
export async function keepOnly(
  date: string,
  keep: readonly string[],
  rest: readonly PlannableEntry[],
  to: RestTarget,
  titles: Record<string, string>,
): Promise<boolean> {
  const next = addDays(date, 1);
  const k = tPlanner.keep;
  const lead = to === 'next' ? k.toNext(dayName(next)) : to === 'week' ? k.toWeek : k.toLater;
  const place: Place =
    to === 'next'
      ? { kind: 'day', date: next }
      : to === 'week'
        ? { kind: 'week' }
        : { kind: 'later' };
  let fixed = 0;
  const ok = await act(
    k.title(rest.length),
    lead,
    titles,
    async () => {
      fixed = 0;
      const touched: string[] = [];
      for (const e of rest) {
        const key = itemKeyOf(e.moduleId, e.id);
        if ((await rowsOf(key)).some((r) => r.locked)) {
          fixed += 1;
          continue;
        }
        await placeAt(e, place);
        touched.push(key);
      }
      return { touched };
    },
    {
      leadOnly: true,
      leadAfter: async () =>
        fixed > 0 ? `${lead}\n${tPlanner.spread.fixed(fixed, dayName(date))}` : undefined,
    },
  );
  if (ok && keep[0]) await setStartPoint(date, keep[0]);
  return ok;
}

/** The things the sources keep for „Nächste Wochen“, for the planner's folded group. Reads only. */
export async function laterThings(
  manifests?: readonly ModuleManifest[],
): Promise<PlannableEntry[]> {
  const out: PlannableEntry[] = [];
  for (const m of manifests ?? activeManifests(await loadModuleStates())) {
    const s = await plannableSource(m);
    if (!s?.listLater) continue;
    for (const item of await s.listLater().catch(() => [])) out.push({ ...item, moduleId: m.id });
  }
  return out;
}

/** „Diese Woche“ on a thing of „Nächste Wochen“: it is back under „Noch ohne Tag“. One undo. */
export const bringBack = (e: PlannableEntry, titles: Record<string, string>) =>
  act(tPlanner.keep.back, tPlanner.keep.backDone(short(e.title)), titles, async () => {
    await (await source(e.moduleId))?.onLater?.(e.id, false);
    return { touched: [itemKeyOf(e.moduleId, e.id)] };
  });
