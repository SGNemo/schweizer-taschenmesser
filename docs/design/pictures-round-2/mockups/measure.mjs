/**
 * Measures the pictures-round-2 mockups. Writes web/.screens/pictures-round-2/measures.json (gitignored) and prints the tables.
 * Run from any directory:  node docs/design/pictures-round-2/mockups/measure.mjs
 *  1. Every picture drawn on the pages: elements (Upright.count) and markup KB, per form and box (1920 light; the strips at 412).
 *  2. The ToDo card (direction A, band 184 px): card w × h, band w × h, the band's share of the card, the width left for the
 *     list rows – the 780 card and the 1180 card; today's two cards from ist/measures.json.
 *  3. The skies row: elements, KB, and whether the body (sun / moon: disc and rays, its soft glow not counted) lies fully inside
 *     the band, with its distance to the nearest band edge in px (negative = cut by that edge).
 *  4. Per state of the card (#card, #states, #variants, #tick, #fallback): elements and KB.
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
const result = { date: new Date().toISOString().slice(0, 10), pictures: [], card: {}, ist: [], skies: [], states: [] };
async function open(q, width, scheme = 'light') {
  const page = await browser.newPage({ viewport: { width, height: width < 700 ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('PAGE ERROR', q, e.message));
  await page.goto(href(q));
  await page.evaluate(() => document.fonts.ready);
  return page;
}
const PIC = (e) => ({ label: e.dataset.label, form: e.dataset.form, box: e.dataset.box, els: +e.dataset.els, kb: +e.dataset.kb, body: e.dataset.body });

// ---- 1. pictures ----
const seen = new Set();
for (const [q, w] of [['p2-todos-card.html', 1920], ['p2-todos-card.html', 412], ['p2-pages.html?page=todos', 1920], ['p2-pages.html?page=todos', 412],
  ['p2-pages.html?page=people', 1920], ['p2-pages.html?page=people', 412], ['p2-more.html', 1920]]) {
  const page = await open(q, w);
  const list = await page.$$eval('[data-up][data-els]', (els, f) => els.map(eval(f)), PIC.toString());
  for (const p of list) { const k = p.label + '|' + p.box; if (seen.has(k)) continue; seen.add(k); result.pictures.push({ page: q.replace('.html', '') + ' @' + w, ...p }); }
  await page.close();
}

// ---- 2. the card and the big card ----
{
  const page = await open('p2-todos-card.html', 1920);
  const geo = (sel) => page.$eval(sel, (c) => {
    const card = c.querySelector('.card'), band = card.querySelector('.band'), row = card.querySelector('.checkRow'), pic = card.querySelector('[data-up]'), r = (e) => e.getBoundingClientRect();
    return { card: Math.round(r(card).width) + '×' + Math.round(r(card).height), band: band ? Math.round(r(band).width) + '×' + Math.round(r(band).height) : '', rows: row ? Math.round(r(row).width) : null,
      bandShare: band ? +((r(band).width * r(band).height) / (r(card).width * r(card).height) * 100).toFixed(1) : 0, form: pic && pic.dataset.form, els: pic && +pic.dataset.els, kb: pic && +pic.dataset.kb };
  });
  result.card.main = await geo('#card');
  result.card.big = await geo('#variants .cell:nth-child(6)');
  await page.close();
  const f = path.join(out, 'ist/measures.json');
  if (existsSync(f)) {
    const m = JSON.parse(readFileSync(f, 'utf8'));
    for (const k of ['1920:much:todos:next', '1920:much:todos:open']) if (m[k]) result.ist.push({ card: k, size: m[k].card.w + '×' + m[k].card.h, slot: m[k].slot.w + '×' + m[k].slot.h, rows: m[k].content.w, slotShare: m[k].slotShare, emptyBelow: m[k].emptyBelow });
  }
}

// ---- 3. skies: the body inside the band? ----
const BODY = (cell) => {
  const el = cell.querySelector('[data-up]'), band = el.getBoundingClientRect(), body = el.querySelector('[data-layer="body"]');
  const out = { sky: cell.querySelector('.label').childNodes[0].textContent.trim(), box: el.dataset.box, form: el.dataset.form, els: +el.dataset.els, kb: +el.dataset.kb, body: 'not drawn' };
  if (!body) return out;
  let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
  body.querySelectorAll('path, circle, ellipse, rect').forEach((e) => {
    if (/^url\(/.test(e.getAttribute('fill') || '')) return; // the glow / shine
    const q = e.getBoundingClientRect(); if (!q.width) return;
    l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
  });
  if (l > r) return { ...out, body: 'only glow' };
  const gaps = { left: l - band.left, right: band.right - r, top: t - band.top, bottom: band.bottom - b }, k = Object.keys(gaps).reduce((a, c) => (gaps[c] < gaps[a] ? c : a));
  return { ...out, body: gaps[k] >= 0 ? 'inside' : 'cut', edge: k, gap: Math.round(gaps[k]), disc: Math.round(r - l) + '×' + Math.round(b - t) + ' at ' + Math.round(l - band.left) + ',' + Math.round(t - band.top) };
};
{
  const page = await open('p2-todos-card.html', 1920);
  result.skies = await page.$$eval('#skies .cell, #card, #variants .cell:nth-child(6)', (cells, f) => cells.map(eval(f)), BODY.toString());
  await page.close();
}

// ---- 4. states of the card ----
{
  const page = await open('p2-todos-card.html', 1920);
  result.states = await page.$$eval('#card, #states .cell, #variants .cell, #tick .cell, #fallback .cell', (cells) => cells.map((c) => {
    const el = c.querySelector('[data-up]'), cr = c.querySelector('.card').getBoundingClientRect();
    return { cell: c.querySelector('.label').childNodes[0].textContent.trim(), row: c.id || c.parentNode.id, card: Math.round(cr.width) + '×' + Math.round(cr.height),
      box: el ? el.dataset.box : '–', form: el ? el.dataset.form : '–', els: el ? +el.dataset.els : 0, kb: el ? +el.dataset.kb : 0 };
  }));
  await page.close();
}
await browser.close();
writeFileSync(path.join(out, 'measures.json'), JSON.stringify(result, null, 2));

// ---- print ----
const pad = (s, n) => String(s).padEnd(n);
console.log('\n1. Pictures (elements = Upright.count, markup KB)\n');
console.log(pad('picture', 52) + pad('page', 32) + pad('form', 9) + pad('box px', 10) + pad('els', 6) + 'KB');
for (const p of result.pictures) console.log(pad(p.label, 52) + pad(p.page, 32) + pad(p.form, 9) + pad(p.box, 10) + pad(p.els, 6) + p.kb.toFixed(1));
const M = result.card;
console.log('\n2. The card (band 184 px)\n');
for (const [n, c] of [['780', M.main], ['1180', M.big]]) console.log(`${n}: card ${c.card}, band ${c.band} (${c.bandShare} % of the card, ${c.form}), list rows ${c.rows} px wide, ${c.els} els, ${c.kb} KB`);
for (const c of result.ist) console.log(`today ${c.card}: card ${c.size}, picture ${c.slot} (${c.slotShare} %), content ${c.rows} px wide, empty below ${c.emptyBelow} px`);
console.log('\n3. Skies (light): the body in the band (disc and rays; gap to the nearest edge, negative = cut)\n');
for (const s of result.skies) console.log(pad(s.sky, 22) + pad(s.box, 10) + pad(s.form, 9) + pad(s.els, 5) + pad(s.kb.toFixed(1), 6) + pad(s.body, 11) + (s.edge ? `${s.edge} ${s.gap} px · disc ${s.disc}` : ''));
console.log('\n4. States of the card (1920 light)\n');
for (const s of result.states) console.log(pad(s.row, 10) + pad(s.cell, 36) + pad(s.card, 11) + pad(s.form, 9) + pad(s.box, 10) + pad(s.els, 5) + s.kb.toFixed(1));
