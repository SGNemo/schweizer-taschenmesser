/**
 * `contributions.chatContext`: the plan as context of a chat, only when the person attaches it to that chat and only
 * after seeing the text (the chat's preview). The planner keeps no `aiSchema`: the global assistant, search and the data
 * API never see it. What goes in: days, free minutes (and how much a day is over), titles with minutes, „fest“ and hard
 * due dates – the format „Plan einfügen“ reads back (`readsBack`, the reader's words in `tPlanner.chatText`), so an
 * answer in the same shape becomes a proposal (`ChatPasteDialog`, nothing written before its own confirm button).
 * Blocker labels and day goals stay on the device unless the chat's switch for them is on.
 */
import {
  collectCalendarItems,
  collectPiles,
  collectPlanBlocks,
  collectPlannable,
} from '@/core/modules/contributions';
import type { ChatContextSource } from '@/core/modules/types';
import { getMeta } from '@/core/db/metaKv';
import { dateTimeFormat } from '@/core/i18n/format';
import { addDays } from '@/core/plan/dates';
import { formatDay, parseDate } from '@/core/time/dates';
import { today as todayNow } from '@/core/time/now';
import { dePlanner, tPlanner } from '@/strings.planner';
import { laterThings } from './actions';
import { boardInputs, SOURCE_REACH } from './assemble';
import { buildBoard, type Board, type BoardDay, type BoardRow, type WaitingRow } from './board';
import { looksLikePlan, readPastedPlan, readsBack } from './pastePlan';
import { pileAreas } from './piles';
import { getPlannerSettings } from './prefs';
import { assignmentRepo, dayRepo, itemRepo } from './repo';
import { LAST_RUN_KEY, requestedIds, type LastRun } from './run';
import { activeSources } from './services';

/** Today and the next 13 days. */
export const CHAT_HORIZON = 14;

/** „Montag“ for an ISO day, in the UI language (the reader knows German and English weekdays). */
const weekday = (date: string) => formatDay(date, 'EEEE');
/** „8.12.“ for an ISO day (the reader reads it back, with the nearest year) – in every language. */
const dm = (date: string) => `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}.`;
/** A day heading without its colon: „Montag 8.12.“. */
const dayHead = (date: string) => `${weekday(date)} ${dm(date)}`;

/** One thing as the chat reads it; `guess` = minutes are only the default guess. */
interface Thing {
  title: string;
  minutes?: number;
  guess?: boolean;
  locked?: boolean;
  due?: string;
}

interface DayPart {
  date: string;
  free: number;
  /** Minutes the day holds beyond its capacity (`BoardDay.over`); 0 when it fits. */
  over?: number;
  off: boolean;
  taken: { from?: string; to?: string; min: number; label?: string }[];
  goal?: string;
  things: Thing[];
}

/** What the text is made of: pure, so the budget rules are testable without a database. */
export interface PlanContextInput {
  today: string;
  days: DayPart[];
  week: Thing[];
  open: Thing[];
  later: Thing[];
}

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * „- Titel (30 Min) · fest · fällig 9.12.“: the title as the reader reads it back (`readsBack` quotes one it would
 * change), the minutes, then the marks – only at the end of the line, where `withoutMarks` takes them off again.
 */
function thingLine(x: Thing, condensed: boolean): string {
  const w = tPlanner.chatText;
  const min =
    x.minutes && (!x.guess || !condensed)
      ? ` (${x.guess ? w.guess(x.minutes) : w.minutes(x.minutes)})`
      : '';
  const marks = [...(x.locked ? [w.locked] : []), ...(x.due ? [w.due(dm(x.due))] : [])];
  return `- ${readsBack(x.title)}${min}${marks.map((m) => ` · ${m}`).join('')}`;
}

