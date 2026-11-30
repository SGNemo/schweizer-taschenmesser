/**
 * Measures the pictures-round-2 mockups. Writes web/.screens/pictures-round-2/measures.json (gitignored) and prints the tables.
 * Run from any directory:  node docs/design/pictures-round-2/mockups/measure.mjs
 *  1. Every picture drawn on the pages: elements (Upright.count, after the text-box cull) and markup KB, per form and state
 *     (1920 light; the strips at 412).
 *  2. The ToDo card: card w × h, band, the width left for the list rows; the 1180 card; the done-120 text box; today's two cards
 *     from ist/measures.json.
 *  3. The card picture (248 wide) per sky × theme: elements, KB, body drawn, text box, what was culled, and the contrast of the
 *     number (32 px) and the caption (12 px) against the pixels under them (text hidden; worst pixel and 5 % quantile).
 *  4. Per state of the card (#states, #variants, #tick, #fallback): elements and KB.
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
const PIC = (e) => ({ label: e.dataset.label, form: e.dataset.form, box: e.dataset.box, els: +e.dataset.els, els0: +e.dataset.els0, kb: +e.dataset.kb, body: e.dataset.body, textbox: e.dataset.textbox || '', culled: e.dataset.culled || '' });

// ---- 1. pictures ----
const seen = new Set();
for (const [q, w] of [['p2-todos-card.html', 1920], ['p2-todos-card.html', 412], ['p2-pages.html?page=todos', 1920], ['p2-pages.html?page=todos', 412],
  ['p2-pages.html?page=people', 1920], ['p2-pages.html?page=people', 412], ['p2-more.html', 1920]]) {
  const page = await open(q, w);
  const list = await page.$$eval('[data-up][data-els]', (els, f) => els.map(eval(f)), PIC.toString());
  for (const p of list) { const k = p.label + '|' + p.box; if (seen.has(k)) continue; seen.add(k); result.pictures.push({ page: q.replace('.html', '') + ' @' + w, ...p }); }
  await page.close();
}

// ---- 2. the card, the big card, done 120 ----
{
  const page = await open('p2-todos-card.html', 1920);
  const geo = (sel) => page.$eval(sel, (c) => {
    const card = c.querySelector('.card'), band = card.querySelector('.band'), row = card.querySelector('.checkRow'), pic = card.querySelector('[data-up]'), r = (e) => e.getBoundingClientRect();
    return { card: Math.round(r(card).width) + '×' + Math.round(r(card).height), band: band ? Math.round(r(band).width) + '×' + Math.round(r(band).height) : '', rows: row ? Math.round(r(row).width) : null,
      bandShare: band ? +((r(band).width * r(band).height) / (r(card).width * r(card).height) * 100).toFixed(1) : 0, textbox: pic && pic.dataset.textbox, textw: pic && +pic.dataset.textw, els: pic && +pic.dataset.els, kb: pic && +pic.dataset.kb };
  });
  result.card.main = await geo('#card');
  result.card.big = await geo('#variants .cell:nth-child(6)');
  result.card.n120 = await geo('#variants .cell:nth-child(5)');
  result.card.n8 = { textw: result.card.main.textw, textbox: result.card.main.textbox };
  await page.close();
  const f = path.join(out, 'ist/measures.json');
  if (existsSync(f)) {
    const m = JSON.parse(readFileSync(f, 'utf8'));
    for (const k of ['1920:much:todos:next', '1920:much:todos:open']) if (m[k]) result.ist.push({ card: k, size: m[k].card.w + '×' + m[k].card.h, slot: m[k].slot.w + '×' + m[k].slot.h, rows: m[k].content.w, slotShare: m[k].slotShare, emptyBelow: m[k].emptyBelow });
  }
}

// ---- 3. skies × theme: picture numbers and the contrast under the number block ----
for (const scheme of ['light', 'dark']) {
  const page = await open('p2-todos-card.html', 1920, scheme);
  const boxes = await page.evaluate((f) => {
    const pic = eval(f);
    document.documentElement.insertAdjacentHTML('beforeend', '<style>.bandNum { color: transparent !important; }</style>');
    return Array.from(document.querySelectorAll('#skies .cell, #card, #states .cell, #variants .cell')).filter((cell) => cell.querySelector('.bandNum')).map((cell) => {
      const num = cell.querySelector('.bandNum'), el = cell.querySelector('[data-up]');
      const box = (e) => { const rg = document.createRange(); rg.selectNodeContents(e); const b = rg.getBoundingClientRect(); return { x: Math.floor(b.left + scrollX), y: Math.floor(b.top + scrollY), w: Math.ceil(b.width), h: Math.ceil(b.height) }; };
      const row = cell.id || cell.parentNode.id; return { sky: (row === 'skies' ? '' : row + ': ') + cell.querySelector('.label').childNodes[0].textContent.trim(), ink: num.dataset.ink, num: box(num.querySelector('b')), cap: box(num.querySelector('span')), pic: pic(el) };
    });
  }, PIC.toString());
  const png = (await page.screenshot({ fullPage: true })).toString('base64');
  const r = await page.evaluate(async ({ png, boxes }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + png; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const lum = (p) => { const v = p.map((q) => { q /= 255; return q <= 0.03928 ? q / 12.92 : ((q + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
    const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
    const INK = { dark: [23, 31, 36], light: [255, 255, 255] };
    const sample = (b, ink) => { const d = x.getImageData(b.x, b.y, b.w, b.h).data, all = []; for (let i = 0; i < d.length; i += 4) all.push(cr(INK[ink], [d[i], d[i + 1], d[i + 2]])); all.sort((p, q) => p - q); return { min: +all[0].toFixed(2), p5: +all[Math.floor(all.length * 0.05)].toFixed(2) }; };
    return boxes.map((b) => ({ sky: b.sky, ink: b.ink, number: sample(b.num, b.ink), caption: sample(b.cap, b.ink), ...b.pic }));
  }, { png, boxes });
  r.forEach((v) => result.skies.push({ scheme, ...v }));
  await page.close();
}

// ---- 4. states of the card ----
{
  const page = await open('p2-todos-card.html', 1920);
  result.states = await page.$$eval('#card .cell, #card, #states .cell, #variants .cell, #tick .cell, #fallback .cell', (cells) => cells.filter((c) => c.classList.contains('cell')).map((c) => {
    const el = c.querySelector('[data-up]');
    return { cell: c.querySelector('.label').childNodes[0].textContent.trim(), row: c.closest('[id]') && (c.id || c.parentNode.id), card: Math.round(c.querySelector('.card').getBoundingClientRect().width) + '×' + Math.round(c.querySelector('.card').getBoundingClientRect().height),
      box: el ? el.dataset.box : '–', form: el ? el.dataset.form : '–', els: el ? +el.dataset.els : 0, kb: el ? +el.dataset.kb : 0, body: el ? el.dataset.body : '–', textbox: el ? el.dataset.textbox || '–' : '–' };
  }));
  await page.close();
}
await browser.close();
writeFileSync(path.join(out, 'measures.json'), JSON.stringify(result, null, 2));

// ---- print ----
const pad = (s, n) => String(s).padEnd(n);
console.log('\n1. Pictures (elements = Upright.count after the cull, markup KB)\n');
console.log(pad('picture', 52) + pad('page', 32) + pad('form', 9) + pad('box px', 10) + pad('els', 6) + 'KB');
for (const p of result.pictures) console.log(pad(p.label, 52) + pad(p.page, 32) + pad(p.form, 9) + pad(p.box, 10) + pad(p.els, 6) + p.kb.toFixed(1));
const M = result.card;
console.log('\n2. The card\n');
console.log(`main (780): card ${M.main.card}, band ${M.main.band} (${M.main.bandShare} %), list rows ${M.main.rows} px, text box ${M.main.textbox} (text ${M.main.textw} px wide), ${M.main.els} els, ${M.main.kb} KB`);
console.log(`big (1180): card ${M.big.card}, band ${M.big.band} (${M.big.bandShare} %), list rows ${M.big.rows} px, ${M.big.els} els, ${M.big.kb} KB`);
console.log(`done 120: text box ${M.n120.textbox} (text ${M.n120.textw} px wide) – done 8: ${M.n8.textbox} (${M.n8.textw} px)`);
for (const c of result.ist) console.log(`today ${c.card}: card ${c.size}, picture ${c.slot} (${c.slotShare} %), content ${c.rows} px wide, empty below ${c.emptyBelow} px`);
console.log('\n3. Card picture per sky × theme (contrast worst / 5 %; caption needs 4.5, number 3)\n');
console.log(pad('theme', 7) + pad('sky', 16) + pad('ink', 6) + pad('els', 5) + pad('KB', 6) + pad('body', 5) + pad('text box', 10) + pad('number', 14) + pad('caption', 14) + 'culled');
const fl = (v, m) => (v < m ? '!' : '') + v;
for (const s of result.skies) console.log(pad(s.scheme, 7) + pad(s.sky, 44) + pad(s.ink, 6) + pad(s.els, 5) + pad(s.kb.toFixed(1), 6) + pad(s.body, 5) + pad(s.textbox, 10) +
  pad(fl(s.number.min, 3) + ' / ' + s.number.p5, 14) + pad(fl(s.caption.min, 4.5) + ' / ' + s.caption.p5, 14) + s.culled);
console.log('\n4. States of the card (1920 light)\n');
for (const s of result.states) console.log(pad(s.row, 10) + pad(s.cell, 36) + pad(s.card, 11) + pad(s.form, 9) + pad(s.box, 10) + pad(s.els, 5) + pad(s.kb.toFixed(1), 6) + pad('body ' + s.body, 10) + 'text box ' + s.textbox);
