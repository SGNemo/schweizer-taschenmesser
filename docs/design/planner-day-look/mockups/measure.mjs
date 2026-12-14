/**
 * Measures the planner-day-look mockups. Writes web/.screens/planner-day-look/measure.md and measure.json (gitignored)
 * and prints the markdown. Run from any directory:  node docs/design/planner-day-look/mockups/measure.mjs
 *  1. First view of the room (412×915, 1920×1080): rows of the day fully visible (next step + „Heute noch“), y of the
 *     next step, whether the „Routinen“ line is fully visible, what stands above (px per block). Today's app from the
 *     IST inventory (1 row at 412, 3 at 1920).
 *  2. Contrast (WCAG 2.x) of every text style on its effective surface, light and dark; non-text parts ≥ 3.
 *  3. Interactive elements smaller than 44×44 px.
 *  4. Stimulus: the app's own `measurePage` (web/scripts/lib/stimulusBudget.ts, transpiled at run time, unchanged) and
 *     the counts of e2e/screenshots/stimulus.spec.ts (buttons, links, icons, firstScreenActions, height).
 * Data is passed as page.evaluate arguments; the only injected script is the app's own measurePage source.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../../../../web');
const req = createRequire(path.join(web, 'package.json'));
const { chromium } = req('playwright');
const ts = req('typescript');
const outDir = path.join(web, '.screens/planner-day-look');
mkdirSync(outDir, { recursive: true });
const src = readFileSync(path.join(web, 'scripts/lib/stimulusBudget.ts'), 'utf8');
const fn = src.slice(src.indexOf('export function measurePage()'), src.indexOf('/** The metric values a row gets'));
const measurePageJs = ts.transpile(fn.replace('export ', ''), { target: ts.ScriptTarget.ES2020 }).replace(/^"use strict";/, '').trim() + '\nwindow.__measurePage = measurePage;';
const url = (q) => pathToFileURL(path.join(here, q.split('?')[0])).href + (q.includes('?') ? '?' + q.split('?')[1] : '');
const browser = await chromium.launch();
async function open(q, width, scheme = 'light') {
  const phone = width < 700;
  const ctx = await browser.newContext({ viewport: { width, height: phone ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  await page.goto(url(q));
  await page.evaluate(() => document.fonts.ready);
  page.ctx = ctx;
  return page;
}
const R = { firstView: [], contrast: [], nonText: [], small: [], stimulus: [] };

/* ---- 1. first view ---- */
const FV = [['viele', 'viele (Beispiel)'], ['elf', 'viele · 11 Zeilen'], ['eins', 'ein Ding'], ['termine', 'nur Termine und Routinen']];
for (const w of [412, 1920]) for (const [state, label] of FV) {
  const page = await open(`p-room.html?state=${state}`, w);
  const m = await page.evaluate(() => {
    const box = (e) => e && e.getBoundingClientRect();
    const bar = document.querySelector('.bottomBar'), field = document.querySelector('.fieldBar');
    const phone = innerWidth < 900;
    const fold = phone ? box(bar).top : Math.min(innerHeight, getComputedStyle(field).position === 'sticky' ? box(field).top : innerHeight);
    const full = (e) => { const r = box(e); return r.top >= 0 && r.bottom <= fold; };
    const hero = document.querySelector('#secNext + .card .heroRow') ? document.querySelector('#secNext + .card') : null;
    const rows = [...document.querySelectorAll('.list .row')];
    const disc = document.querySelector('#secRout');
    const blocks = [['top bar', phone ? '.phoneTop' : '.top'], ['page head', '.pageHead'], ['module pills', '.pills'], ['room bar', '.roomBar'], ['picture', '.room .pic'], ['hint', '.hint'],
      ['„Als Nächstes“ header + card', '#secNext'], ['„Heute noch“ header', '#secLater'], ['field (sticky)', '.fieldBar']]
      .map(([n, s]) => { let e = document.querySelector(s); if (!e) return null; if (s === '#secNext') e = e.closest('section'); const r = box(e); if (r.height < 1) return null; return [n, Math.round(r.top), Math.round(r.height)]; }).filter(Boolean);
    return { fold: Math.round(fold), heroY: hero ? Math.round(box(hero).top) : null, heroFull: hero ? full(hero) : false, rows: rows.length, rowsFull: rows.filter(full).length,
      routinesFull: disc ? full(disc.closest('.disc')) : false, routinesY: disc ? Math.round(box(disc).top) : null, blocks };
  });
  R.firstView.push({ w, state, label, ...m, dayRowsFull: (m.heroFull ? 1 : 0) + m.rowsFull });
  await page.ctx.close();
}

