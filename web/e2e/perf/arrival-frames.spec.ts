import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Browser, type CDPSession, type Page } from '@playwright/test';
import { mainNav, openNavArea, pageSettled } from '../helpers';
import { overviewBuilt, test } from '../seed/helpers';
import { startSeeded } from '../seed/guards';
import { mockWeather, pickWeatherPlace } from '../weather-mock';

/**
 * Frame series of a page arrival (manual tooling, not in CI: `npm run measure:arrival`), for
 * the "Seitenwechsel" decision (docs/perf/README.md, package D). Per variant of the Dev-Preview setting
 * (`layout/arrival/devArrival.ts`): overview → calendar and calendar → finance (from the click to SWITCH_MS after it),
 * and the first visit of /weather (to WEATHER_MS: the first-read hold's bound is 600 ms), every composited frame through
 * CDP `Page.startScreencast`. Each frame is labelled with the ms since the click and the page container's opacity of the
 * last rAF frame before it (`held` while `[data-held]` is in `main`; `old` while the previous page is still in view);
 * later than SETTLED_TAIL_MS after the first frame at full opacity, one frame per THIN_MS.
 * One contact sheet per variant: `<ARRIVAL_FRAMES_OUT>/arrival-<fade>-<hold|nohold>.png`.
 *
 * Env: ARRIVAL_FRAMES_OUT (node_modules/.cache/arrival-frames), ARRIVAL_VARIANTS (comma list of `<fade>-<hold|nohold>`;
 * default all four), FRAMES_RATE (CPU slowdown, 1), FEEL_BASE_URL (a server of a seeded build; default :4174).
 */
if (process.env.FEEL_ARRIVAL)
  throw new Error(
    'arrival-frames: unset FEEL_ARRIVAL (the seed fixture writes it on every goto and would override each variant); pick variants with ARRIVAL_VARIANTS',
  );
const OUT = process.env.ARRIVAL_FRAMES_OUT ?? 'node_modules/.cache/arrival-frames';
const RATE = Number(process.env.FRAMES_RATE ?? 1);
const SWITCH_MS = 250;
const WEATHER_MS = 900;
const NET_MS = 300;
const SETTLED_TAIL_MS = 60;
const THIN_MS = 60;
const VARIANTS = (
  process.env.ARRIVAL_VARIANTS ?? 'linear120-hold,out60-hold,none-hold,linear120-nohold'
).split(',');

interface Sample {
  t: number;
  opacity: string;
}
interface Frame {
  t: number;
  data: string;
}
interface Row {
  title: string;
  frames: { ms: number; label: string; data: string }[];
}

/** Before Playwright's clock (added before the seed start): native time and frames, and the opacity log. */
function probe() {
  const now = performance.now.bind(performance);
  const origin = performance.timeOrigin;
  const raf = window.requestAnimationFrame.bind(window);
  const w = window as unknown as {
    __arrive: { click: number; log: Sample[]; until: number; old: Element | null };
  };
  w.__arrive = { click: 0, log: [], until: 0, old: null };
  addEventListener(
    'pointerdown',
    () => {
      const a = w.__arrive;
      if (!a.until) return;
      a.click = origin + now();
      const loop = () => {
        const main = document.querySelector('main');
        const pg = main?.querySelector('[data-testid="page"]');
        const opacity = !pg
          ? 'none'
          : pg === a.old
            ? 'old'
            : main!.querySelector('[data-held]')
              ? 'held'
              : parseFloat(getComputedStyle(pg).opacity).toFixed(2);
        a.log.push({ t: origin + now(), opacity });
        if (origin + now() < a.click + a.until) raf(loop);
      };
      raf(loop);
    },
    true,
  );
}

async function record(page: Page, cdp: CDPSession, untilMs: number, click: () => Promise<void>) {
  await page.evaluate((until) => {
    const a = (
      window as unknown as {
        __arrive: { log: Sample[]; until: number; click: number; old: Element | null };
      }
    ).__arrive;
    a.log = [];
    a.click = 0;
    a.until = until;
    a.old = document.querySelector('main [data-testid="page"]');
  }, untilMs + 50);
  const frames: Frame[] = [];
  const onFrame = (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
    frames.push({ t: (e.metadata.timestamp ?? 0) * 1000, data: e.data });
    void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
  };
  cdp.on('Page.screencastFrame', onFrame);
  await cdp.send('Page.startScreencast', {
    format: 'jpeg',
    quality: 85,
    everyNthFrame: 1,
    maxWidth: 1440,
    maxHeight: 900,
  });
  // The screencast sends a frame only on a change: give it a first one of the page before the click.
  // fixed wait on purpose: the recording window of the screencast is the measurement
  await page.waitForTimeout(300);
  await click();
  // fixed wait on purpose: the recording window of the screencast is the measurement
  await page.waitForTimeout(untilMs + 300);
  await cdp.send('Page.stopScreencast');
  cdp.off('Page.screencastFrame', onFrame);
  const { click: at, log } = await page.evaluate(() => {
    const a = (window as unknown as { __arrive: { log: Sample[]; click: number; until: number } })
      .__arrive;
    a.until = 0;
    return { click: a.click, log: a.log };
  });
  expect(at, 'the click was seen').toBeGreaterThan(0);
  // The last frame before the click (what was on screen), then every frame up to the window's end.
  const before = frames.filter((f) => f.t < at).at(-1);
  const after = frames.filter((f) => f.t >= at && f.t <= at + untilMs);
  const labelled = [...(before ? [before] : []), ...after].map((f) => {
    const sample = log.filter((s) => s.t <= f.t).at(-1);
    return {
      ms: Math.round(f.t - at),
      label: f.t < at ? 'before' : (sample?.opacity ?? '–'),
      data: f.data,
    };
  });
  // After SETTLED_TAIL_MS past the first frame at full opacity one frame per THIN_MS: what comes later mostly repeats it
  // (the weather scene keeps sending frames), but the content that arrives after the page (a late read) stays in view.
  const opaque = labelled.find((f) => Number(f.label) >= 0.95);
  if (!opaque) return labelled;
  const buckets = new Set<number>();
  return labelled.filter((f) => {
    if (f.ms <= opaque.ms + SETTLED_TAIL_MS) return true;
    const b = Math.floor(f.ms / THIN_MS);
    if (buckets.has(b)) return false;
    buckets.add(b);
    return true;
  });
}

