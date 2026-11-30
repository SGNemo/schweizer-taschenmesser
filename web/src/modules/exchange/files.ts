import { numberFormat } from '@/core/i18n/format';
import type { ExchangeFile, ExchangeQueued } from '@/core/platform/types';
import { t } from '@/strings';

/**
 * File cards (package 2c): what a card says about a file, worded calmly (FOCUS-GUIDELINES: no
 * alarm, no time promised – `at` is when the record was made, not when anything expires).
 * `side` is this device; the other end is named from it.
 */
export type Side = 'pc' | 'phone';

const other = (side: Side): Side => (side === 'pc' ? 'phone' : 'pc');

/** States that are over: the card can go, an outgoing one can be sent again. */
export function finished(f: Pick<ExchangeFile, 'state'>): boolean {
  return !['asking', 'receiving', 'sending', 'paused', 'queued', 'waiting'].includes(f.state);
}

/** Withdrawn offers and prompts disappear quietly: never a card. */
export function shown(f: Pick<ExchangeFile, 'state'>): boolean {
  return f.state !== 'withdrawn';
}

export function percentOf(f: Pick<ExchangeFile, 'done' | 'size'>): number {
  if (f.size <= 0) return 0;
  return Math.max(0, Math.min(100, Math.floor((f.done / f.size) * 100)));
}

const IMAGE_NAME = /\.(jpe?g|png|gif|webp)$/i;

/** Whether the card is an image card (a preview is asked for; the shell decides by the bytes). */
export function isImage(f: Pick<ExchangeFile, 'mime' | 'name'>): boolean {
  return /^image\/(jpeg|png|gif|webp)$/i.test(f.mime) || IMAGE_NAME.test(f.name);
}

/**
 * The name in two parts for a cut in the middle: the start may be cut with „…“, the end – the
 * last characters with the extension – always shows.
 */
export function splitName(name: string): { start: string; end: string } {
  const dot = name.lastIndexOf('.');
  const extLen = dot > 0 && name.length - dot <= 32 ? name.length - dot : 0;
  const keep = Math.min(name.length, Math.max(extLen + 4, 8));
  if (name.length <= keep) return { start: '', end: name };
  return { start: name.slice(0, name.length - keep), end: name.slice(name.length - keep) };
}

/**
 * A trailing `_` on the extension: what the shell adds to a defused shortcut or theme type, or to
 * a name cut so it would not end in a new extension. A name without an extension (`notes_`) is
 * the sender's own.
 */
export function hasGuard(name: string): boolean {
  return /\.[^.]+_$/.test(name);
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

/** Sizes in powers of 1024, labelled like the system does. */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '–';
  let v = bytes;
  let i = 0;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  const digits = i === 0 || v >= 100 ? 0 : 1;
  return `${numberFormat({ maximumFractionDigits: digits }).format(v)} ${UNITS[i]}`;
}

/**
 * The one calm line under a file card, or `null`. `answered`: this side said yes already;
 * `streaming`: another file is coming in right now (only then „Startet, sobald …“).
 */
export function fileLine(
  f: ExchangeFile,
  side: Side,
  answered = false,
  streaming = false,
): string | null {
  const s = t.exchange.files;
  const peer = other(side);
  const incoming = f.direction === 'in';
  switch (f.state) {
    case 'asking':
      if (answered) return streaming ? s.startsNext : s.accepted;
      return f.reason === 'large' ? s.askLarge : f.reason === 'daily' ? s.askDaily : s.askOther;
    case 'receiving':
      return s.receiving(percentOf(f));
    case 'sending':
      return s.sending(percentOf(f));
    case 'paused':
      return s.pausedIn(peer);
    case 'queued':
      return s.queued(peer);
    case 'waiting':
      return s.waiting(peer);
    case 'done':
      return incoming ? null : s.delivered;
    case 'full':
      // in: no room here; out: no room there
      return s.full(incoming ? side : peer);
    case 'declined':
      return s.declined;
    case 'refused':
      switch (f.reason) {
        case 'full':
          return s.full(peer);
        case 'declined':
          return s.declined;
        case 'too-large':
          return s.tooLargeFor(peer);
        case 'not-granted':
          return s.notGranted;
        default:
          return s.rejected;
      }
    case 'failed':
      return f.reason === 'changed' ? s.changed : f.reason === 'expired' ? s.expired : s.failed;
    case 'mismatch':
      return incoming ? s.mismatchIn : s.mismatchOut;
    case 'cancelled':
      return s.cancelled;
    default:
      return null;
  }
}

/** What a pick or a drop gave, as calm lines (nothing when every file went). */
export function queuedLines(q: ExchangeQueued): string[] {
  const lines: string[] = [];
  if (q.tooLarge > 0) lines.push(t.exchange.files.tooLarge(q.tooLarge));
  if (q.unreadable > 0) lines.push(t.exchange.files.unreadable(q.unreadable));
  return lines;
}

/** Tokens this page said yes to that still ask (another file comes in first). Memory only. */
export const answered = new Set<string>();

/** Answered tokens that stopped asking leave the set (checked against every file, all devices). */
export function pruneAnswered(all: readonly ExchangeFile[]): void {
  for (const token of answered) {
    if (!all.some((f) => f.token === token && f.state === 'asking')) answered.delete(token);
  }
}

/** Why an answer did not go through, as a calm line. */
export function answerProblem(e: unknown): string {
  const code = e instanceof Error ? e.message : 'failed';
  return code === 'busy-controlled' ? t.exchange.files.busyControlled : t.exchange.files.failed;
}

/** Why the receive folder did not change, as a calm line. */
export function folderProblem(e: unknown): string {
  const code = e instanceof Error ? e.message : 'failed';
  if (code === 'busy') return t.exchange.files.folder.busy;
  return pickProblem(code) ?? t.exchange.files.failed;
}

/** A pick's or a drop's error as a calm line; `null` for a cancelled dialog. */
export function pickProblem(code: string | null): string | null {
  switch (code) {
    case null:
    case 'cancelled':
      return null;
    case 'paused':
      return t.exchange.files.paused;
    case 'busy-controlled':
      return t.exchange.files.busyControlled;
    case 'no-folder':
      return t.exchange.files.folder.none;
    default:
      return t.exchange.files.pickFailed;
  }
}