/* ---- 2. contrast ---- */
const TEXT = [
  // [label, page, selector, small text?]
  ['hero title (20/600)', 'p-room.html', '.heroTitle'], ['hero meta (14)', 'p-room.html', '.heroMeta'], ['row title (16/500)', 'p-room.html', '.list .rowTitle'], ['row meta (13)', 'p-room.html', '.list .rowMeta'],
  ['row minutes (15)', 'p-room.html', '.list .mins'], ['caps header (12/600)', 'p-room.html', '#secLater'], ['hint line, amber (14)', 'p-room.html', '.hint.warn .txt'], ['hint action (14/500)', 'p-room.html', '.hint .textBtn'],
  ['chip „Heute“ (13/600)', 'p-room.html', '.chip'], ['room date h2 (20/600)', 'p-room.html', '#roomDay'], ['fixed time (14, sunken)', 'p-room.html', '.fixedRow time'], ['fixed title (15, sunken)', 'p-room.html', '.fixedRow .t'],
  ['group state „3 offen · 1 erledigt“ (14)', 'p-room.html', '.discBtn span'], ['field note (13)', 'p-room.html', '.fieldRow .note'], ['primary button text', 'p-room.html', '.btn.primary'], ['„Mehr“ ghost', 'p-room.html', '.heroAct .btn.ghost'],
  ['habit meta „3 von 8 Gläser“ (13)', 'p-room.html?state=routinen', '.mRow .rowMeta'], ['done routine title (muted)', 'p-room.html?state=routinen', '.mRow.isDone .rowTitle'], ['chip „1 von 3“ (13)', 'p-room.html?state=routinen', '.mRow .chip'],
  ['Geschafft source word (13)', 'p-room.html?state=geschafft', '.dRow .src'], ['„Wieder öffnen“ (14/500)', 'p-room.html?state=geschafft', '.dRow .textBtn'],
  ['round time 12:40 (32/600)', 'p-room.html?state=runde', '.clock'], ['running line (14)', 'p-room.html?state=andere', '.hint.run .txt'], ['offer line routines (14)', 'p-room.html?state=angebot', '.offer p'],
  ['overview tile „4 Routinen“ (13)', 'p-overview.html', '.tile .r'], ['overview tile over (13/600 amber)', 'p-overview.html', '.tile .s.over'], ['pass offer line (14)', 'p-overview.html', '.offerLine p'],
  ['pass step „Schritt 1 von 3“ (14)', 'p-pass.html?step=1', '.passHead .step span'], ['pass question (22/600)', 'p-pass.html?step=1', '.passQ'], ['pass source + date (13)', 'p-pass.html?step=1', '.cRow .w'], ['pass legend (12/600)', 'p-pass.html?step=1', 'legend.caps'],
  ['pass footer ghost „Überspringen“', 'p-pass.html?step=1', '.passFoot .btn.ghost'], ['pass footer primary', 'p-pass.html?step=1', '.passFoot .btn.primary'], ['pass calm line P12 (14)', 'p-pass.html?step=2', '.calm'], ['„Schon auf heute“ time (14, sunken)', 'p-pass.html?step=2', '.already time'],
  ['pass step 3 „neu“ (13)', 'p-pass.html?step=3', '.pRow .new'], ['pass step 3 free time (13)', 'p-pass.html?step=3', '.dayCol h3 small'],
  ['close sheet title', 'p-close.html', '#closeT'], ['close sheet preview line (14)', 'p-close.html', '.preview'], ['close sheet „2 weitere“ (14)', 'p-close.html', '.doneList .more'],
  ['card „in 3 Std“ line', 'p-card.html', '.hcard .when'], ['card meta (14)', 'p-card.html', '.hcard .cmeta'], ['card foot (14)', 'p-card.html', '.hcard .cfoot span'],
];
const NON = [
  ['tick circle border', 'p-room.html', '.list .tick i', 'border'], ['glyph square border', 'p-room.html', '.glyph', 'border'], ['progress bar fill vs track', 'p-room.html?state=runde', '.progress i', 'fillOnParent'],
  ['progress bar fill vs card', 'p-room.html?state=runde', '.progress i', 'fill'], ['pass dot current (planner hue)', 'p-pass.html?step=2', '.dots i.cur', 'fill'], ['pass dot done (grey)', 'p-pass.html?step=2', '.dots i.past', 'fill'],
  ['pass dot coming (outline)', 'p-pass.html?step=2', '.dots i:not(.cur):not(.past)', 'border'], ['pass checkbox border', 'p-pass.html?step=1', '.cRow:not(.on) .box i', 'border'], ['„neu“ dot', 'p-pass.html?step=3', '.pRow .new i', 'fill'],
  ['radio border', 'p-close.html', '.radio:not(.on) .o i', 'border'], ['input field border', 'p-room.html', '.input', 'border'], ['picked tile outline', 'p-overview.html', '.tile.picked', 'outline'],
];
const helpers = () => {
  const P = (c) => { let m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c); if (m) return [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    m = /color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.]+))?\)/.exec(c); return m ? [m[1] * 255, m[2] * 255, m[3] * 255, m[4] === undefined ? 1 : +m[4]] : [0, 0, 0, 0]; };
  const over = (a, b) => [a[0] * a[3] + b[0] * (1 - a[3]), a[1] * a[3] + b[1] * (1 - a[3]), a[2] * a[3] + b[2] * (1 - a[3]), 1];
  const bgOf = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = P(getComputedStyle(e).backgroundColor); if (c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } }
    let c = P(getComputedStyle(document.body).backgroundColor); for (let i = stack.length - 1; i >= 0; i--) c = over(stack[i], c); return c; };
  const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  return { P, over, bgOf, cr };
};
const helpersSrc = `window.__H = (${helpers.toString()})();`;
for (const scheme of ['light', 'dark']) {
  const pages = {};
  const get = async (q) => { if (!pages[q]) { pages[q] = await open(q, 1920, scheme); await pages[q].addScriptTag({ content: helpersSrc }); } return pages[q]; };
  for (const [label, q, sel] of TEXT) {
    const page = await get(q);
    const r = await page.evaluate((sel) => { const H = window.__H, e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e), fg = H.P(s.color), bg = H.bgOf(e);
      return { ratio: H.cr(H.over(fg, bg), bg), size: parseFloat(s.fontSize), weight: +s.fontWeight }; }, sel);
    if (r) R.contrast.push({ scheme, label, ...r, need: r.size >= 24 || (r.size >= 18.66 && r.weight >= 700) ? 3 : 4.5 });
    else R.contrast.push({ scheme, label, missing: true });
  }
  for (const [label, q, sel, kind] of NON) {
    const page = await get(q);
    const r = await page.evaluate(({ sel, kind }) => { const H = window.__H, e = document.querySelector(sel); if (!e) return null; const s = getComputedStyle(e);
      const col = kind === 'border' ? s.borderTopColor : kind === 'outline' ? s.outlineColor : s.backgroundColor; const base = kind === 'fill' || kind === 'border' || kind === 'outline' ? H.bgOf(e.parentElement) : H.bgOf(e.parentElement);
      const behind = kind === 'fillOnParent' ? H.bgOf(e.parentElement) : kind === 'fill' ? H.bgOf(e.parentElement.parentElement) : base;
      return { ratio: H.cr(H.over(H.P(col), behind), behind) }; }, { sel, kind });
    R.nonText.push({ scheme, label, ratio: r ? r.ratio : null });
  }
  // the dimmed room behind the close sheet: a row title through the scrim (informative; the room is inert there)
  const pc = await get('p-close.html');
  const dim = await pc.evaluate(() => { const H = window.__H, e = document.querySelector('.list .rowTitle'), sc = H.P(getComputedStyle(document.querySelector('.scrim')).backgroundColor);
    const bg = H.bgOf(e), fg = H.over(H.P(getComputedStyle(e).color), bg); return H.cr(H.over(sc, fg), H.over(sc, bg)); });
  R.contrast.push({ scheme, label: 'dimmed room row title behind the close sheet (inert, informative)', ratio: dim, size: 16, weight: 500, need: 0 });
  for (const p of Object.values(pages)) await p.ctx.close();
}

