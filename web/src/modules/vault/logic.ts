import { DOCUMENT_MAX_BYTES } from '@/core/io/documentFile';
import { compareText } from '@/core/i18n/format';
import { minusNotice } from '@/core/deadline/notice';
import { addDaysStr, addMonthsStr, daysBetween } from '@/core/time/dates';
import { isBuiltin } from './categories';
import type { BuiltinCategory, DocCategory, VaultDocument } from './schema';

/** One file's limit: the same as „Zu Unterlagen …“ in Downloads and the shell's read (`core/io/documentFile.ts`). */
export const MAX_FILE_BYTES = DOCUMENT_MAX_BYTES;

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

type D = Pick<VaultDocument, 'endDate' | 'expiresOn' | 'noticeDays' | 'noticeMonths'>;

/** End date of a document; `expiresOn` is what documents carried before 0.6.0. */
export const endOf = (d: Pick<VaultDocument, 'endDate' | 'expiresOn'>): string | undefined =>
  d.endDate ?? d.expiresOn;

/** Last day to cancel; only for entries with an end date and a notice period. */
export function cancelDeadline(d: D): string | undefined {
  const end = endOf(d);
  return end && d.noticeDays !== undefined
    ? minusNotice(end, { days: d.noticeDays, months: d.noticeMonths })
    : undefined;
}

export type Status = 'expired' | 'act-now' | 'missed' | 'soon' | 'ok' | 'open-ended';

/** The three states the head's line and the widget count: expired, a deadline in sight, fine. */
export type StateGroup = 'expired' | 'due' | 'ok';
export function stateGroup(s: Status): StateGroup {
  // A passed cancellation deadline is no deadline "in sight" any more: the term simply runs on.
  return s === 'expired' ? 'expired' : s === 'act-now' || s === 'soon' ? 'due' : 'ok';
}

/** Days before a cancellation deadline from which an entry counts as "soon". */
export const SOON_DAYS = 30;
/** Days before the end of a document without a deadline (passport, warranty) that count as "soon". */
export const EXPIRY_SOON_DAYS = 60;

/**
 * - expired: the end date has passed
 * - act-now: the cancellation deadline is today or within 7 days (and not yet passed)
 * - missed: the cancellation deadline has passed but the contract has not ended yet (it runs on)
 * - soon: the deadline is within `SOON_DAYS`, or the end within `EXPIRY_SOON_DAYS` (no deadline)
 */
export function statusOf(d: D, today: string): Status {
  const end = endOf(d);
  if (!end) return 'open-ended';
  if (end < today) return 'expired';
  const deadline = cancelDeadline(d);
  if (deadline && deadline >= today) {
    const days = daysBetween(today, deadline);
    if (days <= 7) return 'act-now';
    return days <= SOON_DAYS ? 'soon' : 'ok';
  }
  if (deadline) return 'missed';
  const days = daysBetween(today, end);
  return days <= EXPIRY_SOON_DAYS ? 'soon' : 'ok';
}

/** The date that matters next: the deadline while it lies ahead, otherwise the end. */
export function nextRelevantDate(d: D, today: string): string | undefined {
  const deadline = cancelDeadline(d);
  if (deadline && deadline >= today) return deadline;
  return endOf(d);
}

const RANK: Record<Status, number> = {
  'act-now': 0,
  expired: 1,
  soon: 2,
  // No badge and nothing to do: after everything that says it is near.
  missed: 3,
  ok: 4,
  'open-ended': 5,
};

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Filter by folder and search text. `shownCategory` maps a document to the category it is shown in (a gone
 * category counts as "Ohne Kategorie", see `categoryOfDoc`); `categoryName` lets the search find a folder's
 * documents by the folder's name.
 */
export function filterDocuments<T extends VaultDocument>(
  docs: readonly T[],
  opts: {
    category: DocCategory | 'all';
    query: string;
    shownCategory?: (d: T) => DocCategory;
    categoryName?: (id: DocCategory) => string;
  },
): T[] {
  const q = fold(opts.query.trim());
  const shown = opts.shownCategory ?? ((d: T) => d.category);
  return docs
    .filter((d) => opts.category === 'all' || shown(d) === opts.category)
    .filter(
      (d) =>
        !q ||
        fold(
          `${d.title} ${d.provider ?? ''} ${d.note ?? ''} ${d.fileName ?? ''} ${opts.categoryName?.(shown(d)) ?? ''}`,
        ).includes(q),
    );
}