async function hop(page: Page, area: string | null, href: string) {
  if (area) await openNavArea(page, area);
  const link = mainNav(page).locator(`a[href="${href}"]`).first();
  return () => link.click();
}

async function settle(page: Page) {
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
  await pageSettled(page);
}

async function sheet(browser: Browser, title: string, rows: Row[], file: string) {
  const context = await browser.newContext({
    deviceScaleFactor: 2,
    viewport: { width: 1600, height: 900 },
  });
  const page = await context.newPage();
  const cell = (f: Row['frames'][number]) =>
    `<figure><img src="data:image/jpeg;base64,${f.data}"><figcaption><b>${f.ms < 0 ? 'before' : `${f.ms} ms`}</b> · ${f.label === 'before' ? 'old page' : `opacity ${f.label}`}</figcaption></figure>`;
  await page.setContent(`<!doctype html><html><head><style>
    body { margin: 0; padding: 16px; background: #111; color: #eee; font: 13px system-ui, sans-serif; width: 1568px; }
    h1 { font-size: 20px; margin: 0 0 8px; } h2 { font-size: 15px; margin: 16px 0 6px; }
    .row { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
    figure { margin: 0; } img { width: 100%; display: block; border: 1px solid #333; }
    figcaption { padding: 2px 0; white-space: nowrap; }
  </style></head><body><h1>${title}</h1>${rows
    .map((r) => `<h2>${r.title}</h2><div class="row">${r.frames.map(cell).join('')}</div>`)
    .join('')}</body></html>`);
  await page.waitForFunction(() => [...document.images].every((i) => i.complete));
  await page.screenshot({ path: file, fullPage: true });
  await context.close();
}

test.use({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  seeded: { scale: 'medium', desktop: true, preview: true },
});

test('page arrival frame series per variant', async ({ page, browser }) => {
  test.setTimeout(30 * 60_000);
  mkdirSync(OUT, { recursive: true });
  await page.addInitScript(probe);
  await mockWeather(page);
  const late = (route: Parameters<Parameters<Page['route']>[1]>[0]) =>
    new Promise<void>((done) => setTimeout(() => void route.fallback().then(done, done), NET_MS));
  for (const host of ['**://api.open-meteo.com/**', '**://air-quality-api.open-meteo.com/**'])
    await page.route(host, late);
  await startSeeded(page);
  expect(await pickWeatherPlace(page), 'a place was picked').toBe(true);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });

  for (const variant of VARIANTS) {
    const [fade, hold] = variant.split('-') as [string, string];
    await page.evaluate(
      (v) => localStorage.setItem('nemo-dev-arrival', v),
      JSON.stringify({ fade, hold: hold === 'hold' }),
    );
    const rows: Row[] = [];
    // Overview → calendar, calendar → finance.
    await page.goto('/');
    await expect(page.getByTestId('home-grid')).toBeVisible({ timeout: 30_000 });
    await overviewBuilt(page);
    await pageSettled(page);
    rows.push({
      title: `Übersicht → Kalender (0–${SWITCH_MS} ms)`,
      frames: await record(page, cdp, SWITCH_MS, await hop(page, 'Planen', '/calendar')),
    });
    await settle(page);
    rows.push({
      title: `Kalender → Finanzen (0–${SWITCH_MS} ms)`,
      frames: await record(page, cdp, SWITCH_MS, await hop(page, 'Geld', '/finance')),
    });
    await settle(page);
    // First visit of /weather in a fresh document, no forecast in the device cache.
    await page.goto('/');
    await expect(page.getByTestId('home-grid')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(() =>
      ['tm-weather', 'tm-weather-tried'].forEach((k) => localStorage.removeItem(k)),
    );
    await overviewBuilt(page);
    await pageSettled(page);
    rows.push({
      title: `Übersicht → Wetter, erster Besuch, Antworten nach ${NET_MS} ms (0–${WEATHER_MS} ms)`,
      frames: await record(page, cdp, WEATHER_MS, await hop(page, 'Planen', '/weather')),
    });
    await settle(page);
    const file = join(OUT, `arrival-${variant}.png`);
    await sheet(browser, `Seitenwechsel: ${fade}, ${hold} · 1440×900 · CPU ${RATE}×`, rows, file);
    writeFileSync(
      join(OUT, `arrival-${variant}.json`),
      JSON.stringify(
        rows.map((r) => ({
          title: r.title,
          frames: r.frames.map(({ ms, label }) => ({ ms, label })),
        })),
        null,
        1,
      ),
    );
    console.log(`written ${file}`);
  }
});
