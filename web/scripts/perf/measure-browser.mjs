// Manual tooling (not part of `npm run e2e` / CI): how fast the built-in browser module is on the Nemo side
// (React, Dexie, native-call counts). The native webviews cannot run here: the E2E build wires the stand-in
// `src/core/platform/fakeBrowser.ts`, so page load and scrolling inside a real page are NOT measured.
//
// Usage: `npm run measure:browser -- <out.json>` (re-runnable unchanged for a before/after comparison).
// Env: BROWSER_RUNS (5), BROWSER_SIZES (`0,2000,20000` history rows), BROWSER_PASSES (`desktop:1,desktop:4,phone:4`),
// BROWSER_BUILD=0 (reuse `dist/` instead of `npm run build:e2e`), BROWSER_BASE_URL (an already running E2E preview;
// no build, no server), BROWSER_PORT (4179).
//
// Method (as docs/perf/README.md): production-like E2E build (minified), one fresh context per run, CPU slowed through
// CDP `Emulation.setCPUThrottlingRate`, medians (and p95 where sampled) over the runs. Every scenario runs from its
// trigger to "ready" (the asserted UI state) and on to "settled" (no DOM mutation, IndexedDB request or long task for
// QUIET ms, capped at CAP); script/task time are CDP `Performance` deltas over that window.
// In-page functions (run by page.evaluate / addInitScript) use the browser globals below.
/* global window, document, indexedDB, IDBObjectStore, IDBIndex, IDBCursor, history, MutationObserver,
   PopStateEvent, requestAnimationFrame, getComputedStyle */
import { execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = process.argv[2];
if (!OUT) {
  console.error('usage: npm run measure:browser -- <out.json>');
  process.exit(2);
}
const RUNS = Number(process.env.BROWSER_RUNS ?? 5);
const SIZES = (process.env.BROWSER_SIZES ?? '0,2000,20000').split(',').map(Number);
const PASSES = (process.env.BROWSER_PASSES ?? 'desktop:1,desktop:4,phone:4').split(',').map((p) => {
  const [kind, rate] = p.split(':');
  return { kind, rate: Number(rate) };
});
const PORT = Number(process.env.BROWSER_PORT ?? 4179);
const BASE = process.env.BROWSER_BASE_URL ?? `http://localhost:${PORT}`;
const QUIET = 500;
const CAP = 20_000;
const NAVS = 10;
const TABS = 8;
const BOOKMARKS = 12;
const executablePath = existsSync('/opt/pw-browsers/chromium')
  ? '/opt/pw-browsers/chromium'
  : undefined;

// ---------------------------------------------------------------- in-page probe (init script)

function probe(kind) {
  localStorage.setItem('__tmPlatformKind', kind);
  const p = {
    lastActivity: 0,
    longtasks: [],
    idb: [],
    cursorSteps: {},
    calls: [],
    aria: [],
    inputs: [],
    frames: null,
    readyAt: null,
    ready: null,
  };
  window.__bm = p;
  const busy = () => (p.lastActivity = performance.now());
  // Native calls of the fake (fakeBrowser/fakeCustomTabs push to this array) with their time.
  const calls = [];
  calls.push = function (...items) {
    for (const c of items) p.calls.push([performance.now(), c]);
    return Array.prototype.push.apply(this, items);
  };
  window.__tmBrowserCalls = calls;
  // IndexedDB requests per store (reads and writes), with the written address for history rows.
  const wrap = (proto, method, storeOf) => {
    const orig = proto[method];
    if (!orig) return;
    proto[method] = function (...a) {
      const store = storeOf(this);
      const rec = { t: performance.now(), store, method, done: null, n: null };
      if ((method === 'put' || method === 'add') && a[0] && typeof a[0] === 'object')
        rec.url = a[0].url;
      p.idb.push(rec);
      busy();
      const req = orig.apply(this, a);
      req.addEventListener('success', () => {
        rec.done = performance.now();
        if (Array.isArray(req.result)) rec.n = req.result.length;
        busy();
      });
      return req;
    };
  };
  for (const m of ['get', 'getAll', 'getAllKeys', 'openCursor', 'openKeyCursor', 'count'])
    wrap(IDBIndex.prototype, `${m}`, (x) => `${x.objectStore.name}.${x.name}`);
  for (const m of [
    'get',
    'getAll',
    'getAllKeys',
    'openCursor',
    'openKeyCursor',
    'count',
    'put',
    'add',
    'delete',
  ])
    wrap(IDBObjectStore.prototype, m, (x) => x.name);
  for (const m of ['continue', 'continuePrimaryKey', 'advance']) {
    const orig = IDBCursor.prototype[m];
    IDBCursor.prototype[m] = function (...a) {
      const s = this.source;
      const name = s && s.objectStore ? s.objectStore.name : s && s.name;
      p.cursorSteps[name] = (p.cursorSteps[name] ?? 0) + 1;
      busy();
      return orig.apply(this, a);
    };
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        p.longtasks.push([e.startTime, e.duration]);
        p.lastActivity = Math.max(p.lastActivity, e.startTime + e.duration);
      }
    }).observe({ type: 'longtask', buffered: true });
  } catch {
    /* no long-task API */
  }
  // Trigger times: the input event the scenario starts with (event.timeStamp, same clock as performance.now()).
  for (const type of ['pointerdown', 'keydown'])
    window.addEventListener(type, (e) => p.inputs.push([e.timeStamp, type]), true);
  const check = () => {
    if (p.ready && p.readyAt === null && p.ready()) p.readyAt = performance.now();
  };
  const start = () => {
    new MutationObserver((list) => {
      busy();
      for (const m of list)
        if (m.type === 'attributes' && m.attributeName === 'aria-current')
          p.aria.push([
            performance.now(),
            m.target.textContent,
            m.target.getAttribute(m.attributeName),
          ]);
      check();
    }).observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
  };
  if (document.documentElement) start();
  else document.addEventListener('readystatechange', start, { once: true });
  // Cold start of /browser: the start page is "ready" once address field, tiles and recent list are there.
  const want = JSON.parse(sessionStorage.getItem('__bmWant') ?? 'null');
  if (want) p.ready = () => window.__bmReady(want);
  window.__bmReady = (w) => {
    if (!document.querySelector('input[placeholder="Adresse oder Suchbegriff"]')) return false;
    if (w.marks && !document.querySelector('ul[aria-label="Lesezeichen"] li')) return false;
    if (w.recent && !document.querySelector('[aria-label="Zuletzt besucht"] li')) return false;
    return true;
  };
  // Scenario end conditions as data (no eval: the app's CSP may forbid it).
  const written = (url) =>
    p.idb.some((r) => r.store === 'browser_history' && r.url === url && r.done);
  const stripHas = (text, current) =>
    [
      ...document.querySelectorAll(
        `[data-testid="tab-strip"] button${current ? '[aria-current="page"]' : ''}`,
      ),
      // A tab's title button also holds its site letter: compare its name (the `title` it carries).
    ].some((b) => (b.getAttribute('title') ?? b.textContent) === text);
  window.__bmCheck = (s) => {
    if (s.type === 'start') return window.__bmReady(s.want);
    if (s.type === 'written') return written(s.url);
    if (s.type === 'navigated') return stripHas(s.title, false) && written(s.url);
    if (s.type === 'switched')
      return (
        stripHas(s.title, true) && p.calls.some(([t, c]) => c === `show:${s.id}` && t >= p.mark)
      );
    return false;
  };
}

// ---------------------------------------------------------------- page helpers

async function seed(page, rows) {
  await page.evaluate(
    ({ rows, marks }) =>
      new Promise((res, rej) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => rej(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            ['_modules', 'browser_history', 'browser_bookmark'],
            'readwrite',
          );
          const env = (at, deleted) => ({
            createdAt: at,
            updatedAt: at,
            deviceId: 'perf',
            deletedAt: deleted ? at + 1 : null,
            _f: {},
          });
          tx.objectStore('_modules').put({
            id: 'browser',
            enabled: true,
            dataPolicy: null,
            ...env(1),
          });
          const base = Date.now() - rows * 60_000;
          const h = tx.objectStore('browser_history');
          for (let i = 0; i < rows; i++)
            h.put({
              id: crypto.randomUUID(),
              title: `Beispielseite ${i}`,
              url: `https://site${i % 997}.example.org/page/${i}`,
              ...env(base + i * 60_000, i % 10 === 9),
            });
          const b = tx.objectStore('browser_bookmark');
          for (let i = 0; i < marks; i++)
            b.put({
              id: crypto.randomUUID(),
              title: `Lesezeichen ${i + 1}`,
              url: `https://mark${i + 1}.example.org/`,
              ...env(base + i, false),
            });
          tx.oncomplete = () => {
            db.close();
            res();
          };
          tx.onerror = () => rej(tx.error);
        };
      }),
    { rows, marks: BOOKMARKS },
  );
}

