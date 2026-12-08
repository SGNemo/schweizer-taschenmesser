/**
 * Facts for the header of a measuring report (Dev-Preview), read once when a recording starts. Numbers and
 * product names only: no paths, no URLs, no user data.
 */
import { aboutInfoNow } from '@/core/about/info';
import { describeOs } from '@/core/diagnostics/export';
import { loadModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { fileBase } from './stats';

export interface PageStart {
  domContentLoaded?: number;
  load?: number;
  firstPaint?: number;
  firstContentfulPaint?: number;
  /**
   * Same-origin script and style files loaded before the recording started: how many, and when the last one finished
   * (ms after the navigation start; downloads overlap, so a sum of their durations would mean nothing).
   */
  scripts: { count: number; lastDone: number };
  styles: { count: number; lastDone: number };
}

export interface MeasureEnv {
  version: string;
  commit: string;
  channel: string;
  platform: string;
  os: string;
  browser: string;
  window: string;
  screen: string;
  dpr: number;
  cores?: number;
  memoryGb?: number;
  reducedMotion: boolean;
  gpu?: string;
  /** Filled shortly after the start (read from the database). */
  activeModules?: number;
  page: PageStart;
}

interface UaData {
  brands?: ReadonlyArray<{ brand: string; version: string }>;
}

/** "Microsoft Edge 131" from the client hints, else the Edg/Chrome token of the user agent. */
export function browserOf(ua: string, data: UaData | undefined): string {
  const brands = (data?.brands ?? []).filter((b) => !/not.?a.?brand/i.test(b.brand));
  const named =
    brands.find((b) => /edge|webview/i.test(b.brand)) ??
    brands.find((b) => b.brand !== 'Chromium') ??
    brands[0];
  if (named) return `${named.brand} ${named.version}`;
  const token = /(Edg|Chrome|Firefox|Version)\/(\d+)/.exec(ua);
  return token ? `${token[1]} ${token[2]}` : 'unknown';
}

/** The GPU renderer string through a throw-away WebGL context (released again). */
function gpuRenderer(): string | undefined {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) return undefined;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : undefined;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return typeof value === 'string' ? value.slice(0, 120) : undefined;
  } catch {
    return undefined;
  }
}

const round = (n: number | undefined) => (n === undefined ? undefined : Math.round(n));

function sameOrigin(url: string): boolean {
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

export type AssetKind = 'script' | 'style';

/** Whether a resource entry is a same-origin script or style file (by file extension). */
export function assetKind(url: string): AssetKind | undefined {
  if (!sameOrigin(url)) return undefined;
  const base = fileBase(url);
  if (/\.m?js$/.test(base)) return 'script';
  if (/\.css$/.test(base)) return 'style';
  return undefined;
}

/**
 * The page-start numbers still in the buffers. Read again at the stop: a recording started at boot (reload) begins
 * before the first paint and the load event.
 */
export function pageStart(before: number): PageStart {
  const perf = typeof performance !== 'undefined' ? performance : undefined;
  const nav = perf?.getEntriesByType?.('navigation')[0] as PerformanceNavigationTiming | undefined;
  const paint = perf?.getEntriesByType?.('paint') ?? [];
  const scripts = { count: 0, lastDone: 0 };
  const styles = { count: 0, lastDone: 0 };
  for (const r of perf?.getEntriesByType?.('resource') ?? []) {
    if (r.startTime >= before) continue;
    const kind = assetKind(r.name);
    if (!kind) continue;
    const bucket = kind === 'script' ? scripts : styles;
    bucket.count++;
    bucket.lastDone = Math.max(bucket.lastDone, r.startTime + r.duration);
  }
  scripts.lastDone = Math.round(scripts.lastDone);
  styles.lastDone = Math.round(styles.lastDone);
  return {
    domContentLoaded: round(nav?.domContentLoadedEventEnd || undefined),
    load: round(nav?.loadEventEnd || undefined),
    firstPaint: round(paint.find((p) => p.name === 'first-paint')?.startTime),
    firstContentfulPaint: round(paint.find((p) => p.name === 'first-contentful-paint')?.startTime),
    scripts,
    styles,
  };
}

/** The facts at the start of a recording (`startedAt` in `performance.now()` time). */
export function readEnv(startedAt: number): MeasureEnv {
  const about = aboutInfoNow();
  const nav = navigator as Navigator & { userAgentData?: UaData; deviceMemory?: number };
  const env: MeasureEnv = {
    version: about.version || 'unknown',
    commit: about.commit || '-',
    channel: about.channel,
    platform: about.platform,
    os: describeOs(nav.userAgent).split(';').slice(0, 2).join(';'),
    browser: browserOf(nav.userAgent, nav.userAgentData),
    window: `${window.innerWidth}x${window.innerHeight}`,
    screen: `${window.screen.width}x${window.screen.height}`,
    dpr: window.devicePixelRatio,
    cores: nav.hardwareConcurrency || undefined,
    memoryGb: nav.deviceMemory,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    gpu: gpuRenderer(),
    page: pageStart(startedAt),
  };
  void loadModuleStates(availableManifests())
    .then((states) => {
      env.activeModules = Object.values(states).filter(Boolean).length;
    })
    .catch(() => undefined);
  return env;
}
