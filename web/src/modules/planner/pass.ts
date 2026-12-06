/**
 * The pass „Einmal durchgehen“ (planner day room 3, CONCEPT §4, hand-off 03): which things it shows, which it may tick
 * and when it is offered. Pure – reads only the board, never a clock (`today` comes in), writes nothing.
 *
 * - „Von vorher“ (`left`) = open things with a row on a day before today (the board's „Noch offen“) plus late money
 *   („Frist vorbei“, on no day). Synced data only, so two devices agree on the offer.
 * - „Neu dazugekommen“ (`fresh`) = things the board lists that were not listed at the end of the last pass (`known`,
 *   device-local `_meta`) and are not `left`. No `known` yet → nothing is new.
 * The offer's pile is read from synced rows; its dismissal (`planner.passDismissed`) is device-local.
 * - `onDay` / `noDay` = every other open thing, shown only after „Alle offenen zeigen“.
 * Members of the routines group (recurring turns, a habit's day-bound turn) are in none: they are no pile.
 */
import { isDayBound } from './days';
import type { Board, BoardRow, WaitingRow } from './board';
import { tPlanner } from '@/strings.planner';

export const PASS_KNOWN_KEY = 'planner.passKnown';
export const PASS_DRAFT_KEY = 'planner.passDraft';
export const PASS_DISMISSED_KEY = 'planner.passDismissed';
/** The offer stands from this many things from before (CONCEPT §4: „einiges“, never one or two). */
export const PASS_OFFER_MIN = 5;

/** One thing in the pass: the first row the board shows for it. */
export interface PassRow {
  itemKey: string;
  title: string;
  row: BoardRow | WaitingRow;
  /** The day its row lies on (`left`, `onDay`); none for late money and things without a day. */
  date?: string;
  /** Late money („Frist vorbei“): listed in step 1 only. */
  late?: true;
}

export interface PassLists {
  left: PassRow[];
  fresh: PassRow[];
  onDay: PassRow[];
  noDay: PassRow[];
}

/**
 * The draft of a pass under way (`planner.passDraft`): the step, the ticked keys and whether „Alle offenen zeigen“
 * widened the lists – keys only, never a title.
 */
export interface PassDraft {
  step: 1 | 2 | 3;
  ticked: string[];
  /** „Alle offenen zeigen“: steps 2 and 3 work on every open thing, not only „Von vorher“ and „Neu dazugekommen“. */
  wide?: true;
}

const member = (r: Pick<BoardRow, 'entry'>) =>
  !r.entry || !!r.entry.recurring || isDayBound(r.entry);
const byDayTitle = (a: PassRow, b: PassRow) =>
  (a.date ?? '').localeCompare(b.date ?? '') || a.title.localeCompare(b.title);

/**
 * Every key the pass could list (`known` at the end of a pass): the four lists without a `known`, so the snapshot and
 * the lists never drift apart.
 */
export function listedKeys(board: Board, today: string): string[] {
  const l = passLists(board, undefined, today);
  return [...l.left, ...l.fresh, ...l.onDay, ...l.noDay].map((r) => r.itemKey);
}

/** The keys that count for the offer: „Von vorher“ (rows on a passed day plus late money). */
export function leftKeys(board: Board): string[] {
  const keys = new Set<string>();
  for (const r of [...board.open, ...board.late, ...board.lateFolded])
    if (!member(r)) keys.add(r.itemKey);
  return [...keys];
}