async function cdpMetrics(cdp) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(metrics.map((m) => [m.name, m.value]));
}

/** Waits (in page) until `ready` holds and the page has been quiet for QUIET ms; returns the window's facts. */
function waitDone([t0, quiet, cap]) {
  const p = window.__bm;
  return new Promise((res) => {
    const tick = () => {
      const now = performance.now();
      if (p.readyAt === null && p.ready && p.ready()) p.readyAt = now;
      const done = p.readyAt !== null && now - Math.max(p.lastActivity, p.readyAt) >= quiet;
      if (done || now - t0 > cap) {
        const end = Math.max(p.lastActivity, p.readyAt ?? now);
        const lt = p.longtasks.filter(([s]) => s >= t0 - 1 && s <= end);
        const idb = p.idb.filter((r) => r.t >= t0 - 1);
        const hist = idb.filter((r) => r.store.startsWith('browser_history'));
        res({
          ready: p.readyAt === null ? null : p.readyAt - t0,
          settled: end - t0,
          timedOut: !done,
          longtaskCount: lt.length,
          longtaskSum: lt.reduce((a, [, d]) => a + d, 0),
          longtaskMax: lt.reduce((a, [, d]) => Math.max(a, d), 0),
          historyReads: hist.filter((r) => !['put', 'add', 'delete'].includes(r.method)).length,
          // Rows walked: getAll results plus cursor steps on the history table since the scenario's start.
          historyRowsRead:
            hist.reduce((a, r) => a + (r.n ?? 0), 0) +
            (p.cursorSteps.browser_history ?? 0) -
            ((p.cursorBase ?? {}).browser_history ?? 0),
          historyWrites: hist.filter((r) => ['put', 'add', 'delete'].includes(r.method)).length,
          idbRequests: idb.length,
          calls: p.calls.filter(([t]) => t >= t0 - 1).map(([, c]) => c),
        });
      } else setTimeout(tick, 20);
    };
    tick();
  });
}

