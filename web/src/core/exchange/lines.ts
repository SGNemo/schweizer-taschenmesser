import type { ExchangeQueued } from '@/core/platform/types';
import { t } from '@/strings';

/**
 * Device exchange, package 4: what one pick, drop or share queued, as calm lines – one group line for the files that
 * go („3 Dateien gehen an deinen PC.“) and one line for what did not (its kinds summed up), never a line per file.
 * Used by the exchange page (picker, drop) and the share target (`pages/ShareTarget.tsx`), so it lives in core.
 */
export interface QueuedLinesOptions {
  /** The device the files go to. */
  to: 'pc' | 'phone';
  /**
   * Say the group line for a single file too (the share target: no card is in view there). On the exchange page a
   * single file's card says enough, so only two or more get the line.
   */
  single?: boolean;
  /** Folders in a drop (the page saw them): said once with the way out („als ZIP“), not as unreadable files. */
  folders?: number;
}

export function queuedLines(q: ExchangeQueued, opts: QueuedLinesOptions): string[] {
  const s = t.exchange.files.group;
  const lines: string[] = [];
  const n = q.tokens.length;
  if (n > 1 || (n === 1 && opts.single)) lines.push(s.going(n, opts.to));
  const folders = Math.max(0, Math.min(opts.folders ?? 0, q.unreadable));
  const unreadable = q.unreadable - folders;
  const tooLarge = q.tooLarge;
  // the phone's queue holds at most 2 GB: there „too large“ also means „no room left now“
  const fromPhone = opts.to === 'pc';
  if (tooLarge > 0 && unreadable > 0)
    lines.push(s.notAll(tooLarge + unreadable, tooLarge, unreadable, opts.to));
  else if (tooLarge > 0)
    lines.push(
      fromPhone ? t.exchange.send.tooLarge(tooLarge) : t.exchange.files.tooLarge(tooLarge),
    );
  else if (unreadable > 0)
    lines.push(
      fromPhone ? t.exchange.send.unreadable(unreadable) : t.exchange.files.unreadable(unreadable),
    );
  if (folders > 0) lines.push(s.folder(folders));
  return lines;
}

/**
 * The lines after „An deinen PC senden“ of shared files (share target): the group line, what is still to happen
 * (`waiting`: what the PC holds back, said instead of the usual line) and what did not go. Nothing held any more (a
 * second tap): one sentence.
 */
export function sharedFilesLines(q: ExchangeQueued, waiting: string | null = null): string[] {
  if (!q.tokens.length && !q.tooLarge && !q.unreadable) return [t.exchange.send.nothingHeld];
  const [group, ...rest] = queuedLines(q, { to: 'pc', single: true });
  if (!q.tokens.length) return [group, ...rest].filter((l): l is string => !!l);
  return [group!, waiting ?? t.exchange.files.queued('pc'), ...rest];
}
