/**
 * Measures the pictures-round-2 mockups. Writes web/.screens/pictures-round-2/measures.json (gitignored) and prints the tables.
 * Run from any directory:  node docs/design/pictures-round-2/mockups/measure.mjs
 *  1. Every picture drawn on the pages: elements (Upright.count) and markup KB, per form and state (1920 light; the strips at 412).
 *  2. The main A and B cells: card w × h, band w × h, the width left for the list rows; today's two cards from ist/measures.json.
 *  3. Direction B: contrast of the number ink against the pixels under the number and under „heute erledigt“ (text hidden,
 *     worst pixel and 5 % quantile) per sky, light and dark scheme; and which scene layers have shapes under the text box.
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(here, '../../living-scenes/mockups/render.mjs'))('playwright');
const out = path.join(here, '../../../../web/.screens/pictures-round-2');
mkdirSync(out, { recursive: true });
const href = (q) => pathToFileURL(path.join(here, q.split('?')[0])).href + (q.includes('?') ? '?' + q.split('?')[1] : '');
const browser = await chromium.launch();
const result = { date: new Date().toISOString().slice(0, 10), pictures: [], cells: [], ist: [], contrast: [] };
async function open(q, width, scheme = 'light') {
  const page = await browser.newPage({ viewport: { width, height: width < 700 ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', q, e.message));
  await page.goto(href(q));
  await page.evaluate(() => document.fonts.ready);
  return page;
}

// ---- 1. pictures ----
const seen = new Set();
for (const [q, w] of [['p2-todos-card.html', 1920], ['p2-todos-card.html', 412], ['p2-pages.html?page=todos', 1920], ['p2-pages.html?page=todos', 412],
  ['p2-pages.html?page=people', 1920], ['p2-pages.html?page=people', 412], ['p2-more.html', 1920]]) {
  const page = await open(q, w);
  const list = await page.$$eval('[data-up][data-els]', (els) => els.map((e) => ({ label: e.dataset.label, form: e.dataset.form, box: e.dataset.box, els: +e.dataset.els, kb: +e.dataset.kb })));
  for (const p of list) { const k = p.label + '|' + p.box; if (seen.has(k)) continue; seen.add(k); result.pictures.push({ page: q.replace('.html', '') + ' @' + w, ...p }); }
  await page.close();
}

// ---- 2. main cells A / B ----
{
  const page = await open('p2-todos-card.html', 1920);
  for (const id of ['dirA', 'dirB'])
    result.cells.push(await page.$eval('#' + id, (c) => {
      const card = c.querySelector('.card'), band = card.querySelector('.band'), row = card.querySelector('.checkRow'), r = (e) => e.getBoundingClientRect();
      return { cell: c.id, card: Math.round(r(card).width) + '×' + Math.round(r(card).height), band: Math.round(r(band).width) + '×' + Math.round(r(band).height), rows: Math.round(r(row).width),
        bandShare: +((r(band).width * r(band).height) / (r(card).width * r(card).height) * 100).toFixed(1) };
    }));
  await page.close();
  const f = path.join(out, 'ist/measures.json');
  if (existsSync(f)) {
    const m = JSON.parse(readFileSync(f, 'utf8'));
    for (const k of ['1920:much:todos:next', '1920:much:todos:open']) if (m[k]) result.ist.push({ card: k, size: m[k].card.w + '×' + m[k].card.h, slot: m[k].slot.w + '×' + m[k].slot.h, rows: m[k].content.w, slotShare: m[k].slotShare, emptyBelow: m[k].emptyBelow });
  }
}

// ---- 3. B text contrast ----
for (const scheme of ['light', 'dark']) {
  const page = await open('p2-todos-card.html', 1920, scheme);
  const boxes = await page.evaluate(() => {
    document.documentElement.insertAdjacentHTML('beforeend', '<style>.bandNum { color: transparent !important; }</style>');
    const want = { 'B · Tag': 'day', 'B · Goldene Stunde': 'golden', 'B · Dämmerung': 'dusk', 'B · Nacht, klar': 'night', 'B · Regen': 'rain', 'B · Nacht, 7': 'night, 7' }, res = [];
    document.querySelectorAll('.card[data-dir="B"]').forEach((card) => {
      const cellEl = card.closest('.cell'), lab = cellEl.querySelector('.label').childNodes[0].textContent.trim();
      const key = cellEl.id === 'dirB' ? 'B · Tag' : lab; if (!want[key] || res.some((x) => x.sky === want[key])) return;
      const num = card.querySelector('.bandNum'); if (!num) return;
      const box = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const b = rg.getBoundingClientRect(); return { x: Math.floor(b.left + scrollX), y: Math.floor(b.top + scrollY), w: Math.ceil(b.width), h: Math.ceil(b.height), r: b }; };
      const nb = box(num.querySelector('b')), sb = box(num.querySelector('span')), all = { left: Math.min(nb.r.left, sb.r.left), right: Math.max(nb.r.right, sb.r.right), top: nb.r.top, bottom: sb.r.bottom };
      // scene layers with a drawn shape under the text block (the sky's own background excluded)
      const under = new Set(), svg = card.querySelector('.band svg');
      svg.querySelectorAll('path, circle, ellipse, rect, polygon, line').forEach((e) => {
        if (e.closest('defs, mask, clipPath, linearGradient, radialGradient')) return;
        const g = e.closest('[data-layer]'), layer = g ? g.getAttribute('data-layer') : '?', part = e.getAttribute('data-part');
        if (layer === 'sky') return;
        const r = e.getBoundingClientRect();
        if (r.width * r.height === 0 || r.right < all.left || r.left > all.right || r.bottom < all.top || r.top > all.bottom) return;
        under.add(layer + (part ? ':' + part : ''));
      });
      res.push({ sky: want[key], ink: num.dataset.ink, num: { x: nb.x, y: nb.y, w: nb.w, h: nb.h }, cap: { x: sb.x, y: sb.y, w: sb.w, h: sb.h }, under: Array.from(under) });
    });
    return res;
  });
  const png = (await page.screenshot({ fullPage: true })).toString('base64');
  const r = await page.evaluate(async ({ png, boxes }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const lum = (p) => { const v = p.map((q) => { q /= 255; return q <= 0.03928 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
    const INK = { dark: [23, 31, 36], light: [255, 255, 255] };
    const sample = (b, ink) => { const d = x.getImageData(b.x, b.y, b.w, b.h).data, all = []; for (let i = 0; i < d.length; i += 4) all.push(cr(INK[ink], [d[i], d[i + 1], d[i + 2]])); all.sort((p, q) => p - q); return { min: +all[0].toFixed(2), p5: +all[Math.floor(all.length * 0.05)].toFixed(2) }; };
    return boxes.map((b) => ({ sky: b.sky, ink: b.ink, number: sample(b.num, b.ink), caption: sample(b.cap, b.ink), under: b.under }));
  }, { png, boxes });
  r.forEach((v) => result.contrast.push({ scheme, ...v }));
  await page.close();
}
await browser.close();
writeFileSync(path.join(out, 'measures.json'), JSON.stringify(result, null, 2));

// ---- print ----
const pad = (s, n) => String(s).padEnd(n);
console.log('\n1. Pictures (elements = Upright.count, markup KB)\n');
console.log(pad('picture (spot · place · sky · state)', 50) + pad('page', 34) + pad('form', 9) + pad('box px', 10) + pad('els', 6) + 'KB');
for (const p of result.pictures) console.log(pad(p.label, 50) + pad(p.page, 34) + pad(p.form, 9) + pad(p.box, 10) + pad(p.els, 6) + p.kb.toFixed(1));
console.log('\n2. Main cells (card 780) and today\n');
for (const c of result.cells) console.log(`${c.cell}: card ${c.card}, band ${c.band} (${c.bandShare} % of the card), list rows ${c.rows} px wide`);
for (const c of result.ist) console.log(`today ${c.card}: card ${c.size}, picture ${c.slot} (${c.slotShare} %), content ${c.rows} px wide, empty below ${c.emptyBelow} px`);
console.log('\n3. Direction B: number ink against the pixels under it (worst pixel / 5 % quantile; ≥ 4.5 needed for the 12 px caption, ≥ 3 for the 32 px number)\n');
for (const c of result.contrast) console.log(pad(c.scheme, 6) + pad(c.sky, 10) + pad(c.ink, 6) + pad(`number ${c.number.min} / ${c.number.p5}`, 22) + pad(`caption ${c.caption.min} / ${c.caption.p5}`, 24) + 'under: ' + (c.under.join(', ') || '–'));
