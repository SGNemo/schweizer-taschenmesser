/**
 * Measures the living-scenes mockups. Writes web/.screens/living-scenes/measure.json and measure.md (gitignored) and
 * prints the markdown. Run from any directory:  node docs/design/living-scenes/mockups/measure.mjs   (RUNS=5 default)
 *  1. Pictures: elements (Scene.count) and markup KB as drawn, and "in view": only the leaf shapes whose box meets the
 *     picture, their groups and the gradients/masks/clips they reference – an estimate of what a kit that skips the
 *     layers outside the crop would draw.
 *  2. First contentful paint (pictures are drawn before it, synchronously) at 4× CPU throttle, median of RUNS.
 *  3. The page tone: every ink that stands directly on the overview's page background per sky tone and step, the largest
 *     passing step, card against page; the plain cards against today's; the clock's text on its sky; every sign colour ≥ 3:1.
 *  4. Stimulus: the app's own `measurePage` (web/scripts/lib/stimulusBudget.ts, transpiled at run time, unchanged) on
 *     the overview's first viewport per variant; svg counts; share of the viewport covered by pictures.
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const web = path.join(here, '../../../../web');
const outDir = path.join(web, '.screens/living-scenes');
mkdirSync(outDir, { recursive: true });
const RUNS = +(process.env.RUNS || 5);
const ts = createRequire(path.join(web, 'package.json'))('typescript');
const src = readFileSync(path.join(web, 'scripts/lib/stimulusBudget.ts'), 'utf8');
const fn = src.slice(src.indexOf('export function measurePage()'), src.indexOf('/** The metric values a row gets'));
const measurePageJs = ts.transpile(fn.replace('export ', ''), { target: ts.ScriptTarget.ES2020 }).replace(/^"use strict";/, '').trim();
const url = (f, q = '') => pathToFileURL(path.join(here, f)).href + q;
const browser = await chromium.launch();
const result = { date: new Date().toISOString().slice(0, 10), pictures: [], paint: [], contrast: [], darkSteps: [], surfaces: [], signs: [], stimulus: [] };

/* in the page: drawn and in-view cost of the svg inside `el` */
const COST = `(el) => {
  const svg = el.querySelector('svg'), box = el.getBoundingClientRect(), TAGS = /^(path|rect|circle|ellipse|g|stop|linearGradient|radialGradient|mask)$/;
  const all = Array.from(svg.querySelectorAll('*')), drawn = all.filter((e) => TAGS.test(e.tagName)).length;
  const hidden = (e) => e.closest('defs, mask, clipPath, pattern, linearGradient, radialGradient');
  const leaves = all.filter((e) => /^(path|rect|circle|ellipse|line|polygon|polyline|use)$/.test(e.tagName) && !hidden(e)).filter((e) => {
    const r = e.getBoundingClientRect();
    return (r.width > 0 || r.height > 0) && r.right >= box.left && r.left <= box.right && r.bottom >= box.top && r.top <= box.bottom;
  });
  const keep = new Set(leaves);
  leaves.forEach((e) => { for (let p = e.parentElement; p && p !== svg; p = p.parentElement) keep.add(p); });
  const refs = new Set();
  const scan = (e) => ['fill', 'stroke', 'mask', 'clip-path', 'filter'].forEach((a) => { const m = /url\\(#([^)]+)\\)/.exec(e.getAttribute(a) || ''); if (m) { const d = svg.getElementById(m[1]); if (d && !refs.has(d)) { refs.add(d); d.querySelectorAll('*').forEach(scan); scan(d); const h = d.getAttribute('href') || d.getAttribute('xlink:href'); if (h) { const t = svg.getElementById(h.slice(1)); if (t) { refs.add(t); scan(t); } } } } });
  keep.forEach(scan);
  let n = 0, bytes = 0;
  keep.forEach((e) => { if (TAGS.test(e.tagName)) n++; bytes += e.tagName === 'g' ? e.outerHTML.length - e.innerHTML.length : e.outerHTML.length; });
  refs.forEach((d) => { n += [d, ...d.querySelectorAll('*')].filter((x) => TAGS.test(x.tagName)).length; bytes += d.outerHTML.length; });
  return { px: Math.round(box.width) + '×' + Math.round(box.height), els: drawn, kb: svg.outerHTML.length / 1024, inEls: n, inKb: bytes / 1024 };
}`;

