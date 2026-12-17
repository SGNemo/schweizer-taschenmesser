/** „Plan einfügen“: known things for the preview, the pasted plan written, the day's goal. */
import { bus } from '@/core/events';
import {
  activeManifests,
  plannableSource,
  type PlannableEntry,
} from '@/core/modules/contributions';
import { loadModuleStates } from '@/core/modules/activation';
import { addDays } from '@/core/plan/dates';
import { today } from '@/core/time/now';
import { saveCapture } from '@/quickCapture/targets';
import { assignmentRepo, dayRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import { planLength, type AssignmentRow } from '../schema';
import { GOAL_MAX, resized, type Known, type PasteLine, type Place } from '../pastePlan';
import { requestedIds } from '../run';
import { tPlanner } from '@/strings.planner';
import { dayPatch, refOf } from './days';
import { PLANNER } from './requested';
import { act, itemPatch, layOn, rowOf, rowsOf, short, source } from './run';

/**
 * What „Plan einfügen“ recognises (TARGET §3): every open thing of the active sources with its place (its first row,
 * else a dated turn's day, else „Noch ohne Tag“), timed blocks included (known, never moved), and the things the
 * sources keep for „Nächste Wochen“. Reads only. Unlike the board it **throws** when a source fails to list: matching
 * against a missing source would make every one of its things „neu“ – a second ToDo of the same title.
 */
export async function pasteKnown(): Promise<Known[]> {
  const day = today();
  const manifests = activeManifests(await loadModuleStates());
  // Things asked into the plan (a shopping list without a date) are listed only with their requests, as on the board.
  const itemRows = await itemRepo.active().toArray();
  const requested = requestedIds(itemRows);
  const entries: PlannableEntry[] = [];
  // Sources that keep an estimate („Dauer …“; a pile row's length is the planner's own): only their things take a
  // pasted length.
  const estimable = new Set<string>();
  for (const m of manifests) {
    const s = await plannableSource(m);
    if (!s) continue;
    if (s.onEstimate || m.id === PLANNER) estimable.add(m.id);
    const asked = requested[m.id];
    const ctx = { today: day, until: addDays(day, 60) };
    for (const item of await s.list(asked?.length ? { ...ctx, requested: [...asked] } : ctx))
      entries.push({ ...item, moduleId: m.id });
  }
  const first = new Map<string, string>();
  const locked = new Set<string>();
  const rowsByKey = new Map<string, AssignmentRow[]>();
  for (const r of (await assignmentRepo.active().toArray()) as AssignmentRow[]) {
    rowsByKey.set(r.itemKey, [...(rowsByKey.get(r.itemKey) ?? []), r]);
    // A thing's place is its first row from today on (a part still open yesterday does not count), else its earliest.
    const had = first.get(r.itemKey);
    const better = !had || (r.date >= day ? had < day || r.date < had : had < day && r.date < had);
    if (better) first.set(r.itemKey, r.date);
    if (r.locked) locked.add(r.itemKey);
  }
  // „Erinnern um“ of the row on the thing's place day.
  const remindOf = (key: string, date: string | undefined) =>
    rowsByKey.get(key)?.find((r) => r.date === date && r.remindAt)?.remindAt;
  const out: Known[] = [];
  const canLater = new Set<string>();
  for (const m of manifests) {
    const s = await plannableSource(m);
    // The two steps come together: keeping for later without listing it would double the thing on the next paste.
    if (!s?.onLater || !s.listLater) continue;
    canLater.add(m.id);
    for (const item of await s.listLater())
      out.push({
        key: itemKeyOf(m.id, item.id),
        title: item.title,
        place: { kind: 'later' },
        canLater: true,
      });
  }
  const itemByKey = new Map(itemRows.map((r) => [r.id, r]));
  for (const e of entries) {
    const key = itemKeyOf(e.moduleId, e.id);
    const date = first.get(key) ?? e.day;
    // Its length as the plan shows it: its one whole row, or – no row yet – the plan's own over the source's; a thing in
    // parts has the sum of its parts.
    const rows = rowsByKey.get(key) ?? [];
    const whole = rows.length === 0 || (rows.length === 1 && rows[0]!.of === 1);
    const shown = whole
      ? rows.length === 1
        ? rows[0]!.minutes
        : planLength(itemByKey.get(key), e.durationMin)
      : rows.reduce((n, r) => n + r.minutes, 0);
    // A pasted length only where „Dauer …“ would take it: a source that keeps an estimate, not a routine's turn, not a
    // timed block, not a thing in parts (a pasted length is never spread over parts). Else it says its length stays.
    const resizable = whole && estimable.has(e.moduleId) && !e.recurring && !e.fixed;
    out.push({
      key,
      title: e.title,
      place: date ? { kind: 'day', date } : { kind: 'week' },
      canLater: canLater.has(e.moduleId),
      ...(locked.has(key) ? { locked: true } : {}),
      ...(remindOf(key, date) ? { remindAt: remindOf(key, date)! } : {}),
      ...(e.day ? { dated: true } : {}),
      ...(e.fixed ? { fixed: true } : {}),
      ...(e.week ? { weekly: e.week.of } : {}),
      ...(resizable
        ? { resizable: true as const, ...(shown !== undefined ? { minutes: shown } : {}) }
        : e.fixed
          ? {}
          : {
              lengthStays: {
                ...(shown !== undefined ? { minutes: shown } : {}),
                ...(whole ? {} : { parts: true as const }),
              },
            }),
    });
  }
  return out;
}

/**
 * A pasted length of a known thing („Zum Verkleinern gib weniger Minuten an“): the estimate as „Dauer …“ writes it (the
 * source's, or the planner's own for a pile row) and the minutes of its one whole row, so the board shows it. A source
 * without an estimate takes nothing (the paste does not do what the row's „Dauer …“ refuses).
 */
async function writeLength(ref: { moduleId: string; id: string }, min: number): Promise<void> {
  const key = itemKeyOf(ref.moduleId, ref.id);
  const s = ref.moduleId === PLANNER ? undefined : await source(ref.moduleId);
  if (s?.onEstimate) {
    await s.onEstimate(ref.id, min);
    // A length the plan held itself would hide the new estimate (`run.ts`: the item row wins).
    if ((await itemRepo.get(key))?.durationMin !== undefined)
      await itemPatch(ref, { durationMin: undefined, measured: undefined });
  } else if (ref.moduleId === PLANNER)
    await itemPatch(ref, { durationMin: min, measured: undefined });
  else return;
  const rows = await rowsOf(key);
  if (rows.length === 1 && rows[0]!.of === 1)
    await putRow(assignmentRepo, rows[0]!.id, rowOf({ ...rows[0]!, minutes: min }));
}

/**
 * One thing to its pasted place: a day (its row moves there, „fest“ stays with it), „Noch ohne Tag“ (its rows go) or
 * „Nächste Wochen“ (its rows go, the source keeps it for later). A thing that was kept for later is taken back first.
 */
export async function placeAt(
  ref: { moduleId: string; id: string },
  to: Place,
  minutes?: number,
): Promise<void> {
  const s = await source(ref.moduleId);
  // Back from later (also when it went there meanwhile on another device: the step is idempotent).
  if (to.kind !== 'later') await s?.onLater?.(ref.id, false);
  if (to.kind === 'day') {
    await layOn({ ...ref, durationMin: minutes }, to.date);
    return;
  }
  for (const r of await rowsOf(itemKeyOf(ref.moduleId, ref.id))) await assignmentRepo.remove(r.id);
  if (to.kind === 'later') await s?.onLater?.(ref.id, true);
}

/** A pasted clock time: „Erinnern um“ on the thing's rows of that day, which become „fest“ (as `setRemind`). */
async function remindOn(
  ref: { moduleId: string; id: string },
  date: string,
  time: string,
): Promise<void> {
  const key = itemKeyOf(ref.moduleId, ref.id);
  if ((await rowsOf(key)).every((r) => r.date !== date)) await layOn(ref, date);
  for (const r of await rowsOf(key))
    if (r.date === date)
      await putRow(assignmentRepo, r.id, rowOf({ ...r, remindAt: time, locked: true }));
}

/**
 * „Übernehmen“ of „Plan einfügen“: every ticked line that changes something – a new thing becomes a ToDo (through the
 * quick-capture target, as the field does), a known one moves – plus the missing things he sent to „Nächste Wochen“.
 * Nothing else moves; one action, one undo, one toast.
 */
export async function applyPaste(
  lines: readonly PasteLine[],
  toLater: readonly Known[],
  titles: Record<string, string>,
  /** The paste's goal line for the days it names (P2), in the same undo entry. */
  goal?: { text: string; dates: readonly string[] },
): Promise<boolean> {
  // Only the days whose goal differs: the same paste twice writes nothing.
  const goalDates: string[] = [];
  for (const date of goal?.dates ?? [])
    if ((await dayRepo.get(date))?.note !== goal!.text) goalDates.push(date);
  // Everything is like that already: no action, no toast, no undo entry.
  if (
    !goalDates.length &&
    toLater.length === 0 &&
    lines.every((l) => l.change === 'same' || l.unavailable)
  )
    return false;
  const toLaterAny =
    toLater.length > 0 || lines.some((l) => l.change !== 'same' && l.to.kind === 'later');
  return act(
    tPlanner.paste.title,
    toLaterAny ? tPlanner.paste.doneLater : tPlanner.paste.done,
    titles,
    async () => {
      const touched: string[] = [];
      for (const line of lines) {
        if (line.change === 'same' || line.unavailable) continue;
        // „McFit 3× pro Woche“: the habits module makes (or updates) the weekly goal; its turn comes with the next run.
        if (line.change === 'goal') {
          if (line.weekly)
            await bus.emit('habit.requested', { name: line.title, weeklyTimes: line.weekly });
          continue;
        }
        const ref = line.known
          ? refOf(line.known.key)
          : await saveCapture('todo', {
              title: line.title,
              ...(line.minutes ? { estimateMin: line.minutes } : {}),
            });
        // Other minutes for a known thing (a resize, or a move with a new length): written first, so a row laid now
        // takes them too.
        if (line.known && line.minutes && resized(line.known, line.minutes))
          await writeLength(ref, line.minutes);
        // A length the preview says stays: `layOn` falls back to the source's own length.
        if (line.change !== 'resize' && line.change !== 'time')
          await placeAt(ref, line.to, line.known?.lengthStays ? undefined : line.minutes);
        if (line.remindAt && line.to.kind === 'day')
          await remindOn(ref, line.to.date, line.remindAt);
        touched.push(itemKeyOf(ref.moduleId, ref.id));
      }
      for (const k of toLater) {
        await placeAt(refOf(k.key), { kind: 'later' });
        touched.push(k.key);
      }
      for (const date of goalDates) await dayPatch(date, { note: goal!.text });
      return { touched };
    },
    { leadOnly: true },
  );
}

/**
 * The goal line of days (use case „Tag kippt“, P2): „Ziel: Wohnung frei bekommen“ on the sheet of each named day –
 * stored as the day's `note`, text only, no progress. `undefined` removes it from those days. One undo.
 */
export function setGoal(
  dates: readonly string[],
  goal: string | undefined,
  titles: Record<string, string>,
) {
  const text = goal?.trim().slice(0, GOAL_MAX) || undefined;
  return act(
    tPlanner.goal.title,
    text ? tPlanner.goal.set(short(text)) : tPlanner.goal.removed,
    titles,
    async () => {
      for (const date of dates) await dayPatch(date, { note: text });
    },
    { leadOnly: true },
  );
}
