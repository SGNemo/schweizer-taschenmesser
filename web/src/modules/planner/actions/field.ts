/** What the planner's one field enters: a sentence, a kind, a lead, and the day's room it lands in. */
import { capitalize, formatMinutes, relativeDays } from '@/core/i18n/format';
import { getLang } from '@/core/i18n/lang';
import { capacity, fixedCharges } from '@/core/plan/capacity';
import { addDays } from '@/core/plan/dates';
import { dayName, partWord } from '@/core/plan/explain';
import { DEFAULT_MIN } from '@/core/plan/types';
import { now, today } from '@/core/time/now';
import { UndoReplayError, undoEntry } from '@/core/undo';
import { addLink } from '@/core/entitylinks';
import type { EntityRef } from '@/core/entitylinks/types';
import { bus } from '@/core/events';
import type { CaptureFields } from '@/quickCapture/parser';
import { breakOf, captureLive, saveCapture } from '@/quickCapture/targets';
import { t } from '@/strings';
import { extractLock, readFieldWithPart } from '../dueWords';
import { assignmentRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import type { AssignmentRow } from '../schema';
import type { RunInputs } from '../run';
import { inputsNow, PlannerOffError, runUser, type UserRun } from '../services';
import { proposedMinutes } from '../measure';
import type { FieldKind } from '../fieldKind';
import { setTopicFilter, topicRef } from '../topic';
import { tPlanner } from '@/strings.planner';
import { placeRequested } from './requested';
import {
  act,
  itemPatch,
  layOn,
  overloadNotice,
  type Report,
  rowOf,
  rowsOf,
  short,
  toast,
  withOverload,
} from './run';

/**
 * The one field: a ToDo through the quick-capture target; „bis Do“ or „Frist“ makes the planner item's due hard. A
 * lock word next to a day („Zahnarzt Do fest“, „… lock“, „…!“) lays it there „fest“; without a day the word stays the
 * title. The `p` prefix keeps its pin: the thing lies „fest“ on that day (ANALYSIS R13).
 */
/**
 * The lead chip A2 of „Vorbereiten …“ / „Danach …“ (package 9): the appointment a new thing is linked to and the day it
 * lies on – the appointment's own, or with A3 the day before (after).
 */
export interface FieldLead {
  /** The appointment as a link stores it (the event, never an occurrence key). */
  ref: EntityRef;
  title: string;
  /** The appointment's day, 'YYYY-MM-DD'. */
  date: string;
  rel: 'before' | 'after';
  /** A3: the day before („vor“) or after („nach“). */
  shift: boolean;
  /** One occurrence of a series: the link names its day, so the next one starts clean. */
  series?: true;
}

/** The day a lead chip gives. */
export const leadDay = (lead: FieldLead): string =>
  lead.shift ? addDays(lead.date, lead.rel === 'before' ? -1 : 1) : lead.date;

export async function addFromField(
  text: string,
  titles: Record<string, string>,
  shown?: string,
  /** An Aufgabe mit Schritten (package 3): `text` is its name, these its tick-off lines. */
  steps?: readonly string[],
  /** A lead chip (package 9): the day and a `before` / `after` link to the appointment, in this one action. */
  appointment?: FieldLead,
  /**
   * Package 11: `topic` – the lead chip T11 (the shown topic, applied in this one action); `filtered` – the topic shown
   * while the chip was not taken: the toast ends with K9 so the thing does not vanish without a word.
   */
  field: FieldTopic = {},
  report: Report = toast,
): Promise<boolean> {
  // K9: „Nicht im Thema „Umzug“ · Alles zeigen“ – the line and the button that ends the filter. A break never takes
  // the topic (it is no linkable thing), so it gets K9 with the chip on as well.
  const k9For = (outside?: { title: string }) => ({
    line: (line: string) => (outside ? `${line}\n${tPlanner.topic.notIn(outside.title)}` : line),
    action: outside
      ? { view: { label: tPlanner.topic.showAll, run: () => void setTopicFilter(null) } }
      : {},
  });
  const notIn = field.filtered && !field.topic ? field.filtered : undefined;
  const { line: k9, action: showAll } = k9For(notIn);
  const inTopic = field.topic ?? field.filtered;
  // The phrase is German, like the quick-capture parser (CONCEPT §6c); elsewhere the ⋯ action sets a deadline.
  // „Duschen nachmittags“ (package 4b): the part word becomes the item's part (`readFieldWithPart`).
  const de = getLang() === 'de';
  const day = today();
  const read = (line: string) => readFieldWithPart(line, new Date(now()), day, de);
  let reading = read(text);
  let lockDay: string | undefined;
  const lock = de && !reading.isBreak ? extractLock(text, day) : undefined;
  if (lock) {
    const locked = read(lock.text);
    // A deadline is no day: „Steuer bis Fr fest“ keeps its deadline and locks nothing.
    // Two days in one line („7.12. Do fest“): which one is meant is unclear – nothing is locked.
    const clash = lock.date && locked.fields.date && locked.fields.date !== lock.date;
    const on =
      locked.hardDue || clash
        ? undefined
        : (lock.date ??
          (locked.fields.date && locked.fields.date >= day ? locked.fields.date : undefined));
    // Only next to a day: „Bin fest“ stays a title.
    if (on) {
      reading = locked;
      lockDay = on;
    }
  }
  const { fields, hardDue, hardDueTime, isBreak, part } = reading;
  // „Pause 2 Std Zocken“: a blocker of its day through the quick-capture target, no ToDo (package 4a).
  if (isBreak) {
    const b = breakOf(fields, { today: day });
    const brk = k9For(inTopic);
    return act(
      tPlanner.day.addBlocker,
      brk.line(
        tPlanner.toast.asBreak(
          short(b.label),
          dayName(b.date),
          formatMinutes(b.min, { compact: true }),
        ),
      ),
      titles,
      async () => {
        await saveCapture('break', fields);
      },
      { leadOnly: true, say: report, ...brk.action },
    );
  }
  // „p Zahnarzt Donnerstag“: the plan capture's pin – the day, „fest“ (the global capture's pin becomes the same).
  const pin = fields.pin && fields.pin >= day ? fields.pin : undefined;
  const { pin: _pin, ...plainFields } = fields;
  void _pin;
  const todoFields: CaptureFields = steps?.length
    ? { ...plainFields, checklist: [...steps] }
    : plainFields;
  // A part word read from the line says so (as a deadline does), so „nachmittags“ is not taken for a title word.
  // The new thing lies on the day on the sheet, else today; a day in the text wins (a deadline is no day).
  const dated = !hardDue && fields.date && fields.date >= day ? fields.date : undefined;
  const fixedOn = lockDay ?? pin;
  // A day word he types wins over the chip's day; the link stays.
  const chipDay = appointment && leadDay(appointment) >= day ? leadDay(appointment) : undefined;
  // QA 7 P2: without a day word the new thing lies on the shown day only while it fits; else on the next day with room.
  const asked = fixedOn ?? dated ?? chipDay;
  const shownDay = shown && shown >= day ? shown : day;
  let target = asked ?? shownDay;
  const roams = !asked && !hardDue && !part;
  const leadOf = (on: string): string =>
    hardDue
      ? tPlanner.toast.addedWithDue(dayName(hardDue))
      : fixedOn
        ? tPlanner.toast.laidLocked(short(fields.title ?? ''), dayName(on))
        : part && fields.title
          ? tPlanner.toast.part(short(fields.title), partWord(part))
          : steps?.length
            ? tPlanner.kinds.toast.steps(steps.length, dayName(on))
            : appointment
              ? (appointment.rel === 'before'
                  ? tPlanner.appointment.laidBefore
                  : tPlanner.appointment.laidAfter)(dayName(on), short(appointment.title))
              : field.topic
                ? tPlanner.topic.laidIn(dayName(on), short(field.topic.title))
                : tPlanner.toast.laid(dayName(on));
  const lead = leadOf(target);
  /** „Liegt auf Mi – heute ist voll“: the day it moved on from, named as the field names days. */
  const fullWord = fieldDayWord;
  return act(
    tPlanner.toast.added,
    k9(lead),
    titles,
    async () => {
      // A new thing without minutes starts with what it took the last times (package 8): the plan's own length,
      // marked, so the row says Z1 until the minutes are set by hand. Its source's estimate stays untouched.
      const measured =
        fields.estimateMin === undefined && fields.title
          ? await proposedMinutes(fields.title)
          : undefined;
      const saved = await saveCapture('todo', todoFields);
      const key = itemKeyOf(saved.moduleId, saved.id);
      // The link to the appointment: a planner row of its own in the link store, never the ToDo's `links[]`.
      if (appointment)
        await addLink({
          from: { module: saved.moduleId, id: saved.id },
          to: appointment.ref,
          rel: appointment.rel,
          label: appointment.title,
          // A series' occurrence: the day it is for, so the next one starts clean. A single appointment keeps its
          // things wherever it is moved.
          ...(appointment.series ? { on: appointment.date } : {}),
        });
      // T11 (package 11): the shown topic, in this same action (a new thing has no other topic to replace).
      if (field.topic)
        await addLink({
          from: topicRef(field.topic.id),
          to: { module: saved.moduleId, id: saved.id },
          rel: 'topic',
          label: field.topic.title,
        });
      if (roams) {
        const minutes = fields.estimateMin ?? measured ?? DEFAULT_MIN;
        const stored = await assignmentRepo.active().toArray();
        target = dayWithRoom(await inputsNow(), stored, shownDay, minutes);
      }
      const scope = await layOn(
        { moduleId: saved.moduleId, id: saved.id, durationMin: fields.estimateMin ?? measured },
        target,
      );
      if (fixedOn)
        for (const r of await rowsOf(key))
          await putRow(assignmentRepo, r.id, { ...rowOf(r), locked: true });
      if (hardDue || part || measured)
        await putRow(itemRepo, key, {
          source: { module: saved.moduleId, id: saved.id },
          ...(hardDue
            ? { due: { date: hardDue, hard: true, ...(hardDueTime ? { time: hardDueTime } : {}) } }
            : {}),
          ...(part ? { part } : {}),
          ...(measured ? { durationMin: measured, measured: true } : {}),
          order: 0,
        });
      return scope;
    },
    // A deadline or a part says its own fact; otherwise a full or kept-free day says so in the one line.
    {
      say: report,
      ...showAll,
      ...(hardDue || (part && !fixedOn)
        ? {}
        : {
            leadAfter: async (run: UserRun) => {
              const keeps = fixedOn || steps?.length || appointment || field.topic || notIn;
              if (target !== shownDay && !asked) {
                const full = fullWord(shownDay);
                return keeps
                  ? k9(`${leadOf(target)}\n${tPlanner.toast.dayFull(capitalize(full))}`)
                  : tPlanner.toast.laidFull(dayName(target), full);
              }
              return dayNote(target, run, keeps ? k9(lead) : undefined);
            },
          }),
    },
  );
}

/** A day as the field says it: „heute“, „morgen“, else its short name („Mi“). */
function fieldDayWord(date: string): string {
  const day = today();
  return date === day
    ? relativeDays(0)
    : date === addDays(day, 1)
      ? relativeDays(1)
      : dayName(date);
}

/** What the field knows of the shown topic (package 11): the chip T11 taken, or only the filter. */
export interface FieldTopic {
  topic?: { id: string; title: string };
  filtered?: { title: string };
}

/**
 * Enter on a line the field read as a sure kind (package 3, CONCEPT-INTAKE idea 3): one undoable action of the planner.
 * Inside it the thing is stored through its capture target (`saveCapture`, the one way the planner creates a thing in
 * another module – on his tap, inside its one undo entry); an invoice and a shopping-list entry get the planner's own
 * item row **only when none exists** (never `excluded`, never a day row: the thing stands under „Noch ohne Tag“). An
 * appointment, a note and a link get no plan row. An Aufgabe mit Schritten is the field's ToDo (`addFromField`). When
 * the source does not list the thing afterwards (its switch is off, the list is put away), everything is taken back
 * and the field says nothing was stored. Never `placeMany` or `requestIntoPlan`: the note's „In den Plan“ in the toast is
 * a later tap of its own.
 */
export async function addKindFromField(
  reading: FieldKind,
  titles: Record<string, string>,
  shown?: string,
  /** A lead chip: only a task with steps takes it; every other kind leaves it unapplied (drawn struck). */
  appointment?: FieldLead,
  /** Package 11: only a task with steps takes T11; any other kind made while a topic is shown gets K9. */
  field: FieldTopic = {},
  /** QA 7 P30: „Anzeigen“ in the toast of an appointment on another day than the shown one opens that day. */
  onShow?: (date: string) => void,
  report: Report = toast,
): Promise<boolean> {
  if (reading.kind === 'steps')
    return addFromField(reading.title, titles, shown, reading.steps, appointment, field, report);
  // A list by its name (V1): exactly „In den Plan“ in Listen – its row, „Nicht planen“ lifted, a list without a day
  // laid on today, one undo, the toast says where it lies. It takes no topic: K9 then follows as its own line.
  if (reading.kind === 'listRow') {
    const shownTopic = field.filtered ?? field.topic;
    return placeRequested(
      { module: 'lists', id: reading.listId },
      { title: reading.name },
      shownTopic
        ? (line, run) => report(`${line}\n${tPlanner.topic.notIn(shownTopic.title)}`, run)
        : report,
    );
  }
  const shownTopic = field.filtered ?? field.topic;
  let key: string | undefined;
  let noteRef: { id: string; title: string } | undefined;
  // A failure halfway (the second shopping entry, a shopping list made on the way, the item row, the run) is taken
  // back by `undoable` itself (it replays every write of the action): never a half entry while the field says
  // nothing was stored.
  let run: UserRun;
  try {
    run = await runUser(tPlanner.toast.added, async () => {
      switch (reading.kind) {
        case 'invoice': {
          const saved = await saveCapture('invoice', reading.fields);
          key = await ownRow({ moduleId: saved.moduleId, id: saved.id });
          return {};
        }
        case 'list': {
          let ref: { moduleId: string; id: string } | undefined;
          for (const name of reading.names) {
            const saved = await saveCapture('list', { title: name });
            ref ??= saved.planRef;
          }
          // Fails closed: a list entry that names no list would skip the check below.
          if (!ref) throw new Error('shopping entry without a list');
          key = await ownRow(ref);
          return {};
        }
        case 'event':
          await saveCapture('event', reading.fields);
          return {};
        case 'note': {
          const saved = await saveCapture('note', { title: reading.title });
          noteRef = { id: saved.id, title: reading.title };
          return {};
        }
        case 'bookmark':
          await saveCapture('bookmark', { title: '', url: reading.url });
          return {};
      }
    });
  } catch (e) {
    if (e instanceof PlannerOffError) {
      toast(tPlanner.toast.off);
      return false;
    }
    // The target refused (its module went off, an impossible date): nothing stays stored, the field says so. Should
    // taking a write back fail, something did stay: the undo toast says so.
    if (e instanceof UndoReplayError) toast(t.ui.undoFailed);
    console.error('[planner] kind entry failed', e instanceof Error ? e.name : 'error');
    return false;
  }
  if (key !== undefined && run.outcome.inputs.titles[key] === undefined) {
    // Not a thing of the plan (the source's switch is off, the list put away): the whole entry is taken back.
    const back = run.entry ? await undoEntry(run.entry.id) : true;
    if (!back) toast(t.ui.undoFailed);
    return false;
  }
  const note = noteRef;
  const offer = note
    ? {
        label: tPlanner.kinds.toPlan,
        // A later tap: only while the note is still there (not undone meanwhile).
        run: () =>
          void captureLive('note', note.id).then((live) =>
            live
              ? bus.emit('plan.requested', {
                  title: note.title,
                  link: { kind: 'note', id: note.id, label: note.title },
                })
              : undefined,
          ),
      }
    : undefined;
  // K9 (package 11): this kind takes no topic – while one is shown, the toast says so and offers to show everything (that
  // offer takes the toast's one action slot, before the note's „In den Plan“).
  // QA 7 P30: an appointment names its day and hour („Termin eingetragen: morgen 18:00“); on another day than the one
  // shown, „Anzeigen“ opens that day.
  const eventDay = reading.kind === 'event' ? reading.fields.date : undefined;
  const said =
    reading.kind === 'event' && eventDay
      ? tPlanner.kinds.eventOn(
          [fieldDayWord(eventDay), reading.fields.time].filter(Boolean).join(' '),
        )
      : tPlanner.kinds.toast[reading.kind];
  const elsewhere = eventDay && onShow && eventDay !== (shown ?? today()) ? eventDay : undefined;
  const line = shownTopic ? `${said}\n${tPlanner.topic.notIn(shownTopic.title)}` : said;
  const action = shownTopic
    ? { label: tPlanner.topic.showAll, run: () => void setTopicFilter(null) }
    : elsewhere
      ? { label: tPlanner.kinds.show, run: () => onShow!(elsewhere) }
      : offer;
  report(withOverload(line, await overloadNotice(run)), run, action);
  return true;
}

/**
 * The planner's own item row for a thing of the field, only when it has none (a row kept as it is, `excluded` too).
 * Returns the key to check against the run – none for a thing he put on „Nicht planen“: it stays off the plan.
 */
async function ownRow(ref: { moduleId: string; id: string }): Promise<string | undefined> {
  const key = itemKeyOf(ref.moduleId, ref.id);
  const row = await itemRepo.get(key);
  if (!row) await itemPatch(ref, {});
  return row?.excluded ? undefined : key;
}

/**
 * The line after entering on a day that is full or kept free (CONCEPT-COPY): „Liegt auf Mo. Jetzt ist mehr geplant als
 * planbar.“ / „Do ist frei gehalten. Liegt trotzdem dort.“ – a fact, no tone; undefined on an ordinary day (the lead
 * stays). Counted as the board counts: the open things' rows of that day and the dated turns shown there.
 */
export async function dayNote(
  date: string,
  run: UserRun,
  /** The lead to keep („Zahnarzt liegt auf Do · fest“); without one the plain „Liegt auf Mo.“ form is used. */
  keep: string | undefined,
): Promise<string | undefined> {
  const inputs = run.outcome.inputs;
  const plan = inputs.days.find((d) => d.date === date);
  if (!plan) return undefined;
  if (plan.availableMin === 0)
    return keep
      ? `${keep}\n${tPlanner.toast.keptFree(dayName(date))}`
      : tPlanner.toast.keptFree(dayName(date));
  const room = roomOn(inputs, await assignmentRepo.active().toArray(), date);
  if (room === undefined || room >= 0) return undefined;
  return keep ? `${keep}\n${tPlanner.toast.overNow}` : tPlanner.toast.laidOver(dayName(date));
}

type RoomInputs = Pick<
  RunInputs,
  'days' | 'entries' | 'removeKeys' | 'turns' | 'items' | 'settings'
>;

/**
 * The minutes a day still holds (negative: more planned than plannable), counted as the board counts: a fixed block only
 * what no timed blocker covers, a dated turn on its day. `undefined`: the day is outside the horizon.
 */
export function roomOn(
  inputs: RoomInputs,
  stored: readonly AssignmentRow[],
  date: string,
): number | undefined {
  const plan = inputs.days.find((d) => d.date === date);
  if (!plan) return undefined;
  const open = new Set(
    inputs.entries.filter((e) => !e.done).map((e) => itemKeyOf(e.moduleId, e.id)),
  );
  const rows = stored.filter(
    (r) => r.date === date && open.has(r.itemKey) && !inputs.removeKeys.has(r.itemKey),
  );
  const timed = rows.filter((r) => r.from && r.to);
  const charges = fixedCharges(
    timed.map((r) => ({ minutes: r.minutes, from: r.from, to: r.to })),
    plan.blockers,
  );
  const turns = inputs.turns.filter((x) => x.date === date);
  const turnMin = turns.reduce((n, x) => {
    const item = inputs.items.find((i) => `${i.key}#0` === x.id);
    return n + (item?.durationMin ?? DEFAULT_MIN);
  }, 0);
  const planned =
    rows.filter((r) => !(r.from && r.to)).reduce((n, r) => n + r.minutes, 0) +
    charges.reduce((n, c) => n + c, 0) +
    turnMin;
  return capacity(plan, inputs.settings).usable - planned;
}

/**
 * QA 7 P2 (Sven, 2026-12-02): a thing laid without a day word lies on `from` while it fits there, else on the next day
 * of the horizon with room for it (a day kept free never; a shown day kept free keeps it). No day has room: it stays
 * on `from` (the toast says so).
 */
export function dayWithRoom(
  inputs: RoomInputs,
  stored: readonly AssignmentRow[],
  from: string,
  minutes: number,
): string {
  // A shown day kept free is his word for that day: the thing stays there (the toast says it is kept free).
  if (inputs.days.find((d) => d.date === from)?.availableMin === 0) return from;
  for (const d of inputs.days) {
    if (d.date < from || d.availableMin === 0) continue;
    const room = roomOn(inputs, stored, d.date);
    if (room !== undefined && room >= minutes) return d.date;
  }
  return from;
}