function dayBlock(d: DayPart, options: readonly string[], condensed: boolean): string {
  const w = tPlanner.chatText;
  const blockers = options.includes('blockers');
  const notes = options.includes('notes');
  const free = d.off ? w.freeOff : w.free(d.free);
  // An over-full day says by how much; a line ending in a stop, as every meta line (the reader skips it).
  const over = d.over && d.over > 0 ? w.over(d.over) : undefined;
  // Never „Ziel: …“: the reader would take that line as the goal of a pasted plan.
  const goal = notes && d.goal ? w.goal(oneLine(d.goal)) : undefined;
  if (condensed && d.things.length === 0 && d.taken.length === 0 && !goal && !over)
    return w.emptyDay(dayHead(d.date), free);
  const taken = d.taken.map((b) =>
    w.taken(
      b.from && b.to ? `${b.from}–${b.to}` : w.minutes(b.min),
      blockers && b.label ? oneLine(b.label) : undefined,
    ),
  );
  return [
    `${dayHead(d.date)}:`,
    free,
    ...(over ? [over] : []),
    ...(goal ? [goal] : []),
    ...taken,
    ...d.things.map((x) => thingLine(x, condensed)),
  ].join('\n');
}

/** „Mo., 14.12.“ for the dropped line (UI text: formatted in the UI language). */
const shortDay = (date: string) =>
  dateTimeFormat({ weekday: 'short', day: 'numeric', month: 'numeric' }).format(parseDate(date));

/**
 * The chat text within `budget` characters: full first; then condensed (no guessed minutes, empty days as one line);
 * then dropped from the end – „Nächste Wochen“, then „Noch offen“, then the farthest days – and `dropped` names it.
 * „Noch offen“ comes before the first day heading: the reader keeps the place of the heading above, and a thing under
 * it must stay without a day. Pure.
 */
export function planContextText(
  input: PlanContextInput,
  options: readonly string[],
  budget: number,
): { text: string; dropped?: string } {
  const w = tPlanner.chatText;
  const block = (head: string, things: readonly Thing[], condensed: boolean) =>
    [`${head}:`, ...things.map((x) => thingLine(x, condensed))].join('\n');
  const render = (
    days: readonly DayPart[],
    open: readonly Thing[],
    later: readonly Thing[],
    condensed: boolean,
  ) =>
    [
      w.today(weekday(input.today), input.today),
      ...(open.length ? [block(w.open, open, condensed)] : []),
      ...days.map((d) => dayBlock(d, options, condensed)),
      ...(input.week.length ? [block(w.week, input.week, condensed)] : []),
      ...(later.length ? [block(w.later, later, condensed)] : []),
    ].join('\n\n');

  const full = render(input.days, input.open, input.later, false);
  if (full.length <= budget) return { text: full };
  let days = input.days;
  let open = input.open;
  let later = input.later;
  const fits = () => render(days, open, later, true).length <= budget;
  while (!fits() && later.length) later = later.slice(0, -1);
  while (!fits() && open.length) open = open.slice(0, -1);
  while (!fits() && days.length > 1) days = days.slice(0, -1);
  const words = tPlanner.chatAi;
  const dropped = [
    ...(later.length < input.later.length
      ? [words.droppedLater(input.later.length - later.length)]
      : []),
    ...(open.length < input.open.length
      ? [words.droppedOpen(input.open.length - open.length)]
      : []),
    ...(days.length < input.days.length
      ? [words.droppedDays(shortDay(input.days[days.length]!.date))]
      : []),
  ];
  let text = render(days, open, later, true);
  // Still too long (one day with very many things): cut at the last whole line.
  if (text.length > budget) {
    const cut = text.slice(0, Math.max(0, budget - 2));
    text = `${cut.slice(0, Math.max(0, cut.lastIndexOf('\n')))}\n…`;
  }
  return { text, ...(dropped.length ? { dropped: dropped.join(', ') } : {}) };
}