export function passLists(
  board: Board,
  known: readonly string[] | undefined,
  today: string,
): PassLists {
  const seen = new Set<string>();
  const once = (row: BoardRow | WaitingRow, extra: Partial<PassRow> = {}): PassRow | undefined => {
    if (member(row) || seen.has(row.itemKey)) return undefined;
    seen.add(row.itemKey);
    return { itemKey: row.itemKey, title: row.title, row, ...extra };
  };
  const left: PassRow[] = [];
  for (const r of board.open) {
    const p = once(r, { date: r.date });
    if (p) left.push(p);
  }
  for (const r of [...board.late, ...board.lateFolded]) {
    const p = once(r, { late: true });
    if (p) left.push(p);
  }
  left.sort((a, b) => Number(!!a.late) - Number(!!b.late) || byDayTitle(a, b));
  const knownSet = known ? new Set(known) : undefined;
  const fresh: PassRow[] = [];
  const onDay: PassRow[] = [];
  const noDay: PassRow[] = [];
  for (const d of board.days) {
    if (d.date < today) continue;
    for (const r of d.rows) {
      if (r.fixed || r.derived) continue;
      const p = once(r, { date: d.date });
      if (!p) continue;
      (knownSet && !knownSet.has(p.itemKey) ? fresh : onDay).push(p);
    }
  }
  for (const w of board.waiting) {
    if (!w.entry || w.reason === 'excluded') continue;
    const p = once(w, w.date ? { date: w.date } : {});
    if (!p) continue;
    if (knownSet && !knownSet.has(p.itemKey)) fresh.push(p);
    else if (w.date) onDay.push(p);
    else noDay.push(p);
  }
  fresh.sort(byDayTitle);
  onDay.sort(byDayTitle);
  // „Noch ohne Tag“: newest first (the board's own order of waiting things is kept – it lists the newest last).
  noDay.reverse();
  return { left, fresh, onDay, noDay };
}

/**
 * What step 1 may tick: rows whose source takes a tick (`canDone`) and would not refuse it – a day-bound habit turn is
 * no pass row anyway, so the count in P8/P18 is what is written.
 */
export const tickable = (rows: readonly PassRow[], canDone: (moduleId: string) => boolean) =>
  rows.filter((r) => !!r.row.entry && canDone(r.row.entry.moduleId));

/**
 * The offer (P2 + P1): the setting is on and at least five keys of „Von vorher“ are not in `planner.passDismissed`
 * (what he saw and left at the end of a pass, or ✕). The pile is synced data, so a pass done on one device ends the
 * offer on the other; the dismissal is this device's. A dismissal never blocks a later, different pile.
 */
export function offered(
  board: Board,
  settings: { passOffer?: boolean },
  dismissed: readonly string[] | undefined,
): boolean {
  if (settings.passOffer === false) return false;
  const gone = new Set(dismissed ?? []);
  return leftKeys(board).filter((k) => !gone.has(k)).length >= PASS_OFFER_MIN;
}

/** A stored draft, checked (a `_meta` value is untrusted): the step and keys, else nothing. */
export function readDraft(v: unknown): PassDraft | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const { step, ticked, wide } = v as { step?: unknown; ticked?: unknown; wide?: unknown };
  if (step !== 1 && step !== 2 && step !== 3) return undefined;
  const keys = Array.isArray(ticked)
    ? ticked.filter((k): k is string => typeof k === 'string')
    : [];
  return { step, ticked: keys, ...(wide === true ? { wide: true as const } : {}) };
}

/** A stored key list (`passKnown`, `passDismissed`), checked. */
export const readKeys = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((k): k is string => typeof k === 'string') : undefined;

/**
 * QA 7 P19/P20: the line about „Frist vorbei“, said once – in the first step the pass shows, never in every step. In
 * step 1 it names only the late things the step cannot tick (a cancellation): „Von vorher“ and „Frist vorbei“ then
 * agree. Later as the first step: how many stand there. `undefined`: no line.
 */
export function lateNote(
  step: number,
  firstStep: number,
  late: readonly PassRow[],
  shownLeft: readonly PassRow[],
): string | undefined {
  if (step !== firstStep || late.length === 0) return undefined;
  if (step > 1) return tPlanner.pass.late(late.length);
  const unticked = late.filter((r) => !shownLeft.includes(r)).length;
  return unticked > 0 ? tPlanner.pass.lateElse(unticked) : undefined;
}
