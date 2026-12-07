/**
 * `contributions.chatContext`: the plan as context of a chat, only when the person attaches it to that chat and only
 * after seeing the text (the chat's preview). The planner keeps no `aiSchema`: the global assistant, search and the data
 * API never see it. What goes in: days, free minutes, titles with minutes, „fest“ and hard due dates – the format „Plan
 * einfügen“ reads back, so an answer in the same shape becomes a proposal (`ChatPasteDialog`, nothing written before
 * its own confirm button). Blocker labels and day notes stay on the device unless the chat's switch for them is on.
 * The words of the text are German on purpose: they are the parser's words (`pastePlan.ts`), not UI text.
 */
import {
  collectCalendarItems,
  collectPiles,
  collectPlanBlocks,
  collectPlannable,
} from '@/core/modules/contributions';
import type { ChatContextSource } from '@/core/modules/types';
import { getMeta } from '@/core/db/metaKv';
import { addDays } from '@/core/plan/dates';
import { isoWeekday } from '@/core/time/dates';
import { today as todayNow } from '@/core/time/now';
import { tPlanner } from '@/strings.planner';
import { laterThings } from './actions';
import { boardInputs, SOURCE_REACH } from './assemble';
import { buildBoard, type Board, type BoardDay, type BoardRow, type WaitingRow } from './board';
import { looksLikePlan, readPastedPlan } from './pastePlan';
import { pileAreas } from './piles';
import { getPlannerSettings } from './prefs';
import { assignmentRepo, dayRepo, itemRepo } from './repo';
import { LAST_RUN_KEY, requestedIds, type LastRun } from './run';
import { activeSources } from './services';

/** Today and the next 13 days. */
export const CHAT_HORIZON = 14;

const WEEKDAYS = [
  'Montag',
  'Dienstag',
  'Mittwoch',
  'Donnerstag',
  'Freitag',
  'Samstag',
  'Sonntag',
] as const;

/** „Montag“ for an ISO day. */
const weekday = (date: string) => WEEKDAYS[isoWeekday(date) - 1]!;
/** „8.12.“ for an ISO day (the parser reads it back, with the nearest year). */
const dm = (date: string) => `${Number(date.slice(8, 10))}.${Number(date.slice(5, 7))}.`;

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

function thingLine(x: Thing, condensed: boolean): string {
  const min =
    x.minutes && (!x.guess || !condensed) ? ` (${x.guess ? 'ca. ' : ''}${x.minutes} Min)` : '';
  return `- ${oneLine(x.title)}${min}${x.locked ? ' · fest' : ''}${x.due ? ` · fällig ${dm(x.due)}` : ''}`;
}

function dayBlock(d: DayPart, options: readonly string[], condensed: boolean): string {
  const blockers = options.includes('blockers');
  const notes = options.includes('notes');
  const head = `${weekday(d.date)} ${dm(d.date)}:`;
  const free = d.off ? 'frei: 0 Min (freier Tag).' : `frei: ${d.free} Min.`;
  const goal = notes && d.goal ? `Ziel: ${oneLine(d.goal)}` : undefined;
  // Empty days as one line when the text must be short. Every meta line ends in a stop: the paste reader skips it.
  if (condensed && d.things.length === 0 && d.taken.length === 0 && !goal)
    return `${weekday(d.date)} ${dm(d.date)}: nichts geplant, ${free}`;
  const taken = d.taken.map((b) => {
    const when = b.from && b.to ? `${b.from}–${b.to}` : `${b.min} Min`;
    return `belegt: ${when}${blockers && b.label ? ` ${oneLine(b.label)}` : ''}.`;
  });
  return [
    head,
    free,
    ...(goal ? [goal] : []),
    ...taken,
    ...d.things.map((x) => thingLine(x, condensed)),
  ].join('\n');
}

/**
 * The chat text within `budget` characters: full first; then condensed (no guessed minutes, empty days as one line);
 * then dropped from the end – „Nächste Wochen“, then „Noch offen“, then the farthest days – and `dropped` names it.
 * Pure.
 */
export function planContextText(
  input: PlanContextInput,
  options: readonly string[],
  budget: number,
): { text: string; dropped?: string } {
  const render = (
    days: readonly DayPart[],
    open: readonly Thing[],
    later: readonly Thing[],
    condensed: boolean,
  ) =>
    [
      `Heute: ${weekday(input.today)} ${input.today}.`,
      ...days.map((d) => dayBlock(d, options, condensed)),
      ...(input.week.length
        ? [['Diese Woche, ohne Tag:', ...input.week.map((x) => thingLine(x, condensed))].join('\n')]
        : []),
      ...(open.length
        ? [['Noch offen:', ...open.map((x) => thingLine(x, condensed))].join('\n')]
        : []),
      ...(later.length
        ? [['Nächste Wochen:', ...later.map((x) => thingLine(x, condensed))].join('\n')]
        : []),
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
      ? [
          words.droppedDays(
            `${weekday(input.days[days.length]!.date).slice(0, 2)} ${dm(input.days[days.length]!.date)}`,
          ),
        ]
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

/** The board of the next `CHAT_HORIZON` days, read as the „Heute“ card reads it (`today.ts`); nothing is written. */
async function readBoard(day: string): Promise<Board> {
  const ctx = { today: day, until: addDays(day, SOURCE_REACH - 1) };
  const [manifests, settings, dayRows, itemRows, assignments, last] = await Promise.all([
    activeSources(),
    getPlannerSettings(),
    dayRepo.active().toArray(),
    itemRepo.active().toArray(),
    assignmentRepo.active().toArray(),
    getMeta<LastRun>(LAST_RUN_KEY),
  ]);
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

/** Answer-format instructions (German: the paste reader's words). No user data. */
export const PLAN_INSTRUCTIONS =
  'Wenn du einen Plan vorschlägst: erst ein kurzer Satz, dann der Plan. Pro Tag eine Überschrift wie „Montag 8.12.:“, darunter Zeilen „- <exakter Titel> (<N> Min)“. Was auf später geschoben wird, kommt unter „Nächste Wochen:“. Übernimm Titel genau so, wie sie in den Daten stehen, ohne „· fest“ oder „· fällig …“. Dinge mit „fest“ bleiben an ihrem Tag. Plane an keinem Tag mehr Minuten als dort „frei“ steht. Zum Verkleinern gib einfach weniger Minuten an. Nenne nur Dinge, die sich ändern oder einen Platz bekommen sollen. Erfinde keine Dinge, außer die Person bittet um neue.';

const source: ChatContextSource = {
  options: [
    {
      id: 'blockers',
      label: () => tPlanner.chatAi.blockers,
      hint: () => tPlanner.chatAi.blockersHint,
    },
    { id: 'notes', label: () => tPlanner.chatAi.notes, hint: () => tPlanner.chatAi.notesHint },
  ],
  async build({ today, options, budget }) {
    const [board, later] = await Promise.all([readBoard(today), laterThings()]);
    return planContextText(planContextInput(board, later, today), options, budget);
  },
  instructions: () => PLAN_INSTRUCTIONS,
  proposal: {
    labels: {
      title: () => tPlanner.chatAi.proposalTitle,
      done: () => tPlanner.chatAi.proposalDone,
    },
    // A plan with at least one thing under a day or „Nächste Wochen“ heading – not any answer of two lines.
    detect: (text) =>
      looksLikePlan(text) &&
      readPastedPlan(text, todayNow()).things.some((x) => x.when.kind !== 'none'),
    dialog: () => import('./components/ChatPasteDialog'),
  },
};

export default source;