const thingOf = (r: BoardRow | WaitingRow, guess: boolean): Thing => ({
  title: r.title,
  ...(r.minutes ? { minutes: r.minutes } : {}),
  ...(guess ? { guess: true } : {}),
  ...('pinned' in r && r.pinned ? { locked: true } : {}),
  ...(r.hardDue ? { due: r.hardDue } : {}),
});

/** The board's parts as the chat reads them: each thing once (its first day, the minutes of all its parts there). */
export function planContextInput(
  board: Pick<Board, 'days' | 'waiting' | 'open'>,
  later: readonly { title: string }[],
  today: string,
): PlanContextInput {
  const seen = new Set<string>();
  const total = new Map<string, number>();
  for (const d of board.days)
    for (const r of [...d.rows, ...d.routines])
      if (r.entry && !r.fixed) total.set(r.itemKey, (total.get(r.itemKey) ?? 0) + r.minutes);
  const once = (key: string) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  };
  const days = board.days.map((d: BoardDay): DayPart => ({
    date: d.date,
    free: Math.max(0, d.free),
    ...(d.over > 0 ? { over: d.over } : {}),
    off: d.off,
    taken: [
      ...d.blockers.map((b) => ({
        ...(b.from ? { from: b.from } : {}),
        ...(b.to ? { to: b.to } : {}),
        min: b.min,
        label: b.label,
      })),
      ...d.rows.flatMap((r) =>
        r.fixed ? [{ from: r.fixed.from, to: r.fixed.to, min: r.minutes, label: r.title }] : [],
      ),
    ],
    ...(d.row?.note ? { goal: d.row.note } : {}),
    things: [...d.rows, ...d.routines]
      .filter((r) => r.entry && !r.fixed && once(r.itemKey))
      .map((r) => ({ ...thingOf(r, r.approx), minutes: total.get(r.itemKey) ?? r.minutes })),
  }));
  const week = board.waiting
    .filter((w) => w.entry && w.reason !== 'later' && w.reason !== 'excluded' && once(w.itemKey))
    .map((w) =>
      thingOf(w, w.item?.durationMin === undefined && w.entry?.durationMin === undefined),
    );
  const open = board.open.filter((r) => once(r.itemKey)).map((r) => thingOf(r, r.approx));
  return { today, days, week, open, later: later.map((l) => ({ title: l.title })) };
}

/**
 * The board of the next `CHAT_HORIZON` days, read as the „Heute“ card reads it (`today.ts`); nothing is written.
 * With `visible` (the chat's visible modules) it collects only from those sources; the planner's own rows stay.
 */
async function readBoard(day: string, visible?: readonly string[]): Promise<Board> {
  const ctx = { today: day, until: addDays(day, SOURCE_REACH - 1) };
  const seen = (moduleId: string) =>
    !visible || moduleId === 'planner' || visible.includes(moduleId);
  const [manifests, settings, dayRows, allItems, allAssignments, last] = await Promise.all([
    activeSources().then((all) => all.filter((m) => seen(m.id))),
    getPlannerSettings(),
    dayRepo.active().toArray(),
    itemRepo.active().toArray(),
    assignmentRepo.active().toArray(),
    getMeta<LastRun>(LAST_RUN_KEY),
  ]);
  // The planner's rows of a hidden source's things (they may carry its titles) stay out as well.
  const itemRows = allItems.filter((r) => seen(r.source.module));
  const assignments = allAssignments.filter((a) => seen(a.itemKey.split(':')[0] ?? ''));
  const areas = pileAreas(settings);
  const [entries, calendar, blocks, parts] = await Promise.all([
    collectPlannable(ctx, manifests, requestedIds(itemRows)),
    collectCalendarItems({ from: day, to: addDays(day, CHAT_HORIZON - 1) }, manifests),
    collectPlanBlocks(ctx, manifests),
    areas.size > 0
      ? collectPiles(ctx, manifests).then((ps) => ps.filter((p) => areas.has(p.area)))
      : Promise.resolve([]),
  ]);
  const { input, last: lastRun } = boardInputs({
    day,
    settings,
    own: { dayRows, itemRows, assignments, last },
    entries,
    calendar,
    blocks,
    parts,
  });
  return buildBoard({
    ...input,
    today: day,
    span: CHAT_HORIZON,
    unplaced: lastRun?.unplaced ?? [],
  });
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A mark of `thingLine` at the very end of a line: „ · fest“, „ · fällig 9.12.“ (UI language and German source). */
function markAtEnd(): RegExp {
  const words = [tPlanner.chatText, dePlanner.chatText];
  const locked = words.map((w) => escape(w.locked));
  const due = words.map(
    (w) => `${escape(w.due('').trim())}\\s+\\d{1,2}\\.\\d{1,2}\\.(?:\\d{2,4})?`,
  );
  return new RegExp(`\\s+·\\s+(?:${[...locked, ...due].join('|')})\\s*$`, 'i');
}

const BULLET_LINE = /^\s*(?:[-*•–+]|\d{1,2}[.)])\s+/;

