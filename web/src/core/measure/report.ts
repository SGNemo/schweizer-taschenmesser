/**
 * Plain-text read-out of a measuring recording (Dev-Preview), to paste into a chat. Technical English, fixed
 * labels, about 120 lines at most. Contains numbers, module ids (`overview`, `settings`, `other` for the rest),
 * event type names and script file names only: never a URL with an origin, a route, a key, element text or a path.
 */
import type { LoafSample, MeasureResult, Visit } from './recorder';
import {
  CATEGORIES,
  classifyFrames,
  estimateRefresh,
  frameBuckets,
  groupBursts,
  safeFile,
  safeModule,
  safeScript,
  median,
  summarize,
  type FrameBuckets,
} from './stats';

const MAX_BURSTS = 8;
const MAX_MODULES = 20;
const SETTLE_LOOK_MS = 2_000;
/** A frame at least this long that no long animation frame overlaps is a paint/GPU/system stall. */
const UNEXPLAINED_MS = 50;

const ms = (n: number | undefined): string => (n === undefined ? '-' : `${Math.round(n)}`);
const ms1 = (n: number): string => (Math.round(n * 10) / 10).toFixed(1);
const pad = (s: string | number, n: number): string => String(s).padStart(n);
const padEnd = (s: string, n: number): string => s.padEnd(n);
const files = (count: number, kind: string, lastDone: number): string =>
  count ? `${count} ${kind} (last done at ${ms(lastDone)} ms)` : `0 ${kind}`;