/* ---- 3. target sizes ---- */
const TG = [['room viele', 'p-room.html?state=viele'], ['room routinen', 'p-room.html?state=routinen'], ['room geschafft', 'p-room.html?state=geschafft'], ['room runde', 'p-room.html?state=runde'], ['room fan', 'p-room.html?state=fan'],
  ['room angebot', 'p-room.html?state=angebot'], ['room späterer Tag', 'p-room.html?state=spaeter'], ['overview', 'p-overview.html'], ['pass 1', 'p-pass.html?step=1'], ['pass 2', 'p-pass.html?step=2'], ['pass 3', 'p-pass.html?step=3'], ['close', 'p-close.html'], ['card', 'p-card.html']];
for (const w of [1920, 412]) for (const [label, q] of TG) {
  const page = await open(q, w);
  const list = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const els = [...document.querySelectorAll('button, a, [role=button], input:not(.sr), select, summary, label.tick, label.cRow, label.radio')].filter(vis);
    return els.map((e) => { const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), name: (e.getAttribute('aria-label') || e.textContent || e.className).trim().replace(/\s+/g, ' ').slice(0, 40), inMain: !!e.closest('main, .scrim, .gal') }; })
      .filter((x) => x.w < 44 || x.h < 44);
  });
  if (list.length) R.small.push({ w, label, list });
  await page.ctx.close();
}

