/**
 * Renders the pictures-round-2 mockups into web/.screens/pictures-round-2/ (gitignored; pictures go into the PR text, never
 * into the repo). Run from any directory:
 *   node docs/design/pictures-round-2/mockups/render.mjs                 (every page)
 *   ONLY=todos-card,pages-todos node docs/design/pictures-round-2/mockups/render.mjs
 *   PR=1 node docs/design/pictures-round-2/mockups/render.mjs           (also the compact JPEGs into …/pr/; ONLY=pr: only those)
 * Every page full-page at 1920 light + dark and 412 light; the two module pages also as their first viewport (1920×1080, 412×915).
 * Chromium: /opt/pw-browsers/chromium (the pre-installed playwright finds it; never `playwright install`).
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(here, '../../living-scenes/mockups/render.mjs'))('playwright');
const out = path.join(here, '../../../../web/.screens/pictures-round-2');
const ist = path.join(out, 'ist');
mkdirSync(out, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const href = (q) => pathToFileURL(path.join(here, q.split('?')[0])).href + (q.includes('?') ? '?' + q.split('?')[1] : '');

// [name, file + query, first viewport too]
const PAGES = [['todos-card', 'p2-todos-card.html', 0], ['pages-todos', 'p2-pages.html?page=todos', 1], ['pages-people', 'p2-pages.html?page=people', 1],
  ['more', 'p2-more.html', 0], ['sheet', 'p2-sheet.html', 0]];
const browser = await chromium.launch();
let errors = 0;
async function open(q, width, scheme, height) {
  const page = await browser.newPage({ viewport: { width, height: height || (width < 700 ? 915 : 1080) }, colorScheme: scheme, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => { errors++; console.log('PAGE ERROR', q, width, scheme, e.message); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') { errors++; console.log('CONSOLE', m.type(), q, width, scheme, m.text()); } });
  page.on('requestfailed', (r) => { errors++; console.log('REQUEST FAILED', q, r.url()); });
  await page.goto(href(q));
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all(Array.from(document.images).map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; })))));
  return page;
}
if (!only || !(only.length === 1 && only[0] === 'pr'))
  for (const [name, file, vp] of PAGES) {
    if (only && !only.some((o) => name.startsWith(o))) continue;
    for (const [w, s] of [[1920, 'light'], [1920, 'dark'], [412, 'light']]) {
      const page = await open(file, w, s);
      const base = path.join(out, `${name}-${w}-${s}`);
      await page.screenshot({ path: `${base}.png`, fullPage: true });
      if (vp && s === 'light') await page.screenshot({ path: `${base}-vp.png` });
      await page.close();
      console.log(path.relative(process.cwd(), `${base}.png`) + (vp && s === 'light' ? '  (+ -vp)' : ''));
    }
  }

/* ---- PR pictures: element crops laid out as rows in a canvas, JPEG q 0.82, scaled down until ≤ 400 KB ---- */
async function shots(q, sels, width = 1920, scheme = 'light', pad = 12) {
  const page = await open(q, width, scheme), list = [];
  for (const s of sels) {
    const b = await page.$eval(s, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; });
    list.push(await page.screenshot({ fullPage: true, clip: { x: Math.max(0, b.x - pad), y: b.y, width: b.w + 2 * pad, height: b.h + pad } })); // from the element's top (its label): no line of text above it
  }
  await page.close();
  return list;
}
async function viewport(q, width, height) { const page = await open(q, width, 'light', height); const b = await page.screenshot(); await page.close(); return b; }
async function compose(name, rows, labels, maxW = 2400) { // labels: one text per picture, row by row (drawn above it)
  const page = await browser.newPage();
  await page.goto(href('p2-sheet.html')); // a page of the mockups: the labels use its font
  const data = await page.evaluate(async ({ rows, labels, maxW }) => {
    await document.fonts.ready;
    const load = (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; return i.decode().then(() => i); };
    const R = await Promise.all(rows.map((r) => Promise.all(r.map(load)))), gap = 24, lab = labels ? 44 : 0;
    const W = Math.max(...R.map((r) => r.reduce((s, i) => s + i.width, 0) + gap * (r.length - 1))), H = R.reduce((s, r) => s + Math.max(...r.map((i) => i.height)) + lab, 0) + gap * (R.length - 1);
    for (let k = Math.min(1, maxW / W); ; k *= 0.92) {
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      let y = 0, n = 0;
      for (const r of R) { let x = 0;
        for (const i of r) { if (labels) { g.fillStyle = '#171f24'; g.font = '600 ' + Math.max(12, Math.round(26 * k)) + 'px Inter, sans-serif'; g.fillText(labels[n++], (x + 16) * k, (y + 30) * k); } g.drawImage(i, x * k, (y + lab) * k, i.width * k, i.height * k); x += i.width + gap; }
        y += Math.max(...r.map((i) => i.height)) + gap + lab; }
      const url = c.toDataURL('image/jpeg', 0.82);
      if (url.length * 0.75 <= 400 * 1024 || k < 0.15) return { b64: url.slice(url.indexOf(',') + 1), k, w: c.width, h: c.height };
    }
  }, { rows: rows.map((r) => r.map((b) => b.toString('base64'))), labels: labels || null, maxW });
  await page.close();
  const file = path.join(out, 'pr', name + '.jpg'), buf = Buffer.from(data.b64, 'base64');
  writeFileSync(file, buf);
  console.log(path.relative(process.cwd(), file), Math.round(buf.length / 1024) + ' KB', data.w + '×' + data.h, 'scale ' + data.k.toFixed(2));
  return data;
}
if (process.env.PR || (only && only.includes('pr'))) {
  mkdirSync(path.join(out, 'pr'), { recursive: true });
  const TC = 'p2-todos-card.html';
  for (const f of ['richtung-a-b', 'karte-zustaende-a', 'karte-zustaende-b', 'kalender-hochkant']) rmSync(path.join(out, 'pr', f + '.jpg'), { force: true }); // stale
  await compose('karte', [await shots(TC, ['#card'])]);
  await compose('ist-zwei-karten', [await shots(TC, ['#ist2'])]);
  await compose('karte-zustaende', [await shots(TC, ['#states'])]);
  await compose('karte-varianten', [await shots(TC, ['#variants'])]);
  await compose('karte-abhaken', [await shots(TC, ['#tick'])]);
  await compose('karte-himmel', [await shots(TC, ['#skies'])]);
  await compose('karte-schmal', [await shots(TC, ['#narrow'])]);
  await compose('seite-todos-1920', [[await viewport('p2-pages.html?page=todos', 1920, 1080)]]);
  await compose('seite-todos-412', [[await viewport('p2-pages.html?page=todos', 412, 915)]]);
  await compose('seite-personen-1920', [[await viewport('p2-pages.html?page=people', 1920, 1080)]]);
  await compose('seite-personen-412', [[await viewport('p2-pages.html?page=people', 412, 915)]]);
  await compose('seite-zustaende', [await shots('p2-pages.html?page=todos', ['#states']), await shots('p2-pages.html?page=people', ['#states'])]);
  await compose('kalender-streifen', [[...(await shots('p2-more.html', ['#calNone', '#calUp'])), readFileSync(path.join(ist, '1920-card-calendar-today-seed.png'))]], ['Breite Karte: kein Bild', 'Probiert und verworfen: Streifen am Kartenfuß', 'Heute: Bild in der Ecke']);
  await compose('geburtstage-karten', [await shots('p2-more.html', ['#peopleCards'])]);
  const sheet = await compose('bogen', [await shots('p2-sheet.html', ['#sheetAll'], 1920, 'light', 0)], null, 2000);
  if (sheet.k < 0.55) { // not legible as one file: split 1–8 / 9–16
    await compose('bogen-1', [await shots('p2-sheet.html', ['#sheetA'], 1920, 'light', 0)], null, 2000);
    await compose('bogen-2', [await shots('p2-sheet.html', ['#sheetB'], 1920, 'light', 0)], null, 2000);
  }
}
await browser.close();
console.log(errors ? errors + ' page/console errors' : 'no page or console errors');
process.exitCode = errors ? 1 : 0;
