/**
 * Pure numbers for the measuring mode (Dev-Preview): percentiles, frame buckets, the refresh interval,
 * resize bursts and the frame categories. No DOM, no clock: everything works on the arrays the
 * recorder collected, so it is unit-testable.
 */

/** Refresh rates a display usually runs at; the median frame delta snaps to the nearest one. */
export const REFRESH_RATES = [60, 75, 90, 120, 144, 165, 240] as const;

/** Gap that separates two resize bursts. */
export const BURST_GAP_MS = 300;

/** A frame belongs to a category if its event happened within this time before the frame. */
export const CATEGORY_WINDOW_MS = 250;

export const CATEGORIES = ['resize', 'navigation', 'scroll', 'typing', 'idle'] as const;
export type FrameCategory = (typeof CATEGORIES)[number];

export interface Summary {
  count: number;
  sum: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
}

const EMPTY: Summary = { count: 0, sum: 0, p50: 0, p95: 0, p99: 0, max: 0 };

/** Ascending copy of the values (typed arrays sort numerically). */
export function sorted(values: ArrayLike<number>): Float64Array {
  return Float64Array.from(values).sort();
}

/** Nearest-rank percentile (`p` in 0..100) of ascending values; 0 for none. */
export function percentile(asc: ArrayLike<number>, p: number): number {
  if (asc.length === 0) return 0;
  const rank = Math.ceil((p / 100) * asc.length);
  return asc[Math.min(asc.length, Math.max(1, rank)) - 1]!;
}

export function median(values: ArrayLike<number>): number {
  return percentile(sorted(values), 50);
}

export function summarize(values: ArrayLike<number>): Summary {
  if (values.length === 0) return EMPTY;
  const asc = sorted(values);
  let sum = 0;
  for (const v of asc) sum += v;
  return {
    count: asc.length,
    sum,
    p50: percentile(asc, 50),
    p95: percentile(asc, 95),
    p99: percentile(asc, 99),
    max: asc[asc.length - 1]!,
  };
}

/** The display's refresh rate: the median frame delta snapped to the nearest common rate (60 Hz without frames). */
export function estimateRefresh(deltas: ArrayLike<number>): { hz: number; intervalMs: number } {
  const m = median(deltas);
  if (!(m > 0)) return { hz: 60, intervalMs: 1000 / 60 };
  const measured = 1000 / m;
  let hz: number = REFRESH_RATES[0];
  for (const rate of REFRESH_RATES) {
    if (Math.abs(rate - measured) < Math.abs(hz - measured)) hz = rate;
  }
  return { hz, intervalMs: 1000 / hz };
}

export interface FrameBuckets extends Summary {
  /** Frames longer than 1.5× the refresh interval (at least one vsync missed). */
  over15: number;
  /** Frames longer than 3× the refresh interval. */
  over3: number;
  /** Longest run of consecutive dropped frames (missed vsyncs over adjacent janky frames). */
  longestDropRun: number;
}

/** Missed vsyncs of one frame delta. */
export function droppedFrames(delta: number, intervalMs: number): number {
  return delta > 1.5 * intervalMs ? Math.max(1, Math.round(delta / intervalMs) - 1) : 0;
}

export function frameBuckets(deltas: ArrayLike<number>, intervalMs: number): FrameBuckets {
  let over15 = 0;
  let over3 = 0;
  let run = 0;
  let longestDropRun = 0;
  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i]!;
    const dropped = droppedFrames(d, intervalMs);
    if (dropped > 0) {
      over15++;
      run += dropped;
      if (run > longestDropRun) longestDropRun = run;
    } else {
      run = 0;
    }
    if (d > 3 * intervalMs) over3++;
  }
  return { ...summarize(deltas), over15, over3, longestDropRun };
}

export interface Burst {
  /** Index of the first and last event of the burst in the input. */
  first: number;
  last: number;
  start: number;
  end: number;
  count: number;
}