/* ---- 4. stimulus ---- */
const ST = [['room (sample day)', 'p-room.html?state=viele'], ['overview', 'p-overview.html'], ['room 11 rows', 'p-room.html?state=elf'], ['pass step 1', 'p-pass.html?step=1']];
for (const w of [1920, 412]) for (const [label, q] of ST) {
  const page = await open(q, w);
  await page.addScriptTag({ content: measurePageJs });
  const app = await page.evaluate(() => window.__measurePage());
  const m = await page.evaluate(() => {
    const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
    const q = (sel) => [...document.querySelectorAll(sel)].filter(vis);
    const inView = (e) => { const r = e.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
    const main = document.querySelector('main');
    return { height: Math.max(document.documentElement.scrollHeight, Math.round(main.getBoundingClientRect().top) + main.scrollHeight), buttons: q('button, [role=button]').length, links: q('a').length,
      icons: q('svg').length, firstScreenActions: q('button, a, [role=button]').filter(inView).length };
  });
  R.stimulus.push({ w, label, ...m, borders: app.borders, shadows: app.shadows, colouredAboveFold: app.colouredText + app.colouredSurfaces });
  await page.ctx.close();
}
await browser.close();

/* ---- report ---- */
const f = (x, d = 2) => (x == null ? '–' : x.toFixed(d));
let md = '# Planner day look – measurements\n\nDate: ' + new Date().toISOString().slice(0, 10) + '. Mock pages in `docs/design/planner-day-look/mockups/`, Chromium, deviceScaleFactor 1, 412 with isMobile.\n\n';
md += '## 1. First view of the room\n\n„Day rows fully visible“ = the next step (hero card) + „Heute noch“ rows wholly above the fold. Fold: 412 = top of the bottom bar (851); 1920 = top of the sticky field. Today\'s app (IST inventory, 2026-09-29 seed): **412: 1 row** (first thing at y 772), **1920: 3 rows** (first at y 746).\n\n| Viewport | State | Day rows fully visible | of | y next step | „Routinen“ line fully visible (y) | fold |\n| --- | --- | --- | --- | --- | --- | --- |\n';
for (const x of R.firstView) md += `| ${x.w} | ${x.label} | **${x.dayRowsFull}** | ${(x.heroY != null ? 1 : 0) + x.rows} | ${x.heroY ?? '– (no next step)'} | ${x.routinesFull ? 'yes' : 'no'} (${x.routinesY ?? '–'}) | ${x.fold} |\n`;
md += '\nWhat stands above the next step (sample day; top y · height px):\n\n';
for (const x of R.firstView.filter((x) => x.state === 'viele')) md += `- **${x.w}:** ` + x.blocks.map((b) => `${b[0]} ${b[1]} · ${b[2]}`).join('; ') + '\n';
md += '\n## 2. Contrast (WCAG 2.x)\n\nText needs 4.5 (3 for ≥ 24 px or ≥ 18.66 px bold). ⚠ = below.\n\n| Text style | light | dark | needs |\n| --- | --- | --- | --- |\n';
const labels = [...new Set(R.contrast.map((c) => c.label))];
for (const l of labels) { const a = R.contrast.find((c) => c.label === l && c.scheme === 'light'), b = R.contrast.find((c) => c.label === l && c.scheme === 'dark');
  const cell = (c) => (!c || c.missing ? 'missing' : f(c.ratio) + (c.need && c.ratio < c.need ? ' ⚠' : '')); md += `| ${l} | ${cell(a)} | ${cell(b)} | ${a && a.need ? a.need : 'info'} |\n`; }
md += '\nNon-text (needs 3):\n\n| Part | light | dark |\n| --- | --- | --- |\n';
for (const l of [...new Set(R.nonText.map((c) => c.label))]) { const a = R.nonText.find((c) => c.label === l && c.scheme === 'light'), b = R.nonText.find((c) => c.label === l && c.scheme === 'dark');
  const cell = (c) => (c && c.ratio != null ? f(c.ratio) + (c.ratio < 3 ? ' ⚠' : '') : '–'); md += `| ${l} | ${cell(a)} | ${cell(b)} |\n`; }
md += '\n## 3. Interactive elements smaller than 44 × 44 px\n\n';
if (!R.small.length) md += 'None.\n';
for (const s of R.small) md += `- **${s.w} · ${s.label}:** ` + s.list.map((x) => `${x.name || '?'} (${x.w}×${x.h}${x.inMain ? '' : ', shell'})`).join('; ') + '\n';
md += '\n## 4. Stimulus (app\'s measurePage + the counts of stimulus.spec.ts)\n\nToday\'s budget: `d1920--planner` 1093 / 66 / 19 / 75 / 79 / 0 / 0 / 6, `p412--planner` 2088 / 29 / 14 / 36 / 38 / 0 / 0 / 6 (height / buttons / links / icons / firstScreenActions / borders / shadows / colouredAboveFold). The mock shell is drawn, not the app\'s: shell counts are close, not equal.\n\n| Viewport | Page | height | buttons | links | icons | firstScreenActions | borders | shadows | colouredAboveFold |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n';
md += '| 1920 | **today\'s planner (budget)** | 1093 | 66 | 19 | 75 | 79 | 0 | 0 | 6 |\n| 412 | **today\'s planner (budget)** | 2088 | 29 | 14 | 36 | 38 | 0 | 0 | 6 |\n';
for (const s of R.stimulus) md += `| ${s.w} | ${s.label} | ${s.height} | ${s.buttons} | ${s.links} | ${s.icons} | ${s.firstScreenActions} | ${s.borders} | ${s.shadows} | ${s.colouredAboveFold} |\n`;
writeFileSync(path.join(outDir, 'measure.md'), md);
writeFileSync(path.join(outDir, 'measure.json'), JSON.stringify(R, null, 1));
console.log(md);
