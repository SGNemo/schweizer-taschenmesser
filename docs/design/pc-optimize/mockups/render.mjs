/**
 * Renders the pc-optimize mockups into web/.screens/pc-optimize/ (gitignored; pictures go into the PR text, never
 * into the repo). From the repo root:
 *   node docs/design/pc-optimize/mockups/render.mjs            (every page at 1920/412, light/dark, full page PNG)
 *   ONLY=optimize,preview node docs/design/pc-optimize/mockups/render.mjs
 *   PR=1 node …/render.mjs   also the labelled JPEG sheets into web/.screens/pc-optimize/pr/ (each ≤ 400 KB)
 * Chromium: /opt/pw-browsers/chromium (web/'s pre-installed playwright finds it; never `playwright install`). Without
 * web/node_modules the globally installed playwright is used.
 */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
function loadPlaywright() {
  try { return createRequire(path.join(here, '../../../../web/package.json'))('playwright'); }
  catch { return createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright'); }
}
const { chromium } = loadPlaywright();
const out = path.join(here, '../../../../web/.screens/pc-optimize');
mkdirSync(out, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PAGES = { optimize: 'p2-optimize.html', preview: 'p2-preview.html', journal: 'p2-journal.html', guided: 'p2-guided.html' };
const VIEWS = [[1920, 'light'], [1920, 'dark'], [412, 'light'], [412, 'dark']];
let errors = 0;

const browser = await chromium.launch();
async function open(file, width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: width < 700 ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { errors++; console.log('ERR', file, e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { errors++; console.log('CONSOLE', file, m.text()); } });
  await page.goto(pathToFileURL(path.join(here, file)).href);
  await page.evaluate(() => document.fonts.ready);
  // the page itself must never scroll sideways
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 0) { errors++; console.log('OVERFLOW', file, width, over + 'px'); }
  return page;
}
for (const [name, file] of Object.entries(PAGES)) {
  if (only && !only.includes(name)) continue;
  for (const [w, s] of VIEWS) {
    const page = await open(file, w, s), f = path.join(out, `${name}-${w}-${s}.png`);
    await page.screenshot({ path: f, fullPage: true });
    await page.close();
    console.log(path.relative(process.cwd(), f));
  }
}

/* ---- PR sheets: element shots laid out in labelled rows on a canvas, JPEG, scaled down only if > 400 KB ---- */
async function shots(file, width, scheme, ids) {
  const page = await open(file, width, scheme), list = [];
  for (const id of ids) list.push(await page.locator(`[data-shot="${id}"]`).first().screenshot());
  await page.close();
  return list;
}
async function compose(name, rows) { // rows: [[label, png buffer], …][]
  const page = await browser.newPage();
  await page.goto(pathToFileURL(path.join(here, 'p2-guided.html')).href); // a mock page: the labels use its font
  const data = await page.evaluate(async (rows) => {
    await document.fonts.ready;
    const load = (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; return i.decode().then(() => i); };
    const R = await Promise.all(rows.map((r) => Promise.all(r.map(([l, b]) => load(b).then((i) => [l, i]))))), gap = 24, lab = 40;
    const W = Math.max(...R.map((r) => r.reduce((s, [, i]) => s + i.width, 0) + gap * (r.length - 1))) + 2 * gap;
    const H = R.reduce((s, r) => s + Math.max(...r.map(([, i]) => i.height)) + lab + gap, gap);
    for (let k = Math.min(1, 2600 / W), q = 0.8; ; k *= 0.95) {
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const g = c.getContext('2d'); g.fillStyle = 'white'; g.fillRect(0, 0, c.width, c.height);
      let y = gap;
      for (const r of R) { let x = gap;
        for (const [l, i] of r) { g.fillStyle = 'rgb(23 31 36)'; g.font = '600 ' + Math.round(22 * k) + 'px Inter, sans-serif'; g.fillText(l, x * k, (y + 28) * k); g.drawImage(i, x * k, (y + lab) * k, i.width * k, i.height * k); x += i.width + gap; }
        y += Math.max(...r.map(([, i]) => i.height)) + lab + gap; }
      for (const qq of [q, 0.7, 0.6]) { // lower the quality a little before shrinking the picture
        const url = c.toDataURL('image/jpeg', qq);
        if (url.length * 0.75 <= 400 * 1024 || k < 0.2) return { b64: url.slice(url.indexOf(',') + 1), k, q: qq, w: c.width, h: c.height };
      }
    }
  }, rows.map((r) => r.map(([l, b]) => [l, b.toString('base64')])));
  await page.close();
  const file = path.join(out, 'pr', name + '.jpg'), buf = Buffer.from(data.b64, 'base64');
  writeFileSync(file, buf);
  console.log(path.relative(process.cwd(), file), Math.round(buf.length / 1024) + ' KB', data.w + '×' + data.h, 'scale ' + data.k.toFixed(2), 'q ' + data.q);
}
if (process.env.PR) {
  mkdirSync(path.join(out, 'pr'), { recursive: true });
  const L = { light: 'hell', dark: 'dunkel' };
  const want = (n) => !only || only.includes(n.split('-')[0]);
  // ids: [[id, label]]; plan per view: [width, scheme, ids or 'all', shots per row]
  async function sheet(name, file, ids, plan, join) { // join: lay all shots out in rows of this many, across views
    if (!want(name)) return;
    let rows = [];
    for (const [w, sch, pick, per] of plan) {
      const use = ids.filter(([id]) => pick === 'all' || pick.includes(id));
      const bufs = await shots(file, w, sch, use.map(([id]) => id));
      const cells = bufs.map((b, i) => [`${use[i][1]} · ${w} ${L[sch]}`, b]);
      for (let k = 0; k < cells.length; k += per) rows.push(cells.slice(k, k + per));
    }
    if (join) { const all = rows.flat(); rows = []; for (let k = 0; k < all.length; k += join) rows.push(all.slice(k, k + join)); }
    await compose(name, rows);
  }
  const OP = [['page', 'Optimieren'], ['befund', 'Befund'], ['profile', 'Profile'], ['vergleich', 'Seit deiner ersten Änderung'], ['liste', 'Alle Maßnahmen']];
  await sheet('optimize-1920-hell', 'p2-optimize.html', OP, [[1920, 'light', ['befund', 'profile', 'vergleich'], 1], [1920, 'light', ['liste'], 1]]);
  await sheet('optimize-1920-dunkel', 'p2-optimize.html', OP, [[1920, 'dark', ['befund', 'profile', 'vergleich'], 1], [1920, 'dark', ['liste'], 1]]);
  await sheet('optimize-412', 'p2-optimize.html', OP, [[412, 'light', ['page'], 1], [412, 'dark', ['page'], 1]], 2);
  const PV = [['dialog', 'Vorschau'], ['fallback', 'ohne „Höchstleistung“'], ['done', 'übernommen']];
  await sheet('preview-1920', 'p2-preview.html', PV, [[1920, 'light', ['dialog', 'fallback'], 2], [1920, 'dark', ['dialog'], 1], [1920, 'light', ['done'], 1]]);
  await sheet('preview-412', 'p2-preview.html', PV, [[412, 'light', 'all', 3], [412, 'dark', 'all', 3]], 6);
  const JO = [['page', 'Verlauf']];
  await sheet('journal', 'p2-journal.html', JO, [[1920, 'light', 'all', 1], [1920, 'dark', 'all', 1]]);
  await sheet('journal-412', 'p2-journal.html', JO, [[412, 'light', 'all', 1], [412, 'dark', 'all', 1]], 2);
  const GU = [['steps', '1 · Schritte'], ['checking', '2 · Nemo sieht nach'], ['done', '3 · Erledigt']];
  await sheet('guided', 'p2-guided.html', GU, [[1920, 'light', 'all', 3], [1920, 'dark', 'all', 3], [412, 'light', 'all', 3], [412, 'dark', 'all', 3]], 0);
}
await browser.close();
console.log(errors ? `${errors} problem(s)` : 'no page errors');
