import { now } from '@/core/time/now';

/**
 * When this run first saw a download (L1 „Eingang“). The shell's jobs carry no time (`crates/downloader` stays
 * untouched), so the Eingang orders them by when they appeared: the jobs of the first snapshot count as old (0, then
 * by id), a job that appears later – the browser's hand-over, a pasted address – gets this moment and sorts among the
 * files received through the exchange by time. Memory only; nothing is stored.
 */
const seen = new Map<number, number>();
let baseline = false;

export function noteJobs(ids: readonly number[]): void {
  for (const id of ids) if (!seen.has(id)) seen.set(id, baseline ? now() : 0);
  baseline = true;
}

/** A job this run just added (the browser's hand-over, a pasted address): new now, even before the list arrives. */
export function markNew(id: number): void {
  seen.set(id, now());
}

export function seenAt(id: number): number {
  return seen.get(id) ?? 0;
}

/** For tests: forget what this run saw. */
export function resetSeen(): void {
  seen.clear();
  baseline = false;
}

/**
 * A download's address as it may go to another device: whole or not at all. An address with a user, password, query or
 * fragment (where signed links and tokens live) is not sent, and a shortened one would be a dead link (council L1).
 * `null` when it is no plain web address.
 */
export function sendableAddress(url: string): string | null {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password || u.search || u.hash || url.includes('?') || url.includes('#'))
      return null;
    return url;
  } catch {
    return null;
  }
}

/** The host of a web address for the tile's source line („example.org“), or `null`. */
export function hostOf(url: string): string | null {
  try {
    const host = new URL(url).hostname;
    return host ? host.replace(/^www\./, '') : null;
  } catch {
    return null;
  }
}