/** Runs one scenario: `arm` sets `ready` in page, `act` triggers it; t0 = the trigger's input event if any. */
async function measure(page, cdp, { ready, act, useInput = false, t0Fn }) {
  await page.evaluate((spec) => {
    const p = window.__bm;
    p.readyAt = null;
    p.ready = () => window.__bmCheck(spec);
    p.inputs = [];
    p.mark = performance.now();
    p.cursorBase = { ...p.cursorSteps };
  }, ready);
  const before = await cdpMetrics(cdp);
  const tAct = await page.evaluate(() => performance.now());
  await act();
  const t0 = await page.evaluate(
    ([useInput, tAct]) => {
      const p = window.__bm;
      const first = p.inputs.find(([t]) => t >= tAct - 1);
      return useInput && first ? first[0] : tAct;
    },
    [useInput, tAct],
  );
  const r = await page.evaluate(waitDone, [t0 ?? tAct, QUIET, CAP]);
  const after = await cdpMetrics(cdp);
  r.scriptMs = (after.ScriptDuration - before.ScriptDuration) * 1000;
  r.taskMs = (after.TaskDuration - before.TaskDuration) * 1000;
  r.layoutMs = (after.LayoutDuration - before.LayoutDuration) * 1000;
  r.styleMs = (after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000;
  if (t0Fn) Object.assign(r, await page.evaluate(t0Fn, t0));
  return r;
}

const countCalls = (calls) => {
  const c = { open: 0, navigate: 0, show: 0, showNull: 0, configure: 0, other: 0 };
  for (const x of calls) {
    const k = x.split(':')[0];
    if (x === 'show:null') c.showNull++;
    else if (k in c) c[k]++;
    else c.other++;
  }
  return c;
};

async function scroll(page, cdp, selector) {
  const box = await page.evaluate((sel) => {
    const list = document.querySelector(sel) ?? document.querySelector('main');
    let s = list;
    while (s && s !== document.body) {
      const o = getComputedStyle(s).overflowY;
      if ((o === 'auto' || o === 'scroll') && s.scrollHeight > s.clientHeight + 4) break;
      s = s.parentElement;
    }
    if (!s || s === document.body) s = document.scrollingElement;
    s.scrollTop = 0;
    window.__bmScroller = s;
    const r = (list ?? s).getBoundingClientRect();
    return {
      x: r.x + Math.min(r.width / 2, 300),
      y: Math.max(r.y + 20, Math.min(window.innerHeight - 40, r.y + r.height / 2)),
      range: s.scrollHeight - s.clientHeight,
    };
  }, selector);
  await page.mouse.move(box.x, box.y);
  await page.waitForTimeout(300);
  const before = await cdpMetrics(cdp);
  await page.evaluate(() => {
    const p = window.__bm;
    p.frames = [];
    p.scrollStart = performance.now();
    const loop = (t) => {
      if (!p.frames) return;
      p.frames.push(t);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  const end = Date.now() + 2000;
  while (Date.now() < end) {
    await page.mouse.wheel(0, 100);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r())));
  }
  const res = await page.evaluate(() => {
    const p = window.__bm;
    const f = p.frames;
    p.frames = null;
    const lt = p.longtasks.filter(([s]) => s >= p.scrollStart);
    return {
      frames: f,
      longtaskCount: lt.length,
      longtaskSum: lt.reduce((a, [, d]) => a + d, 0),
      scrolledTo: window.__bmScroller.scrollTop,
    };
  });
  const after = await cdpMetrics(cdp);
  const iv = res.frames.slice(1).map((t, i) => t - res.frames[i]);
  const s = [...iv].sort((a, b) => a - b);
  const q = (x) => s[Math.min(s.length - 1, Math.floor(x * s.length))] ?? 0;
  return {
    frameCount: iv.length,
    frameP50: q(0.5),
    frameP95: q(0.95),
    frameMax: s.at(-1) ?? 0,
    droppedFrames: iv.reduce((a, x) => a + Math.max(0, Math.round(x / (1000 / 60)) - 1), 0),
    longtaskCount: res.longtaskCount,
    longtaskSum: res.longtaskSum,
    scriptMs: (after.ScriptDuration - before.ScriptDuration) * 1000,
    scrollRange: box.range,
    scrolledTo: res.scrolledTo,
  };
}

// ---------------------------------------------------------------- one run

async function oneRun(browser, kind, rate, rows) {
  const phone = kind === 'phone';
  const ctx = await browser.newContext({
    baseURL: BASE,
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    isMobile: phone,
    hasTouch: phone,
    locale: 'de-DE',
    colorScheme: 'light',
    serviceWorkers: 'block',
  });
  await ctx.addInitScript(probe, phone ? 'android' : 'desktop');
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const out = {};
  const want = { marks: true, recent: rows > 0 };
  try {
    await page.goto('/');
    await page.locator('main h1').first().waitFor({ timeout: 60_000 });
    await seed(page, rows);
    await page.reload();
    await page.locator('main h1').first().waitFor({ timeout: 60_000 });
    await page.waitForTimeout(1500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate });

    // 1a. Open the module in-app (router navigation, no reload).
    const open = await measure(page, cdp, {
      ready: { type: 'start', want },
      act: () =>
        page.evaluate(() => {
          history.pushState({}, '', '/browser');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }),
    });
    open.callCounts = countCalls(open.calls);
    out.openInApp = open;

    // 1b. Cold load of /browser (ready = performance.now() since navigation start).
    await page.evaluate((w) => sessionStorage.setItem('__bmWant', JSON.stringify(w)), want);
    await page.goto('/browser');
    const cold = await page.evaluate(waitDone, [0, QUIET, CAP]);
    await page.evaluate(() => {
      sessionStorage.removeItem('__bmWant');
      window.__bm.ready = null;
    });
    cold.callCounts = countCalls(cold.calls);
    out.openCold = cold;

    const address = page.getByLabel('Adresse oder Suchbegriff');
    if (phone) {
      // 2 (Android). Submit an address: history row written, Custom Tab asked.
      const url = 'https://nav0.example.org/';
      await address.fill(url);
      await page.waitForTimeout(300);
      const r = await measure(page, cdp, {
        ready: { type: 'written', url },
        act: () => address.press('Enter'),
        useInput: true,
      });
      r.callCounts = countCalls(r.calls);
      out.navigate = r;
      out.scrollStart = await scroll(page, cdp, '[aria-label="Lesezeichen"]');
    } else {
      // 2 + 3. Ten navigations in one tab (the first opens the tab's webview).
      out.navigations = [];
      for (let i = 0; i < NAVS; i++) {
        const url = `https://nav${i}.example.org/`;
        const title = `Testseite nav${i}.example.org`;
        await address.fill(url);
        await page.waitForTimeout(200);
        const r = await measure(page, cdp, {
          ready: { type: 'navigated', title, url },
          act: () => address.press('Enter'),
          useInput: true,
        });
        r.callCounts = countCalls(r.calls);
        out.navigations.push(r);
      }
      out.navigate = out.navigations[0];
      // H1 checks: which row got which title, and is the newest visit on top of "Zuletzt besucht"?
      out.historyCheck = await page.evaluate(
        () =>
          new Promise((res) => {
            const o = indexedDB.open('taschenmesser');
            o.onsuccess = () => {
              const rq = o.result
                .transaction('browser_history')
                .objectStore('browser_history')
                .getAll();
              rq.onsuccess = () => {
                o.result.close();
                res(
                  rq.result
                    .filter((r) => r.url.includes('nav'))
                    .sort((a, b) => a.createdAt - b.createdAt)
                    .map((r) => ({ url: r.url, title: r.title, id: r.id.slice(0, 8) })),
                );
              };
            };
          }),
      );

      // 4. Tab switch: 8 tabs with a page each, then click through them.
      for (let i = 1; i < TABS; i++) {
        await page.getByRole('button', { name: 'Neuer Tab', exact: true }).click();
        await address.fill(`https://tab${i}.example.org/`);
        await address.press('Enter');
        await page
          .getByRole('button', { name: `Testseite tab${i}.example.org`, exact: true })
          .waitFor();
      }
      await page.waitForTimeout(800);
      const ids = await page.evaluate(() =>
        Object.fromEntries(
          window.__tmBrowserCalls
            .filter((c) => c.startsWith('open:'))
            .map((c) => [new URL(c.split(':').slice(3).join(':')).host, c.split(':')[1]]),
        ),
      );
      // Tab 1 opened with nav0 and then navigated on to nav9.
      ids['nav9.example.org'] = ids['nav0.example.org'];
      out.switches = [];
      const order = [
        'nav9.example.org',
        ...Array.from({ length: TABS - 1 }, (_, i) => `tab${i + 1}.example.org`),
      ];
      for (let k = 0; k < TABS; k++) {
        const host = order[k % order.length];
        const name = `Testseite ${host}`;
        const id = ids[host];
        const btn = page.getByRole('button', { name, exact: true });
        const r = await measure(page, cdp, {
          ready: { type: 'switched', title: name, id },
          act: () => btn.click(),
          useInput: true,
          t0Fn: (t0) => {
            const p = window.__bm;
            const show = p.calls.find(
              ([t, c]) => t >= t0 && c.startsWith('show:') && c !== 'show:null',
            );
            const aria = p.aria.find(([t, , v]) => t >= t0 && v === 'page');
            return {
              toShow: show ? show[0] - t0 : null,
              toAria: aria ? aria[0] - t0 : null,
            };
          },
        });
        r.callCounts = countCalls(r.calls);
        out.switches.push(r);
      }

      // 5. Scrolling: the start page of a fresh tab, then "Mehr" → "Verlauf".
      await page.getByRole('button', { name: 'Neuer Tab', exact: true }).click();
      await page.getByText('Wohin soll es gehen?').waitFor();
      out.recentTop = await page.evaluate(() =>
        [...document.querySelectorAll('[aria-label="Zuletzt besucht"] li')]
          .slice(0, 6)
          .map((li) => li.textContent.slice(0, 60)),
      );
      out.scrollStart = await scroll(page, cdp, '[aria-label="Lesezeichen"]');
      await page.locator('main').getByRole('button', { name: 'Mehr' }).click();
      await page.getByText('Verlauf', { exact: true }).click();
      await page.getByRole('heading', { name: 'Verlauf' }).waitFor();
      await page.waitForTimeout(500);
      out.scrollHistory = await scroll(page, cdp, '[aria-label="Verlauf"]');
      out.historyRowsShown = await page.evaluate(
        () => document.querySelectorAll('[aria-label="Verlauf"] li').length,
      );
    }
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => undefined);
    await ctx.close();
  }
  return out;
}