// ---- 1. pictures ----
{
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  for (const [f, what, re] of [['p3-planner.html', 'way', /^(leer|wenig|normal|viel|besonders) · (breit|Streifen)$/], ['p2-habits.html', 'garden', /^(leer|normal|viel|besonders) · (breit|Streifen)$/],
    ['p3-todos.html', 'lake', /^(leer|normal|viel|besonders) · (breit|Streifen)$/], ['p3-extras.html', '', /^(alles gepackt|heute|3 kommen, 2 vorbei \(3 \/ 2\)|läuft, Cover violett) · (Tag|Nacht) · (breit|Streifen)$/]]) {
    await page.goto(url(f));
    const seen = new Set();
    for (const c of await page.$$('.cell')) {
      const label = await c.$eval('.label', (l) => l.childNodes[0].textContent).catch(() => '');
      const pic = await c.$('.card .pic');
      if (!pic || !re.test(label) || seen.has(label)) continue;
      seen.add(label);
      const card = await c.$eval('.card', (e) => e.dataset.card);
      result.pictures.push({ what: (what || { packing: 'camp', people: 'party', calToday: 'wire', music: 'music tile' }[card]) + ' · ' + label, ...(await pic.evaluate(eval(COST))) });
    }
  }
  for (const [w, h, name] of [[1920, 1080, 'overview'], [412, 915, 'overview 412']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.goto(url('p2-overview.html'));
    for (const [sel, n] of [['.ovHead .pano', 'panorama'], ['[data-card="today"] .pic', 'way'], ['[data-card="calToday"] .pic', 'wire'], ['[data-card="todos"] .pic', 'lake'], ['[data-card="habits"] .pic', 'garden'], ['[data-card="weather"] .pic', 'weather card'], ['[data-card="packing"] .pic', 'camp'], ['[data-card="clock"] .skyBg', 'clock tile']])
      result.pictures.push({ what: name + ' · ' + n, ...(await (await page.$(sel)).evaluate(eval(COST))) });
  }
  await page.close();
}
// ---- 2. first paint, 4× CPU ----
for (const [name, f, q] of [['overview · bilder=aus', 'p2-overview.html', '?bilder=aus'], ['overview · verspielt (day)', 'p2-overview.html', ''], ['overview · verspielt (night)', 'p2-overview.html', '?sky=night'], ['habits gallery', 'p2-habits.html', ''], ['todos gallery', 'p3-todos.html', ''], ['planner gallery', 'p3-planner.html', ''], ['clock gallery', 'p2-clock.html', ''], ['extras gallery', 'p3-extras.html', ''], ['overview · verspielt, no panorama', 'p2-overview.html', '?pano=0']])
  for (const [w, h] of [[1920, 1080], [412, 915]]) {
    const times = [];
    for (let i = 0; i < RUNS + 1; i++) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await page.goto(url(f, q), { waitUntil: 'load' });
      const fcp = await page.evaluate(() => new Promise((r) => { const e = performance.getEntriesByName('first-contentful-paint')[0]; if (e) r(e.startTime); else new PerformanceObserver((l) => r(l.getEntries()[0].startTime)).observe({ type: 'paint', buffered: true }); }));
      if (i) times.push(fcp);
      await ctx.close();
    }
    times.sort((a, b) => a - b);
    result.paint.push({ name, vp: w + '×' + h, fcp: times[Math.floor(times.length / 2)] });
  }