/**
 * The context's own marks a chat may copy back („· fest“, „· fällig 9.12.“) are no part of a title: taken off a bullet
 * line only at its end – after the minutes or just before them – never inside a title. Pure.
 */
export function withoutMarks(text: string): string {
  const mark = markAtEnd();
  return text
    .split('\n')
    .map((line) => {
      if (!BULLET_LINE.test(line)) return line;
      let rest = line.replace(/\s+$/, '');
      let tail = '';
      for (;;) {
        const m = mark.exec(rest);
        if (m) {
          rest = rest.slice(0, m.index);
          continue;
        }
        // „Titel · fest (30 Min)“: the minutes stay, the mark before them goes.
        const paren = /\s*\([^()]*\)$/.exec(rest);
        if (paren && !tail && mark.test(rest.slice(0, paren.index))) {
          tail = paren[0];
          rest = rest.slice(0, paren.index);
          continue;
        }
        return rest + tail;
      }
    })
    .join('\n');
}

/**
 * Answer-format instructions, German source (no user data). The chat reads `planInstructions()` – the UI language's –
 * at call time; this constant is the German text for the pins that compare against it.
 */
export const PLAN_INSTRUCTIONS: string = dePlanner.chatText.instructions;

/** Answer-format instructions in the UI language: the reader's words, no user data. */
export const planInstructions = (): string => tPlanner.chatText.instructions;

const source: ChatContextSource = {
  options: [
    {
      id: 'blockers',
      label: () => tPlanner.chatAi.blockers,
      hint: () => tPlanner.chatAi.blockersHint,
    },
    { id: 'notes', label: () => tPlanner.chatAi.notes, hint: () => tPlanner.chatAi.notesHint },
  ],
  async build({ today, options, budget, visible }) {
    const sources = visible
      ? activeSources().then((all) =>
          all.filter((m) => m.id === 'planner' || visible.includes(m.id)),
        )
      : undefined;
    const [board, later] = await Promise.all([
      readBoard(today, visible),
      sources ? sources.then((ms) => laterThings(ms)) : laterThings(),
    ]);
    return planContextText(planContextInput(board, later, today), options, budget);
  },
  instructions: planInstructions,
  proposal: {
    labels: {
      title: () => tPlanner.chatAi.proposalTitle,
      done: () => tPlanner.chatAi.proposalDone,
    },
    // A plan with at least one thing under a day or „Nächste Wochen“ heading – not any answer of two lines.
    // Read as the dialog will read it: without the context's marks.
    detect: (text) => {
      const plain = withoutMarks(text);
      return (
        looksLikePlan(plain) &&
        readPastedPlan(plain, todayNow()).things.some((x) => x.when.kind !== 'none')
      );
    },
    dialog: () => import('./components/ChatPasteDialog'),
  },
};

export default source;