// ---------------------------------------------------------------- summary

const round = (x) => (x === null || x === undefined ? null : Math.round(x * 10) / 10);
function stats(values) {
  const v = values.filter((x) => typeof x === 'number').sort((a, b) => a - b);
  if (v.length === 0) return null;
  const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
  return {
    median: round(q(0.5)),
    p95: round(q(0.95)),
    min: round(v[0]),
    max: round(v.at(-1)),
    n: v.length,
  };
}

const METRICS = [
  'ready',
  'settled',
  'toShow',
  'toAria',
  'scriptMs',
  'taskMs',
  'layoutMs',
  'styleMs',
  'longtaskCount',
  'longtaskSum',
  'longtaskMax',
  'historyReads',
  'historyRowsRead',
  'historyWrites',
  'idbRequests',
  'frameCount',
  'frameP50',
  'frameP95',
  'frameMax',
  'droppedFrames',
  'scrollRange',
];

function summarise(samples) {
  const o = {};
  for (const m of METRICS) {
    const s = stats(samples.map((x) => x?.[m]));
    if (s) o[m] = s;
  }
  const cc = samples.map((x) => x?.callCounts).filter(Boolean);
  if (cc.length)
    o.callCounts = Object.fromEntries(
      Object.keys(cc[0]).map((k) => [k, stats(cc.map((c) => c[k])).median]),
    );
  return o;
}