// ---- 3. contrast on the Tageston, dark step, meta ink, clock text on the sky, signs ----
const TONES = ['day', 'golden', 'dusk', 'night', 'overcast', 'rain', 'snow'];
const HELPERS = `
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
  const rgb = (c) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#000'; g.fillStyle = c; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const lum = (c) => { const v = c.map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const cr = (a, b) => { const A = lum(a), B = lum(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
  const hex = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
  const chroma = (c) => (Math.max(...c) - Math.min(...c)) / 255;
  const root = getComputedStyle(document.documentElement), V = (n) => rgb(root.getPropertyValue(n).trim());
  const INKS = { text: V('--text'), muted: V('--text-muted'), metaBase: V('--text-3-base'), meta: V('--text-3-on-tone'), accent: V('--accent'), danger: V('--danger') };
  const surface = (tone, step) => {
    const w = document.createElement('div'); w.dataset.sky = tone; if (step != null) w.style.setProperty('--tone', step + '%');
    w.innerHTML = '<section class="card"></section>'; document.body.appendChild(w);
    const bg = rgb(getComputedStyle(w.firstChild).backgroundColor); w.remove(); return bg;
  };`;
result.clock = []; result.pano = [];
for (const scheme of ['light', 'dark']) {
  const page = await browser.newPage({ colorScheme: scheme, viewport: { width: 1920, height: 1080 } });
  // the page tone (D): the strong sky behind white cards. Per step and sky tone: the page, today's inks and the two page inks on it,
  // card against page; the two page inks computed here (today's ink moved towards --text until 4.5:1 on the worst tone)
  await page.goto(url('p2-overview.html', '?pano=0'));
  await page.evaluate((v) => { window.__TONES = v.tones; window.__STEPS = v.steps; }, { tones: TONES, steps: scheme === 'light' ? [22] : [30, 45, 60, 100] });
  const r = await page.evaluate(`(() => { ${HELPERS}
    const pageEl = document.querySelector('.page'), def = parseFloat(root.getPropertyValue('--page-tone'));
    const set = (tone, n) => { document.body.dataset.sky = tone; document.documentElement.style.setProperty('--page-tone', n + '%'); return rgb(getComputedStyle(pageEl).backgroundColor); };
    const plain = V('--surface-raised'), mutedSky = V('--text-muted-on-sky'), metaSky = V('--text-3-on-sky'), steps = [];
    for (const n of window.__STEPS) for (const t of window.__TONES) { const bg = set(t, n);
      steps.push({ n, tone: t, toneColour: hex(rgb(getComputedStyle(document.body).getPropertyValue('--sky-tone').trim())), bg: hex(bg), chroma: +chroma(bg).toFixed(3), text: +cr(INKS.text, bg).toFixed(2), mutedToday: +cr(INKS.muted, bg).toFixed(2), metaToday: +cr(INKS.metaBase, bg).toFixed(2),
        mutedSky: +cr(mutedSky, bg).toFixed(2), metaSky: +cr(metaSky, bg).toFixed(2), cardVsPage: +cr(plain, bg).toFixed(3) }); }
    const bgs = window.__TONES.map((t) => set(t, def));
    const find = (base) => { for (let i = 0; i <= 100; i++) { const m = base.map((x, j) => Math.round(x * (1 - i / 100) + INKS.text[j] * i / 100)); const worst = Math.min(...bgs.map((b) => cr(m, b))); if (worst >= 4.5) return { percent: i, value: hex(m), worst: +worst.toFixed(2) }; } };
    const inks = { muted: { today: hex(INKS.muted), css: hex(mutedSky), computed: find(INKS.muted) }, meta: { today: hex(INKS.metaBase), css: hex(metaSky), computed: find(INKS.metaBase) } };
    // the elements on the page background, at the default step, worst tone
    const painted = (e) => { for (let p = e; p; p = p.parentElement) { const b = getComputedStyle(p).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return p; } return null; };
    const KINDS = [['greeting (h1; without the panorama)', '.ovHead h1'], ['date (without the panorama)', '.ovHead .date'], ['caps headings', '.eyebrow.secLabel'], ['link „Alle Termine“', '.allLink'], ['Cockpit (without the panorama)', '.ovTools .btn.quiet']];
    const elements = {};
    for (const t of window.__TONES) { set(t, def); KINDS.forEach(([name, sel]) => document.querySelectorAll(sel).forEach((e) => { const c = rgb(getComputedStyle(e).color), b = rgb(getComputedStyle(painted(e)).backgroundColor), v = +cr(c, b).toFixed(2), o = elements[name] || (elements[name] = { name, ink: hex(c), min: 99, at: '' }); if (v < o.min) { o.min = v; o.at = t; } })); }
    const card = document.querySelector('.card[data-card="planner"]');
    const tn = (v) => { document.body.dataset.tone = v; const bg = rgb(getComputedStyle(card).backgroundColor); return { bg: hex(bg), text: +cr(INKS.text, bg).toFixed(2), muted: +cr(INKS.muted, bg).toFixed(2), meta: +cr(rgb(getComputedStyle(card).getPropertyValue('--text-3').trim()), bg).toFixed(2) }; };
    set('day', def); const cards = { page: tn('page'), none: tn('0') }; document.body.dataset.tone = 'page';
    document.documentElement.style.removeProperty('--page-tone'); document.body.dataset.sky = 'day';
    return { steps, inks, elements: Object.values(elements), cards, def, base: { bg: hex(V('--bg')), text: +cr(INKS.text, V('--bg')).toFixed(2), muted: +cr(INKS.muted, V('--bg')).toFixed(2), meta: +cr(INKS.metaBase, V('--bg')).toFixed(2), cardVsPage: +cr(plain, V('--bg')).toFixed(3) } };
  })()`);
  result.pageTone = result.pageTone || {}; result.pageTone[scheme] = r;
  // greeting and date on the panorama: text hidden, the pixels under each text sampled, per sky (desktop 1600 × 240 and the phone crop)
  await page.goto(url('p3-panorama.html'));
  const heads = await page.evaluate(() => {
    document.documentElement.insertAdjacentHTML('beforeend', '<style>.ovHead.onPano h1, .ovHead.onPano .date { color: transparent !important; }</style>');
    return Array.from(document.querySelectorAll('.ovHead.onPano')).map((h) => {
      const box = (e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return { x: Math.floor(b.left), y: Math.floor(b.top + scrollY), w: Math.ceil(b.width), h: Math.ceil(b.height) }; };
      return { sky: h.closest('.cell').querySelector('.label').textContent, phone: !!h.closest('.phonePano'), ink: h.dataset.ink, h1: box(h.querySelector('h1')), date: box(h.querySelector('.date')) };
    });
  });
  const png0 = (await page.screenshot({ fullPage: true })).toString('base64');
  await page.evaluate((v) => { window.__HEADS = v.heads; window.__PNG = v.png; }, { heads, png: png0 });
  const hd = await page.evaluate(`(async () => { ${HELPERS}
    const img = new Image(); img.src = 'data:image/png;base64,' + window.__PNG; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const INK = { dark: [23, 31, 36], light: [236, 239, 241] };
    const sample = (b, ink) => { const d = x.getImageData(b.x, b.y, b.w, b.h).data, all = []; for (let i = 0; i < d.length; i += 4) all.push(cr(INK[ink], [d[i], d[i + 1], d[i + 2]])); all.sort((a, b) => a - b); return { min: +all[0].toFixed(2), p5: +all[Math.floor(all.length * 0.05)].toFixed(2) }; };
    return window.__HEADS.map((h) => ({ sky: h.sky, phone: h.phone, ink: h.ink, h1: sample(h.h1, h.ink), date: sample(h.date, h.ink) }));
  })()`);
  hd.forEach((x) => result.pano.push({ scheme, ...x }));
  // clock: the text on the sky. Text hidden, one screenshot, the pixels under each tile's text block sampled
  await page.goto(url('p2-clock.html'));
  const tiles = await page.evaluate(() => {
    document.documentElement.insertAdjacentHTML('beforeend', '<style>.kachel.sky > span { color: transparent !important; }</style>');
    return Array.from(document.querySelectorAll('.kachel.sky[data-hour]')).filter((k) => !k.closest('.calm')).map((k) => {
      const rs = Array.from(k.querySelectorAll('span')).map((s) => { const r = document.createRange(); r.selectNodeContents(s); return r.getBoundingClientRect(); });
      const x0 = Math.min(...rs.map((r) => r.left)), x1 = Math.max(...rs.map((r) => r.right)), y0 = Math.min(...rs.map((r) => r.top)), y1 = Math.max(...rs.map((r) => r.bottom));
      return { hour: +k.dataset.hour, ink: k.dataset.ink, w: Math.round(k.getBoundingClientRect().width), x: Math.floor(x0), y: Math.floor(y0 + scrollY), cw: Math.ceil(x1 - x0), ch: Math.ceil(y1 - y0) };
    });
  });
  const png = (await page.screenshot({ fullPage: true })).toString('base64');
  await page.evaluate((v) => { window.__TILES = v; }, tiles);
  const cl = await page.evaluate(`(async () => { ${HELPERS}
    const img = new Image(); img.src = 'data:image/png;base64,${png}'; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const INK = { dark: [23, 31, 36], light: [236, 239, 241] };
    return window.__TILES.map((t) => { const d = x.getImageData(t.x, t.y, t.cw, t.ch).data; let lo = [255, 255, 255], hi = [0, 0, 0], min = 99; const all = [];
      for (let i = 0; i < d.length; i += 4) { const p = [d[i], d[i + 1], d[i + 2]], v = cr(INK[t.ink], p); all.push(v); if (v < min) min = v; if (lum(p) < lum(lo)) lo = p; if (lum(p) > lum(hi)) hi = p; }
      all.sort((a, b) => a - b);
      return { ...t, min: +min.toFixed(2), p5: +all[Math.floor(all.length * 0.05)].toFixed(2), darkest: hex(lo), lightest: hex(hi) }; });
  })()`);
  const band = (h) => (h >= 21 || h < 6 ? 'night' : h < 8 ? 'morning' : h < 18 ? 'day' : 'evening');
  for (const b of ['night', 'morning', 'day', 'evening']) for (const [kind, f] of [['wide (≥ 300 px)', (t) => t.w >= 300], ['narrow (< 300 px)', (t) => t.w < 300]]) {
    const ts = cl.filter((t) => band(t.hour) === b && f(t)); if (!ts.length) continue;
    const worst = ts.reduce((a, c) => (c.min < a.min ? c : a));
    result.clock.push({ scheme, band: b, kind, tiles: ts.length, ink: [...new Set(ts.map((t) => t.ink))].join('/'), min: worst.min, p5: Math.min(...ts.map((t) => t.p5)), at: String(worst.hour).padStart(2, '0') + ':00', darkest: worst.darkest, lightest: worst.lightest });
  }
  // signs: the one drawn colour of each sign on the card, per sky tone; the worst tone is reported
  await page.goto(url('p2-overview.html', '?bilder=ruhig'));
  await page.evaluate((v) => { window.__TONES = v; }, TONES);
  const sg = await page.evaluate(`(() => { ${HELPERS}
    const out = {};
    for (const tone of window.__TONES) { document.body.dataset.sky = tone;
      document.querySelectorAll('.sign').forEach((s) => { const card = s.closest('.card'), bg = rgb(getComputedStyle(card).backgroundColor);
        s.querySelectorAll('path, rect, circle, ellipse, line').forEach((e) => { if (e.closest('clipPath')) return; const cs = getComputedStyle(e);
          [cs.fill, cs.stroke].forEach((c) => { if (!c || c === 'none') return; const v = rgb(c); if (hex(v) === hex(bg)) return; const k = cr(v, bg), o = out[s.dataset.sign] || (out[s.dataset.sign] = { sign: s.dataset.sign, hue: card.dataset.hue, min: 99, at: '' }); if (k < o.min) { o.min = +k.toFixed(2); o.at = tone; } }); }); });
    }
    return Object.values(out);
  })()`);
  sg.forEach((x) => result.signs.push({ scheme, ...x }));
  await page.close();
}
// ---- 4. stimulus ----
for (const [w, h] of [[1920, 1080], [412, 915]])
  for (const [variant, q] of [['aus', '?bilder=aus'], ['verspielt · day', ''], ['verspielt · night', '?sky=night'], ['verspielt · day, no panorama', '?pano=0'], ['ruhig · day', '?bilder=ruhig']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    await page.goto(url('p2-overview.html', q));
    const app = await page.evaluate(`(${measurePageJs})()`);
    const extra = await page.evaluate(() => {
      const vpA = innerWidth * innerHeight; let pic = 0;
      document.querySelectorAll('.pic, .skyBg, .pano').forEach((el) => { const r = el.getBoundingClientRect(); const x = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)), y = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)); pic += x * y; });
      let all = 0; document.querySelectorAll('.pic, .skyBg, .pano').forEach((el) => { const r = el.getBoundingClientRect(); all += r.width * r.height; });
      return { height: document.documentElement.scrollHeight, svgRoots: document.querySelectorAll('svg').length, svgElements: document.querySelectorAll('svg, svg *').length, picShare: pic / vpA, picPage: all / (innerWidth * document.documentElement.scrollHeight) };
    });
    result.stimulus.push({ vp: w + '×' + h, variant, ...extra, colouredText: app.colouredText, colouredSurfaces: app.colouredSurfaces, colouredAboveFold: app.colouredText + app.colouredSurfaces, borders: app.borders, shadows: app.shadows });
    await page.close();
  }