function overlap(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

/** The long animation frame that covers most of `[start, end]`. */
function loafAt(loafs: readonly LoafSample[], start: number, end: number): LoafSample | undefined {
  let best: LoafSample | undefined;
  let bestOverlap = 0;
  for (const l of loafs) {
    const o = overlap(start, end, l.start, l.start + l.duration);
    if (o > bestOverlap) {
      best = l;
      bestOverlap = o;
    }
  }
  return best;
}

function frameRow(label: string, b: FrameBuckets): string {
  return [
    padEnd(label, 11),
    pad(b.count, 6),
    pad(ms1(b.p50), 6),
    pad(ms1(b.p95), 6),
    pad(ms1(b.p99), 6),
    pad(ms1(b.max), 7),
    pad(b.over15, 6),
    pad(b.over3, 5),
    pad(b.longestDropRun, 5),
  ].join(' ');
}

interface VisitCost {
  visit: Visit;
  loafMs: number;
  forcedMs: number;
  scriptMs: number;
  resources: number;
}

function visitCost(r: MeasureResult, v: Visit): VisitCost {
  let loafMs = 0;
  let forcedMs = 0;
  let scriptMs = 0;
  for (const l of r.loafs) {
    if (overlap(v.t0, v.done, l.start, l.start + l.duration) <= 0) continue;
    loafMs += l.duration;
    forcedMs += l.forcedMs;
    scriptMs += l.scriptMs;
  }
  const resources = r.resources.filter((x) => x.start >= v.t0 && x.start <= v.done).length;
  return { visit: v, loafMs, forcedMs, scriptMs, resources };
}

/** "med/max" of the values, `-` for none. */
function medMax(values: number[]): string {
  return values.length ? `${ms(median(values))}/${ms(Math.max(...values))}` : '-';
}

function header(r: MeasureResult, L: string[]): void {
  const e = r.env;
  const seconds = ((r.stoppedAt - r.startedAt) / 1000).toFixed(1);
  const stop = {
    user: 'stopped by hand',
    cap: 'stopped at the time cap',
    quiet: 'stopped after quiet',
  }[r.stopReason];
  L.push(`NEMO MEASUREMENT (${r.mode} recording, ${seconds} s, ${stop})`);
  if (r.mode === 'reload') {
    L.push('Start: page reload, timed from the navigation start (not a process cold start).');
  }
  L.push(
    `App: ${e.version} (${e.commit}, ${e.channel}) | platform ${e.platform} | ${e.os} | ${e.browser}`,
  );
  L.push(
    `Window: ${e.window} | screen ${e.screen} | dpr ${e.dpr} | cores ${e.cores ?? '-'} | memory ${
      e.memoryGb ?? '-'
    } GB | reduced motion ${e.reducedMotion ? 'on' : 'off'}`,
  );
  L.push(`GPU: ${e.gpu ?? 'unknown'}`);
  L.push(`Active modules: ${e.activeModules ?? '-'}`);
  const p = e.page;
  L.push(
    `Page start: DCL ${ms(p.domContentLoaded)} ms | load ${ms(p.load)} ms | FP ${ms(p.firstPaint)} ms | FCP ${ms(
      p.firstContentfulPaint,
    )} ms | before recording: ${files(p.scripts.count, 'scripts', p.scripts.lastDone)}, ${files(
      p.styles.count,
      'styles',
      p.styles.lastDone,
    )}`,
  );
  if (r.unsupported.length) L.push(`Not supported: ${r.unsupported.join(', ')}`);
}

export function formatReport(r: MeasureResult): string {
  const L: string[] = [];
  header(r, L);

  const { times, deltas, modules } = r.frames;
  const { hz, intervalMs } = estimateRefresh(deltas);
  const visits = r.visits;
  const cats = classifyFrames(times, {
    resize: r.resize.map((x) => x.t),
    scroll: r.scroll,
    typing: r.typing,
    navigation: visits.map((v) => [v.t0, v.done] as const),
  });
  const moduleOf = (i: number) => (modules[i]! >= 0 ? safeModule(r.moduleIds[modules[i]!]!) : '-');

  // ---- frames
  L.push('', `FRAMES (refresh ${hz} Hz = ${ms1(intervalMs)} ms; ms columns)`);
  L.push('category     count    p50    p95    p99     max  >1.5x  >3x   run');
  L.push(frameRow('all', frameBuckets(deltas, intervalMs)));
  CATEGORIES.forEach((c, ci) => {
    const own = deltas.filter((_, i) => cats[i] === ci);
    if (own.length) L.push(frameRow(c, frameBuckets(own, intervalMs)));
  });

  // ---- long tasks and long animation frames
  const lt = summarize(r.longTasks.map((x) => x.duration));
  const lo = summarize(r.loafs.map((x) => x.duration));
  const sum = (f: (l: LoafSample) => number) => ms(r.loafs.reduce((a, l) => a + f(l), 0));
  L.push('', 'MAIN THREAD');
  L.push(`Long tasks: ${lt.count} | sum ${ms(lt.sum)} ms | max ${ms(lt.max)} ms`);
  L.push(
    `Long animation frames: ${lo.count} | sum ${ms(lo.sum)} ms | max ${ms(lo.max)} ms | blocking ${sum(
      (l) => l.blocking,
    )} ms | script ${sum((l) => l.scriptMs)} ms | style+layout ${sum(
      (l) => l.styleLayoutMs,
    )} ms | forced style/layout ${sum((l) => l.forcedMs)} ms`,
  );
  // Long frames no script/layout entry explains: paint, raster, GPU or system stalls (invisible to JS).
  const loafKnown = !r.unsupported.includes('long-animation-frame');
  const spans = loafKnown
    ? r.loafs.map((l) => [l.start, l.start + l.duration] as const)
    : r.longTasks.map((x) => [x.start, x.start + x.duration] as const);
  let longFrames = 0;
  let unexplained = 0;
  let unexplainedMs = 0;
  for (let i = 0; i < deltas.length; i++) {
    const d = deltas[i]!;
    if (d < UNEXPLAINED_MS || d <= 1.5 * intervalMs) continue;
    longFrames++;
    const end = times[i]!;
    if (!spans.some(([a, b]) => overlap(end - d, end, a, b) > 0)) {
      unexplained++;
      unexplainedMs += d;
    }
  }
  L.push(
    `Dropped frames >= ${UNEXPLAINED_MS} ms without a ${
      loafKnown ? 'long animation frame' : 'long task (long animation frames not supported)'
    }: ${unexplained} of ${longFrames} (sum ${ms(unexplainedMs)} ms)`,
  );

  // ---- worst frames
  const worst = Array.from(deltas.keys())
    .sort((a, b) => deltas[b]! - deltas[a]!)
    .slice(0, 10)
    .filter((i) => deltas[i]! > 1.5 * intervalMs);
  L.push(
    '',
    'WORST FRAMES (offset s | ms | category | module | top script @ file | its long animation frame: script / style+layout / forced ms)',
  );
  if (!worst.length) L.push('none over 1.5x the refresh interval');
  for (const i of worst) {
    const end = times[i]!;
    const l = loafAt(r.loafs, end - deltas[i]!, end);
    const script = l?.top ? `${safeScript(l.top.name)} @ ${safeFile(l.top.file)}` : '-';
    L.push(
      `${pad(((end - r.startedAt) / 1000).toFixed(2), 7)} | ${pad(ms1(deltas[i]!), 6)} | ${padEnd(
        CATEGORIES[cats[i]!]!,
        10,
      )} | ${padEnd(moduleOf(i), 12)} | ${script} | ${
        l ? `${ms(l.scriptMs)} / ${ms(l.styleLayoutMs)} / ${ms(l.forcedMs)}` : '-'
      }`,
    );
  }

  // ---- interactions
  L.push(
    '',
    'INTERACTIONS (Event Timing >= 16 ms; ms: duration p50/p95/max, input delay p95, processing p95)',
  );
  // Event type names only (`pointerdown`, `keydown`); anything else is grouped as `other`.
  const typeOf = (t: string) => (/^[a-z]{1,30}$/.test(t) ? t : 'other');
  const maxOfType = new Map<string, number>();
  for (const x of r.interactions) {
    const k = typeOf(x.type);
    maxOfType.set(k, Math.max(maxOfType.get(k) ?? 0, x.duration));
  }
  // the slowest types first (hover events are many but rarely slow; the list is cut at 12)
  const types = [...maxOfType.keys()].sort(
    (a, b) => maxOfType.get(b)! - maxOfType.get(a)! || a.localeCompare(b),
  );
  if (!types.length) L.push('none');
  for (const type of types.slice(0, 12)) {
    const own = r.interactions.filter((x) => typeOf(x.type) === type);
    const d = summarize(own.map((x) => x.duration));
    const slow = own.filter((x) => x.duration > 100).length;
    L.push(
      `${padEnd(type, 14)} n ${pad(d.count, 4)} | ${ms(d.p50)}/${ms(d.p95)}/${ms(d.max)} | delay ${ms(
        summarize(own.map((x) => x.inputDelay)).p95,
      )} | processing ${ms(summarize(own.map((x) => x.processing)).p95)} | >100 ms ${Math.round(
        (slow / own.length) * 100,
      )}%`,
    );
  }

  // ---- resize
  const bursts = groupBursts(r.resize.map((x) => x.t));
  L.push('', `RESIZE: ${r.resize.length} events in ${bursts.length} bursts`);
  bursts.slice(0, MAX_BURSTS).forEach((b, n) => {
    const a = r.resize[b.first]!;
    const z = r.resize[b.last]!;
    // Quiet: the end of the last long frame (or long animation frame) within 2 s after the last event.
    let settle = b.end;
    for (let i = 0; i < times.length; i++) {
      const t = times[i]!;
      if (t > b.end && t <= b.end + SETTLE_LOOK_MS && deltas[i]! > 1.5 * intervalMs) settle = t;
    }
    for (const l of r.loafs) {
      const lEnd = l.start + l.duration;
      if (lEnd > b.end && l.start <= b.end + SETTLE_LOOK_MS && lEnd > settle) settle = lEnd;
    }
    const inBurst = deltas.filter(
      (_, i) => times[i]! >= b.start && times[i]! <= settle + intervalMs,
    );
    const f = summarize(inBurst);
    const dpr = a.dpr === z.dpr ? `dpr ${a.dpr}` : `dpr ${a.dpr} -> ${z.dpr}`;
    L.push(
      `#${n + 1} ${b.count} events, ${ms(b.end - b.start)} ms, ${a.w}x${a.h} -> ${z.w}x${z.h} (${dpr}) | frames p95 ${ms1(
        f.p95,
      )} max ${ms1(f.max)} | quiet ${ms(settle - b.end)} ms after the last event`,
    );
  });
  if (bursts.length > MAX_BURSTS) L.push(`(${bursts.length - MAX_BURSTS} more bursts not listed)`);

  // ---- per module
  L.push('', 'MODULES (ms from click/key to: first = h1 painted, done = quiet; med/max)');
  L.push(
    'module        visits  first     done      1st visit first/done  later first/done  main thread  forced  res',
  );
  const costs = visits.map((v) => visitCost(r, v));
  const ids = [...new Set(visits.map((v) => safeModule(v.moduleId)))];
  if (!ids.length) L.push('no route changes recorded');
  for (const id of ids.slice(0, MAX_MODULES)) {
    const own = costs.filter((c) => safeModule(c.visit.moduleId) === id);
    const firstOf = (list: VisitCost[]) =>
      list.filter((c) => c.visit.first !== undefined).map((c) => c.visit.first! - c.visit.t0);
    const doneOf = (list: VisitCost[]) => list.map((c) => c.visit.done - c.visit.t0);
    const cold = own.filter((c) => c.visit.firstVisit);
    const warm = own.filter((c) => !c.visit.firstVisit);
    L.push(
      [
        padEnd(id, 13),
        pad(own.length, 6),
        ' ' + padEnd(medMax(firstOf(own)), 9),
        padEnd(medMax(doneOf(own)), 9),
        ' ' + padEnd(`${medMax(firstOf(cold))} / ${medMax(doneOf(cold))}`, 21),
        padEnd(`${medMax(firstOf(warm))} / ${medMax(doneOf(warm))}`, 17),
        pad(medMax(own.map((c) => c.loafMs)), 12),
        pad(medMax(own.map((c) => c.forcedMs)), 7),
        pad(
          own.reduce((a, c) => a + c.resources, 0),
          4,
        ),
      ].join(' '),
    );
  }
  if (ids.length > MAX_MODULES) L.push(`(${ids.length - MAX_MODULES} more modules not listed)`);
  const cappedVisits = visits.filter((v) => v.capped).length;
  if (cappedVisits) L.push(`${cappedVisits} visits not quiet within 10 s or at the stop`);

  // ---- resources
  const res = summarize(r.resources.map((x) => x.duration));
  const slowest = [...r.resources]
    .sort((a, b) => b.duration - a.duration)
    .slice(0, 3)
    .map((x) => `${safeFile(x.file)} ${ms(x.duration)} ms`);
  L.push('', 'RESOURCES (same-origin scripts and styles during the recording)');
  L.push(
    `count ${res.count}${
      res.count
        ? ` | last done at +${ms(
            Math.max(...r.resources.map((x) => x.start + x.duration)) - r.startedAt,
          )} ms after the recording started | longest ${ms(res.max)} ms`
        : ''
    }${slowest.length ? ` | slowest: ${slowest.join(', ')}` : ''}`,
  );

  // ---- limits
  const over = Object.entries(r.overflow).filter(([, n]) => n > 0);
  L.push(
    '',
    `LIMITS: ${over.length ? over.map(([k, n]) => `${k} +${n} not kept`).join(', ') : 'none hit'}`,
  );
  L.push(
    'Probe overhead: one rAF callback per frame and one MutationObserver on the page while recording.',
  );
  return L.join('\n');
}
