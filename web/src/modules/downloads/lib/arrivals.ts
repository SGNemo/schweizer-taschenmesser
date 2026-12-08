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

export function seenAt(id: number): number {
  return seen.get(id) ?? 0;
}

/** For tests: forget what this run saw. */
export function resetSeen(): void {
  seen.clear();
  baseline = false;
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