await browser.close();

// ---- report ----
const f1 = (v) => v.toFixed(1), f2 = (v) => v.toFixed(2), flag = (v, min) => (v < min ? `**${f2(v)}**` : f2(v)), sg = (v) => (v >= 0 ? '+' : '') + v;
let md = `# Living scenes – mockup measurement\n\n${result.date} · Chromium (playwright) · paint: 4× CPU, median of ${RUNS}\n\n`;
md += '## 1. Pictures\n\nCeilings (weather-scenes-2/A11Y.md §4): **≤ 220 elements** in the scene SVG, markup **≤ 64 KB** (round 2), first paint within one frame (phone profile, 4× CPU). "In view" = leaf shapes whose box meets the picture, their groups and the defs they reference.\n\n| Picture | Box px | Elements drawn | KB drawn | Elements in view | KB in view |\n| --- | --- | --- | --- | --- | --- |\n';
for (const p of result.pictures) md += `| ${p.what} | ${p.px} | ${p.els} | ${f1(p.kb)} | ${p.inEls} | ${f1(p.inKb)} |\n`;
md += '\n## 2. First contentful paint (4× CPU)\n\n| Page | Viewport | FCP ms |\n| --- | --- | --- |\n';
for (const p of result.paint) md += `| ${p.name} | ${p.vp} | ${f1(p.fcp)} |\n`;
md += '\n## 3. The page tone (D: the strong sky behind white cards, srgb; bold = under 4.5:1)\n\nOn the page stand --text (link „Alle Termine“; greeting and Cockpit when there is no panorama), the date in the new --text-muted-on-sky and the caps headings in the new --text-3-on-sky. Card vs page = the plain card surface against the page.\n';
for (const k of ['light', 'dark']) { const P = result.pageTone[k];
  md += `\n### ${k}: step ${P.def} % · without tone: page ${P.base.bg}, text ${f2(P.base.text)}, muted ${f2(P.base.muted)}, meta ${f2(P.base.meta)}, card vs page ${P.base.cardVsPage.toFixed(3)}\n\n| Step | Sky tone | Tone colour mixed in | Page | Chroma | text | date: today's ink | date: on-sky ink | caps: today's ink | caps: on-sky ink | Card vs page |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
  for (const x of P.steps) md += `| ${x.n} % | ${x.tone} | ${x.toneColour} | ${x.bg} | ${x.chroma.toFixed(3)} | ${flag(x.text, 4.5)} | ${flag(x.mutedToday, 4.5)} | ${flag(x.mutedSky, 4.5)} | ${flag(x.metaToday, 4.5)} | ${flag(x.metaSky, 4.5)} | ${x.cardVsPage.toFixed(3)} |\n`;
  md += `\n| Page ink | Today | In mock.css | Computed here at ${P.def} % (percent towards --text, worst contrast) |\n| --- | --- | --- | --- |\n| --text-muted-on-sky (date) | ${P.inks.muted.today} | ${P.inks.muted.css} | ${P.inks.muted.computed.value} (${P.inks.muted.computed.percent} %, ${f2(P.inks.muted.computed.worst)}:1) |\n| --text-3-on-sky (caps headings) | ${P.inks.meta.today} | ${P.inks.meta.css} | ${P.inks.meta.computed.value} (${P.inks.meta.computed.percent} %, ${f2(P.inks.meta.computed.worst)}:1) |\n`;
  md += `\n| Element on the page (at ${P.def} %) | Ink | Lowest contrast | On tone |\n| --- | --- | --- | --- |\n`;
  for (const e of P.elements) md += `| ${e.name} | ${e.ink} | ${flag(e.min, 4.5)} | ${e.at} |\n`;
  md += `\nCards (plain): ${JSON.stringify(P.cards.page) === JSON.stringify(P.cards.none) ? 'identical to today' : 'DIFFERENT from today'} (surface ${P.cards.page.bg}, text ${f2(P.cards.page.text)}, muted ${f2(P.cards.page.muted)}, meta ${f2(P.cards.page.meta)}).\n`;
}
md += '\n### Greeting and date on the panorama (pixels under the text, text hidden; the scene ink; bold = under 4.5:1)\n\n| Scheme | Sky | Size | Ink | Greeting: worst pixel | Greeting: 5 % under | Date: worst pixel | Date: 5 % under |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n';
for (const h of result.pano) md += `| ${h.scheme} | ${h.sky.replace(' · 1600 × 240', '')} | ${h.phone ? 'phone crop' : '1600 × 240'} | ${h.ink} | ${flag(h.h1.min, 4.5)} | ${flag(h.h1.p5, 4.5)} | ${flag(h.date.min, 4.5)} | ${flag(h.date.p5, 4.5)} |\n`;
md += '\n### Clock: the text on the sky (pixels under the text block, text hidden; lowest contrast of the scene ink; bold = under 4.5:1)\n\n| Scheme | Band | Tiles | Ink | Worst pixel | 5 % of pixels under | At | Darkest / lightest pixel there |\n| --- | --- | --- | --- | --- | --- | --- | --- |\n';
for (const c of result.clock) md += `| ${c.scheme} | ${c.band} · ${c.kind} | ${c.tiles} | ${c.ink} | ${flag(c.min, 4.5)} | ${flag(c.p5, 4.5)} | ${c.at} | ${c.darkest} / ${c.lightest} |\n`;
md += '\n### Signs: the drawn colour on the plain card (≥ 3:1; bold = under)\n\n| Scheme | Sign | Hue | Lowest | On tone |\n| --- | --- | --- | --- | --- |\n';
for (const s of result.signs) md += `| ${s.scheme} | ${s.sign} | ${s.hue} | ${flag(s.min, 3)} | ${s.at} |\n`;
md += '\n## 4. Stimulus (first viewport of the overview, light; the app\'s measurePage as is, Δ against `aus`)\n\n| Viewport | Variant | Page height px | svg roots | coloured text | coloured surfaces | coloured above fold | Δ | borders | shadows | pictures: share of first viewport | of the whole page |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n';
for (const s of result.stimulus) {
  const b = result.stimulus.find((x) => x.vp === s.vp && x.variant === 'aus');
  md += `| ${s.vp} | ${s.variant} | ${s.height} (${sg(s.height - b.height)}) | ${s.svgRoots} (${sg(s.svgRoots - b.svgRoots)}) | ${s.colouredText} | ${s.colouredSurfaces} | ${s.colouredAboveFold} | ${sg(s.colouredAboveFold - b.colouredAboveFold)} | ${s.borders} (${sg(s.borders - b.borders)}) | ${s.shadows} | ${(s.picShare * 100).toFixed(1)} % | ${(s.picPage * 100).toFixed(1)} % |\n`;
}
md += '\nThe page tone itself is not in these numbers: in the mock it sits on `main`, the element the app\'s check takes as its scope and does not count. On an element inside `main` it would add +1 coloured surface wherever its chroma is over 0.06 – in light at 22 %: ' +
  result.pageTone.light.steps.filter((x) => x.n === result.pageTone.light.def).map((x) => `${x.tone} ${x.chroma.toFixed(3)}${x.chroma > 0.06 ? ' (counts)' : ''}`).join(', ') + '.\n';
writeFileSync(path.join(outDir, 'measure.json'), JSON.stringify(result, null, 2));
writeFileSync(path.join(outDir, 'measure.md'), md);
console.log(md);