/** Groups ascending timestamps into bursts: a gap over `gapMs` starts a new burst. */
export function groupBursts(times: readonly number[], gapMs = BURST_GAP_MS): Burst[] {
  const bursts: Burst[] = [];
  let current: Burst | undefined;
  times.forEach((t, i) => {
    if (current && t - current.end <= gapMs) {
      current.end = t;
      current.last = i;
      current.count++;
    } else {
      current = { first: i, last: i, start: t, end: t, count: 1 };
      bursts.push(current);
    }
  });
  return bursts;
}

/** Whether an ascending list holds a value in `(t - windowMs, t]` (binary search). */
export function hasRecent(asc: ArrayLike<number>, t: number, windowMs: number): boolean {
  let lo = 0;
  let hi = asc.length;
  // first index with value > t
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (asc[mid]! > t) hi = mid;
    else lo = mid + 1;
  }
  return lo > 0 && asc[lo - 1]! > t - windowMs;
}

export interface CategoryInput {
  resize: ArrayLike<number>;
  scroll: ArrayLike<number>;
  typing: ArrayLike<number>;
  /** Route visits as `[t0, done]` intervals. */
  navigation: ReadonlyArray<readonly [number, number]>;
}

/**
 * The category of every frame (index into `CATEGORIES`), by its end time. Precedence when several apply:
 * resize, navigation, scroll, typing, else idle.
 */
export function classifyFrames(
  times: ArrayLike<number>,
  input: CategoryInput,
  windowMs = CATEGORY_WINDOW_MS,
): Uint8Array {
  const out = new Uint8Array(times.length);
  for (let i = 0; i < times.length; i++) {
    const t = times[i]!;
    let c: FrameCategory = 'idle';
    if (hasRecent(input.resize, t, windowMs)) c = 'resize';
    else if (input.navigation.some(([a, b]) => t >= a && t <= b)) c = 'navigation';
    else if (hasRecent(input.scroll, t, windowMs)) c = 'scroll';
    else if (hasRecent(input.typing, t, windowMs)) c = 'typing';
    out[i] = CATEGORIES.indexOf(c);
  }
  return out;
}

/** File name of a URL or path without origin, directories, query or fragment (`''` when none). */
export function fileBase(url: string | undefined | null): string {
  if (!url) return '';
  const path = url.split(/[?#]/)[0]!;
  return path.split(/[\\/]/).pop() ?? '';
}

/** A script or style file name for the report; anything else (an id, a page) becomes `?`. */
export function safeFile(url: string | undefined | null): string {
  const base = fileBase(url);
  return /^[\w.-]{1,80}\.(m?js|css)$/.test(base) ? base : '?';
}

/** A module id for the report (`overview`, `settings`, `other` or a manifest id); anything else is `other`. */
export function safeModule(id: string): string {
  return /^[a-z][a-zA-Z0-9-]{0,30}$/.test(id) ? id : 'other';
}

/** A script name for the report: URLs and paths become their file name, element ids and classes are dropped. */
export function safeScript(name: string | undefined): string {
  if (!name) return '?';
  return /:\/\/|[\\/]/.test(name) ? safeFile(name) : scriptName(undefined, name) || '?';
}

/**
 * A script's name for the report: the function name, else the invoker without element ids, classes or URLs
 * (`BUTTON#save.onclick` → `BUTTON.onclick`, a URL → its file name).
 */
export function scriptName(fn: string | undefined, invoker: string | undefined): string {
  if (fn) return fn.slice(0, 60);
  if (!invoker) return '';
  if (invoker.includes('://')) return safeFile(invoker);
  // `TAG#id.class.onclick`: keep the first part without id or attributes and the last part only.
  const parts = invoker.replace(/\[[^\]]*\]/g, '').split('.');
  const head = parts[0]!.replace(/#.*$/, '');
  return (parts.length > 1 ? `${head}.${parts[parts.length - 1]}` : head).slice(0, 60);
}