/** Act now first, then expired, soon, a passed deadline, ok (by the relevant date), open-ended last; ties alphabetical. */
export function sortDocuments<T extends VaultDocument>(docs: readonly T[], today: string): T[] {
  return [...docs].sort((a, b) => {
    const sa = statusOf(a, today);
    const sb = statusOf(b, today);
    if (RANK[sa] !== RANK[sb]) return RANK[sa] - RANK[sb];
    const da = nextRelevantDate(a, today) ?? '9999-12-31';
    const db = nextRelevantDate(b, today) ?? '9999-12-31';
    return da.localeCompare(db) || compareText(a.title, b.title);
  });
}

/** Keeps a download name safe for file systems. */
export const safeFileName = (name: string): string => name.replace(/[\\/:*?"<>|]+/g, '_');

/** Ready-made papers the start-data wizard offers (texts live in `strings.ts`, category per paper). */
export const PAPER_TEMPLATES = [
  'passport',
  'idCard',
  'license',
  'vehicleInspection',
  'healthCard',
  'vaccination',
  'rental',
  'policies',
] as const;
export type PaperTemplate = (typeof PAPER_TEMPLATES)[number];

/**
 * Categories with a "Verlängert" button: whatever is renewed rather than replaced (a contract, an insurance, a
 * passport, the vehicle inspection under "Ohne Kategorie", and every category the user made). A warranty ends; a tax paper has no term.
 */
export const RENEWABLE: readonly BuiltinCategory[] = [
  'identity',
  'insurance',
  'contract',
  'health',
  'other',
];
/** Whether documents of a category are renewed: the built-in ones above, and every category the user made. */
export const isRenewable = (category: DocCategory): boolean =>
  isBuiltin(category) ? RENEWABLE.includes(category) : true;

/** Days before the end from which a contract whose cancellation deadline has passed offers "Verlängert". */
const RENEW_MISSED_DAYS = 30;
/** Days an expired document stays on the rail and keeps "Verlängert"; older ones are only counted. */
const PAST_DAYS = 90;

/**
 * "Verlängert" is offered around the end: from the day the cancellation deadline is a week away, or while a paper
 * without a deadline reads "Läuft bald ab" (`EXPIRY_SOON_DAYS`), until `PAST_DAYS` after the end. A contract
 * whose deadline has passed runs on: it offers the button only for the last weeks of its term, not for months on
 * end (the user may have cancelled in time; there is no state for that). What ran out long ago is history, not a
 * call to act.
 */
export function canRenew(
  d: Pick<VaultDocument, 'category'> & D,
  state: Status,
  today: string,
): boolean {
  const end = endOf(d);
  if (!end || !isRenewable(d.category)) return false;
  const left = daysBetween(today, end);
  if (state === 'expired') return -left <= PAST_DAYS;
  if (state === 'missed') return left <= RENEW_MISSED_DAYS;
  // A paper without a cancellation deadline (a passport, the vehicle inspection) is renewed before it runs out:
  // the button shows as long as it reads "Läuft bald ab".
  if (state === 'soon' && cancelDeadline(d) === undefined) return true;
  return state === 'act-now';
}

/** Last day of a term of `n` months that starts on `from` (BGB § 188: a day the last month lacks is its last day). */
function termEnd(from: string, n: number): string {
  const after = addMonthsStr(from, n);
  const clamped = Number(after.slice(8)) < Number(from.slice(8));
  return clamped ? after : addDaysStr(after, -1);
}

/** The whole months a term from `from` to `end` (inclusive) lasts; undefined when it is no whole number. */
function wholeMonths(from: string, end: string): number | undefined {
  const guess =
    (Number(end.slice(0, 4)) - Number(from.slice(0, 4))) * 12 +
    Number(end.slice(5, 7)) -
    Number(from.slice(5, 7));
  return [guess, guess + 1].find((n) => n >= 1 && termEnd(from, n) === end);
}

type R = Pick<VaultDocument, 'startDate' | 'endDate' | 'expiresOn' | 'noticeDays' | 'noticeMonths'>;

/**
 * A paper without a cancellation deadline renewed before its end (a passport in its last weeks): a new paper that
 * starts now, not the old term going on. Nothing is proposed (its new end is on the paper, not a sum), and the new
 * term starts today. A contract with a deadline goes on from its end, whenever it is renewed.
 */
export const renewedEarly = (d: R, today: string): boolean => {
  const end = endOf(d);
  return !!end && today < end && cancelDeadline(d) === undefined;
};

/**
 * The end date "Verlängert" proposes: one more term of the same length. The term runs from `startDate` to the end
 * inclusive; in whole months when it is that (1 Jan – 31 Dec → 31 Dec of the next year, 1 Feb – 28 Feb → 31 Mar,
 * 29 Feb 2024 – 28 Feb 2025 → 28 Feb 2026), otherwise in days. Without a start (a passport, the vehicle
 * inspection: only an end) nothing is proposed.
 */
export function renewedEnd(d: R, today: string): string | undefined {
  const end = endOf(d);
  if (!end || !d.startDate || d.startDate > end || renewedEarly(d, today)) return undefined;
  const next = addDaysStr(end, 1);
  const months = wholeMonths(d.startDate, end);
  return months ? termEnd(next, months) : addDaysStr(next, daysBetween(d.startDate, next) - 1);
}

/**
 * What a renewal writes: the new end, and the new term's first day in place of the old start (so the next
 * renewal proposes one term again, not two). A document without a start keeps none.
 */
export function renewPatch(
  d: R,
  newEnd: string,
  today: string,
): Pick<VaultDocument, 'startDate' | 'endDate' | 'expiresOn'> {
  const end = endOf(d);
  return {
    startDate:
      d.startDate && end ? (renewedEarly(d, today) ? today : addDaysStr(end, 1)) : d.startDate,
    endDate: newEnd,
    expiresOn: undefined,
  };
}

export type DateKind = 'cancel' | 'end';

/** What the date that matters next is: the last day to cancel while it lies ahead, otherwise the end. */
export function dateKind(d: D, today: string): DateKind {
  const deadline = cancelDeadline(d);
  return deadline !== undefined && deadline >= today ? 'cancel' : 'end';
}

/** One row of the "Fristen" timeline: a document and the date that matters next. */
export interface DeadlineRow<T> {
  doc: T;
  date: string;
  state: Status;
  /** What the date is: the last day to cancel, or the end. */
  kind: DateKind;
}

/**
 * Every document with a date, oldest first: what has run out, then what comes. Undated ones are left out. What
 * ran out more than `PAST_DAYS` ago is counted in `older` instead: the past must not grow for years and push
 * "Heute" off the screen.
 */
export function deadlineRows<T extends VaultDocument>(
  docs: readonly T[],
  today: string,
): { rows: DeadlineRow<T>[]; older: number } {
  const all = docs
    .flatMap((doc): DeadlineRow<T>[] => {
      const date = nextRelevantDate(doc, today);
      if (!date) return [];
      return [{ doc, date, state: statusOf(doc, today), kind: dateKind(doc, today) }];
    })
    .sort((a, b) => a.date.localeCompare(b.date) || compareText(a.doc.title, b.doc.title));
  const old = (r: DeadlineRow<T>) =>
    r.state === 'expired' && daysBetween(r.date, today) > PAST_DAYS;
  return { rows: all.filter((r) => !old(r)), older: all.filter(old).length };
}

/** Number of documents per category (for the folder tabs). */
export function countByCategory(
  docs: readonly Pick<VaultDocument, 'category'>[],
): Partial<Record<DocCategory, number>> {
  const out: Partial<Record<DocCategory, number>> = {};
  for (const d of docs) out[d.category] = (out[d.category] ?? 0) + 1;
  return out;
}
