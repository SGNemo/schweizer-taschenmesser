/**
 * Renders the planner-day-look mockups into web/.screens/planner-day-look/ (gitignored; pictures go into the PR text,
 * never into the repo). Run from any directory:
 *   node docs/design/planner-day-look/mockups/render.mjs            (every page)
 *   ONLY=room,pass node docs/design/planner-day-look/mockups/render.mjs
 *   PR=1 node docs/design/planner-day-look/mockups/render.mjs       (also the PR JPEGs, each ≤ 400 KB, into …/pr/)
 * Per page: full page and first viewport (-vp). 1920×1080 and 412×915 (isMobile), light; dark where named.
 * Chromium: /opt/pw-browsers/chromium (the pre-installed playwright of web/ finds it; never `playwright install`).
 * Data never goes into evaluated code strings: it is passed as the argument of page.evaluate.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../../../../web');
const { chromium } = createRequire(path.join(web, 'package.json'))('playwright');
const out = path.join(web, '.screens/planner-day-look');
const ist = path.join(out, 'ist');
mkdirSync(out, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const href = (q) => pathToFileURL(path.join(here, q.split('?')[0])).href + (q.includes('?') ? '?' + q.split('?')[1] : '');

const STATES = ['viele', 'elf', 'leer', 'termine', 'eins', 'fertig', 'frei', 'runde', 'andere', 'spaeter', 'spaeterleer', 'zu', 'routinen', 'geschafft', 'fan', 'angebot'];
// [name, file + query, width, scheme]
const JOBS = [];
for (const s of STATES) for (const w of [1920, 412]) JOBS.push([`room-${s}`, `p-room.html?state=${s}`, w, 'light']);
for (const w of [1920, 412]) JOBS.push(['room-viele', 'p-room.html?state=viele', w, 'dark']);
JOBS.push(['room-states', 'p-room-states.html', 1920, 'light']);
for (const w of [1920, 412]) JOBS.push(['overview', 'p-overview.html', w, 'light']);
for (const st of [1, 2, 3]) for (const w of [1920, 412]) JOBS.push([`pass-${st}`, `p-pass.html?step=${st}`, w, 'light']);
for (const w of [1920, 412]) JOBS.push(['pass-1', 'p-pass.html?step=1', w, 'dark']);
for (const v of ['default', 'verteilen', 'nichts']) for (const w of [1920, 412]) JOBS.push([`close-${v}`, `p-close.html?v=${v}`, w, 'light']);
for (const [w, s] of [[1920, 'light'], [1920, 'dark'], [412, 'light']]) JOBS.push(['card', 'p-card.html', w, s]);

const browser = await chromium.launch();
async function open(q, width, scheme) {
  const phone = width < 700;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log('ERR', q, e.message));
  await page.goto(href(q));
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(q.includes('states') ? 1500 : 50);
  page.ctx = ctx;
  return page;
}
const shut = (p) => p.ctx.close();
for (const [name, file, width, scheme] of JOBS) {
  if (only && !only.some((o) => name.startsWith(o))) continue;
  const page = await open(file, width, scheme);
  const base = path.join(out, `${name}-${width}-${scheme}`);
  await page.screenshot({ path: `${base}.png`, fullPage: true });
  await page.screenshot({ path: `${base}-vp.png` });
  await shut(page);
  console.log(path.relative(process.cwd(), `${base}.png`));
}

/* ---- PR pictures: pictures laid out in rows on a canvas, JPEG q 0.82, scaled down until ≤ 400 KB ---- */
async function vp(q, width, scheme) { const p = await open(q, width, scheme); const b = await p.screenshot(); await shut(p); return b; }
async function full(q, width, scheme, maxH) {
  const p = await open(q, width, scheme);
  const h = await p.evaluate(() => document.documentElement.scrollHeight);
  const b = await p.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(h, maxH || h) } });
  await shut(p); return b;
}
async function compose(name, rows, labels) { // labels: one text per picture, row by row (drawn above it)
  const page = await browser.newPage();
  await page.goto(href('p-card.html'));
  const data = await page.evaluate(async ({ rows, labels }) => {
    await document.fonts.ready;
    const load = (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; return i.decode().then(() => i); };
    const R = await Promise.all(rows.map((r) => Promise.all(r.map(load)))), gap = 24, lab = labels ? 44 : 0;
    const W = Math.max(...R.map((r) => r.reduce((s, i) => s + i.width, 0) + gap * (r.length - 1))), H = R.reduce((s, r) => s + Math.max(...r.map((i) => i.height)) + lab, 0) + gap * (R.length - 1);
    for (let k = Math.min(1, 2600 / W); ; k *= 0.9) {
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      let y = 0, n = 0;
      for (const r of R) { let x = 0;
        for (const i of r) { if (labels) { g.fillStyle = '#171f24'; g.font = '600 ' + Math.max(11, Math.round(26 * k)) + 'px Inter, sans-serif'; g.fillText(labels[n++] || '', (x + 8) * k, (y + 30) * k); } g.drawImage(i, x * k, (y + lab) * k, i.width * k, i.height * k); x += i.width + gap; }
        y += Math.max(...r.map((i) => i.height)) + gap + lab; }
      const url = c.toDataURL('image/jpeg', 0.82);
      if (url.length * 0.75 <= 400 * 1024 || k < 0.15) return { b64: url.slice(url.indexOf(',') + 1), k, w: c.width, h: c.height };
    }
  }, { rows: rows.map((r) => r.map((b) => b.toString('base64'))), labels: labels || null });
  await page.close();
  const file = path.join(out, 'pr', name + '.jpg'), buf = Buffer.from(data.b64, 'base64');
  writeFileSync(file, buf);
  console.log(path.relative(process.cwd(), file), Math.round(buf.length / 1024) + ' KB', data.w + '×' + data.h, 'scale ' + data.k.toFixed(2));
}
if (process.env.PR || (only && only.includes('pr'))) {
  mkdirSync(path.join(out, 'pr'), { recursive: true });
  const R = (s) => `p-room.html?state=${s}`, IST = (f) => readFileSync(path.join(ist, f));
  await compose('room-1920', [[await vp(R('viele'), 1920, 'light')]]);
  await compose('room-412', [[await vp(R('viele'), 412, 'light'), await vp(R('viele'), 412, 'dark')]], ['hell', 'dunkel']);
  const S1 = ['leer', 'termine', 'eins', 'elf', 'fertig', 'frei', 'andere', 'spaeter'], S2 = ['spaeterleer', 'zu', 'routinen', 'geschafft', 'fan', 'angebot'];
  const NAME = { leer: 'leer', termine: 'nur Termine + Routinen', eins: 'ein Ding', elf: '11 Zeilen (Faltung)', fertig: 'alles erledigt', frei: 'Tag frei', andere: 'Runde eines anderen Dings', spaeter: 'späterer Tag',
    spaeterleer: 'späterer Tag, leer', zu: 'Tag abgeschlossen', routinen: 'Routinen offen', geschafft: 'Geschafft offen', fan: 'Fächer offen', angebot: 'Angebot Routinen' };
  const sheet = async (list) => { const rows = []; for (let i = 0; i < list.length; i += 4) { const r = []; for (const s of list.slice(i, i + 4)) r.push(await vp(R(s), 1920, 'light')); rows.push(r); } return rows; };
  const sheetP = async (list) => { const r = []; for (const s of list) r.push(await vp(R(s), 412, 'light')); return [r]; };
  await compose('room-states', await sheet(S1), S1.map((s) => NAME[s] + ' · 1920'));
  await compose('room-states-2', await sheet(S2), S2.map((s) => NAME[s] + ' · 1920'));
  await compose('room-states-412', await sheetP(S1), S1.map((s) => NAME[s]));
  await compose('room-states-412-2', await sheetP(S2), S2.map((s) => NAME[s]));
  await compose('room-round', [[await vp(R('runde'), 1920, 'light')], [await vp(R('runde'), 412, 'light'), await vp(R('andere'), 412, 'light')]], ['Runde läuft · 1920', 'Runde läuft · 412', 'Runde eines anderen Dings · 412']);
  await compose('overview', [[IST('planner-thu-1920-light.png'), await vp('p-overview.html', 1920, 'light')], [IST('planner-thu-412-light.png'), await vp('p-overview.html', 412, 'light'), await full('p-overview.html', 412, 'light', 1830)]],
    ['App heute · 1920', 'neu · 1920', 'App heute · 412', 'neu · 412', 'neu · 412, ganze Seite']);
  await compose('pass', [[await vp('p-pass.html?step=1', 1920, 'light'), await vp('p-pass.html?step=2', 1920, 'light'), await vp('p-pass.html?step=3', 1920, 'light')],
    [await vp('p-pass.html?step=1', 412, 'light'), await vp('p-pass.html?step=2', 412, 'light'), await vp('p-pass.html?step=3', 412, 'light'), await vp('p-pass.html?step=1', 412, 'dark'), await vp('p-pass.html?step=1', 1920, 'dark')]],
    ['Schritt 1', 'Schritt 2', 'Schritt 3', '1 · 412', '2 · 412', '3 · 412', '1 · 412 dunkel', '1 · 1920 dunkel']);
  await compose('close', [[await vp('p-close.html?v=default', 1920, 'light'), await vp('p-close.html?v=verteilen', 1920, 'light')], [await vp('p-close.html?v=nichts', 1920, 'light'), await vp('p-close.html?v=default', 412, 'light'), await vp('p-close.html?v=verteilen', 412, 'light'), await vp('p-close.html?v=nichts', 412, 'light')]],
    ['„So lassen“ (Vorgabe)', '„verteilen“ gewählt', 'nichts offen', '412 · Vorgabe', '412 · verteilen', '412 · nichts offen']);
  await compose('card', [[await full('p-card.html', 1920, 'light'), await full('p-card.html', 412, 'light')]], ['1920 hell', '412']);
  await compose('vorher-nachher-412', [[IST('planner-thu-412-light.png'), await vp(R('viele'), 412, 'light')]], ['App heute (Do 1)', 'Tagesraum']);
}
await browser.close();