function summariseRuns(runs) {
  const sum = {};
  const keys = ['openInApp', 'openCold', 'navigate', 'scrollStart', 'scrollHistory'];
  for (const k of keys) if (runs.some((r) => r[k])) sum[k] = summarise(runs.map((r) => r[k]));
  if (runs.some((r) => r.navigations)) {
    sum.navigations = summarise(runs.flatMap((r) => r.navigations.slice(1)));
    sum.navigationEach = Array.from({ length: NAVS }, (_, i) =>
      stats(runs.map((r) => r.navigations[i]?.ready)),
    );
    sum.switches = summarise(runs.flatMap((r) => r.switches));
  }
  return sum;
}

function bundle() {
  const dir = join(WEB, 'dist/assets');
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir);
  const size = (f) => {
    const buf = readFileSync(join(dir, f));
    return { file: f, raw: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
  };
  const own = files
    .filter((f) => /^(BrowserPage|strings\.browser)-.*\.(js|css)$/.test(f))
    .map(size);
  const page = files.find((f) => /^BrowserPage-.*\.js$/.test(f));
  const imports = page
    ? [...readFileSync(join(dir, page), 'utf8').matchAll(/from"\.\/([^"]+)"/g)].map((m) => m[1])
    : [];
  return { own, imports: imports.map((f) => (existsSync(join(dir, f)) ? size(f) : { file: f })) };
}

// ---------------------------------------------------------------- main

async function waitForServer(url, ms) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no server at ${url}`);
}

let server;
if (!process.env.BROWSER_BASE_URL) {
  if (process.env.BROWSER_BUILD !== '0')
    execSync('npm run build:e2e', { cwd: WEB, stdio: 'inherit' });
  server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: WEB,
    stdio: 'ignore',
    detached: true,
  });
  await waitForServer(BASE, 60_000);
}

const result = {
  meta: {
    date: new Date().toISOString(),
    commit: execSync('git rev-parse --short HEAD', { cwd: WEB }).toString().trim(),
    runs: RUNS,
    sizes: SIZES,
    passes: PASSES,
    quietMs: QUIET,
    note: 'Nemo side only: native webviews are the E2E fake (src/core/platform/fakeBrowser.ts).',
  },
  bundle: bundle(),
  passes: {},
  raw: {},
};

const browser = await chromium.launch({ executablePath });
try {
  for (const { kind, rate } of PASSES)
    for (const rows of SIZES) {
      const key = `${kind}-${rate}x-${rows}`;
      const runs = [];
      for (let i = 0; i < RUNS; i++) {
        const t = Date.now();
        try {
          runs.push(await oneRun(browser, kind, rate, rows));
        } catch (err) {
          console.error(`${key} run ${i + 1} failed:`, err.message.split('\n')[0]);
          continue;
        }
        console.log(`${key} run ${i + 1}/${RUNS} (${Math.round((Date.now() - t) / 1000)} s)`);
      }
      result.passes[key] = summariseRuns(runs);
      result.raw[key] = runs.map(({ historyCheck, recentTop, historyRowsShown, ...r }) => ({
        ...r,
        historyCheck,
        recentTop,
        historyRowsShown,
      }));
      mkdirSync(dirname(resolve(OUT)), { recursive: true });
      writeFileSync(OUT, JSON.stringify(result, null, 2));
      const p = result.passes[key];
      console.log(
        `  open ${p.openInApp?.ready?.median} ms, cold ${p.openCold?.ready?.median} ms, nav ${p.navigate?.ready?.median} ms` +
          (p.switches ? `, switch ${p.switches.ready?.median} ms` : ''),
      );
    }
} finally {
  await browser.close();
  if (server) process.kill(-server.pid);
}
console.log(`written: ${OUT}`);
