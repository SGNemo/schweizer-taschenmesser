/**
 * Renders the finance-saving mockups into web/.screens/finance-saving/ (gitignored; pictures go into the PR text, never
 * into the repo). From the repo root:
 *   node docs/design/finance-saving/mockups/render.mjs            (every page at 1920/412, light/dark, full page PNG)
 *   ONLY=card,check node docs/design/finance-saving/mockups/render.mjs
 *   PR=1 node …/render.mjs   also the labelled JPEG sheets into web/.screens/finance-saving/pr/ (each ≤ 400 KB)
 * Chromium: /opt/pw-browsers/chromium (web/'s pre-installed playwright finds it; never `playwright install`).
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const { chromium } = createRequire(path.join(here, '../../../../web/package.json'))('playwright');
const out = path.join(here, '../../../../web/.screens/finance-saving');
mkdirSync(out, { recursive: true });
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const PAGES = { card: 'p2-card.html', check: 'p2-check.html', wait: 'p2-wait.html', save: 'p2-save.html', formula: 'p2-formula.html', intake: 'p2-intake.html',
  'card-states': 'p3-card-states.html', 'check-states': 'p3-check-states.html', 'save-states': 'p3-save-states.html', 'import-states': 'p3-import-states.html',
  'notes-states': 'p3-notes-states.html', 'finance-page': 'p3-finance-page.html' };
const VIEWS = [[1920, 'light'], [1920, 'dark'], [412, 'light'], [412, 'dark']];

const browser = await chromium.launch();
async function open(file, width, scheme) {
  const page = await browser.newPage({ viewport: { width, height: width < 700 ? 915 : 1080 }, colorScheme: scheme, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => console.log('ERR', file, e.message));
  await page.goto(pathToFileURL(path.join(here, file)).href);
  await page.evaluate(() => document.fonts.ready);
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
  await page.goto(pathToFileURL(path.join(here, 'p2-card.html')).href); // a mock page: the labels use its font
  const data = await page.evaluate(async (rows) => {
    await document.fonts.ready;
    const load = (b) => { const i = new Image(); i.src = 'data:image/png;base64,' + b; return i.decode().then(() => i); };
    const R = await Promise.all(rows.map((r) => Promise.all(r.map(([l, b]) => load(b).then((i) => [l, i]))))), gap = 24, lab = 40;
    const W = Math.max(...R.map((r) => r.reduce((s, [, i]) => s + i.width, 0) + gap * (r.length - 1))) + 2 * gap;
    const H = R.reduce((s, r) => s + Math.max(...r.map(([, i]) => i.height)) + lab + gap, gap);
    for (let k = Math.min(1, 2600 / W), q = 0.8; ; k *= 0.95) {
      const c = document.createElement('canvas'); c.width = Math.round(W * k); c.height = Math.round(H * k);
      const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
      let y = gap;
      for (const r of R) { let x = gap;
        for (const [l, i] of r) { g.fillStyle = '#171f24'; g.font = '600 ' + Math.round(22 * k) + 'px Inter, sans-serif'; g.fillText(l, x * k, (y + 28) * k); g.drawImage(i, x * k, (y + lab) * k, i.width * k, i.height * k); x += i.width + gap; }
        y += Math.max(...r.map(([, i]) => i.height)) + lab + gap; }
      for (const qq of [q, 0.7, 0.6]) { // lower the quality a little before shrinking the picture
        const url = c.toDataURL('image/jpeg', qq);
        if (url.length * 0.75 <= 400 * 1024 || k < 0.3) return { b64: url.slice(url.indexOf(',') + 1), k, q: qq, w: c.width, h: c.height };
      }
    }
  }, rows.map((r) => r.map(([l, b]) => [l, b.toString('base64')])));
  await page.close();
  const file = path.join(out, 'pr', name + '.jpg'), buf = Buffer.from(data.b64, 'base64');
  writeFileSync(file, buf);
  console.log(path.relative(process.cwd(), file), Math.round(buf.length / 1024) + ' KB', data.w + '×' + data.h, 'scale ' + data.k.toFixed(2), 'q ' + data.q);
}
if (process.env.PR && (!only || only.some((n) => !n.includes('-')))) {
  mkdirSync(path.join(out, 'pr'), { recursive: true });
  const C = 'p2-card.html';
  const A = [['normal', 'normal'], ['erfasst', 'nach dem Erfassen'], ['ohneWort', 'erfasst ohne Wort'], ['aus', 'Werte ausgeblendet'], ['leer', 'leer'], ['alles', 'heute alles ausgegeben'], ['gehalt', 'Gehalt noch nicht gebucht']];
  const B = [['normal', 'normal'], ['erfasst', 'nach dem Erfassen'], ['aus', 'Werte ausgeblendet']];
  for (const [d, st] of [['A', A], ['B', B]]) {
    const ids = st.map(([s]) => `${d}-${s}`), lab = (sch) => st.map(([, l]) => `${d} · ${l} · 412 ${sch}`);
    const wl = await shots(C, 1920, 'light', d === 'A' ? [ids[0], ids[1], 'A-reihenfolge', 'A-gehalt'] : [ids[0], ids[1]]), wd = await shots(C, 1920, 'dark', [ids[0]]);
    const pl = await shots(C, 412, 'light', ids), pd = await shots(C, 412, 'dark', ids);
    const zip = (labels, bufs) => bufs.map((b, i) => [labels[i], b]);
    const rows4 = (r) => r.length > 6 ? [r.slice(0, 4), r.slice(4)] : [r]; // 7 phone shots in one row would shrink the sheet
    await compose(`card-${d}`, [[[`${d} · normal · 1920 hell`, wl[0]]], [[`${d} · nach dem Erfassen · 1920 hell`, wl[1]]], [[`${d} · normal · 1920 dunkel`, wd[0]]], ...(wl[2] ? [[[`${d} · Reihenfolge · 1920 hell`, wl[2]]], [[`${d} · Gehalt noch nicht gebucht · 1920 hell`, wl[3]]]] : []), ...rows4(zip(lab('hell'), pl)), ...rows4(zip(lab('dunkel'), pd))]);
  }
  const [a] = await shots(C, 412, 'light', ['A-normal']), [b] = await shots(C, 412, 'light', ['B-normal']);
  await compose('card-AB-412', [[['A · Eine Zahl, ein Feld', a], ['B · Umschläge', b]]]);
  const V = ['geht', 'woche', 'mehr'], VL = ['1 · geht', '2 · die Woche trägt es', '3 · mehr als frei ist'];
  const ck = (w, s) => shots('p2-check.html', w, s, V);
  const [cl, cd, ml, md] = [await ck(1920, 'light'), await ck(1920, 'dark'), await ck(412, 'light'), await ck(412, 'dark')];
  await compose('check', [cl.map((b, i) => [VL[i] + ' · 1920 hell', b]), cd.map((b, i) => [VL[i] + ' · 1920 dunkel', b]),
    [...ml.map((b, i) => [VL[i] + ' · 412 hell', b]), ...md.map((b, i) => [VL[i] + ' · 412 dunkel', b])]]);
  const one = async (file, id) => Promise.all(VIEWS.map(([w, s]) => shots(file, w, s, [id]).then((x) => x[0])));
  const L = ['1920 hell', '1920 dunkel', '412 hell', '412 dunkel'];
  for (const [name, file, id] of [['wait', 'p2-wait.html', 'page'], ['save', 'p2-save.html', 'page'], ['formula', 'p2-formula.html', 'sheet'], ['intake', 'p2-intake.html', 'page']]) {
    const s = await one(file, id);
    await compose(name, name === 'formula' ? [s.map((b, i) => [L[i], b])] : [[[L[0], s[0]], [L[1], s[1]]], [[L[2], s[2]], [L[3], s[3]]]]);
  }
}
/* ---- phase-3 sheets: every page at 1920 and 412, light and dark ---- */
if (process.env.PR) {
  mkdirSync(path.join(out, 'pr'), { recursive: true });
  const L = { light: 'hell', dark: 'dunkel' };
  const want = (n) => !only || only.includes(n);
  // ids: [[id, label]]; per view: which ids, how many shots per row
  async function sheet(name, file, ids, plan) {
    if (!want(name)) return;
    const rows = [];
    for (const [w, sch, pick, per] of plan) {
      const use = ids.filter(([id]) => pick === 'all' || pick.includes(id));
      const bufs = await shots(file, w, sch, use.map(([id]) => id));
      const cells = bufs.map((b, i) => [`${use[i][1]} · ${w} ${L[sch]}`, b]);
      for (let k = 0; k < cells.length; k += per) rows.push(cells.slice(k, k + per));
    }
    await compose(name, rows);
  }
  const CS = [['C-leer', 'leer'], ['C-wenig', 'wenig'], ['C-viel', 'viel (l)'], ['C-ueber', 'über Budget'], ['C-null', 'unter null'], ['C-s', 'Größe s'],
    ['C-vorschlag', 'mit Vorschlag'], ['C-zahlungen', 'mit Zahlungs-Vorschlägen'], ['C-fehler', 'Fehleingabe']];
  await sheet('card-states', 'p3-card-states.html', CS, [[1920, 'light', ['C-viel'], 1], [1920, 'dark', ['C-viel'], 1], [412, 'light', 'all', 5], [412, 'dark', 'all', 5]]);
  const CK = [['traegt', 'Woche trägt es nicht'], ['wartet', 'wartet'], ['aus', 'Werte ausgeblendet'], ['ohneListe', 'ohne Merkliste'], ['toast', 'Toast']];
  const ck4 = ['traegt', 'wartet', 'aus', 'ohneListe'];
  await sheet('check-states', 'p3-check-states.html', CK, [[1920, 'light', ck4, 4], [1920, 'light', ['toast'], 1], [412, 'light', 'all', 5], [412, 'dark', 'all', 5]]);
  const SV = [['ask', 'Wo liegt das Geld?'], ['deposit', 'Etwas dazulegen'], ['taken', 'nach Entnahme'], ['reached', 'erreicht'], ['many', 'viele Ziele'], ['hidden', 'ausgeblendet']];
  await sheet('save-states', 'p3-save-states.html', SV, [[1920, 'light', ['ask', 'taken', 'reached'], 3], [1920, 'light', ['deposit', 'hidden'], 2], [1920, 'light', ['many'], 1], [1920, 'dark', ['many'], 1],
    [412, 'light', ['ask', 'deposit', 'taken', 'reached', 'hidden'], 5], [412, 'dark', ['ask', 'deposit', 'taken', 'reached', 'hidden'], 5]]);
  const IM = [['konto', 'Auf welches Konto?'], ['konto4', 'vier Konten'], ['normal', 'erkannt'], ['geloescht', 'mit gelöschter'], ['gehalt', 'Gehalt gefunden'], ['fremd', 'unbekannt'], ['gross', 'zu groß'], ['zeilen', 'zu viele Zeilen'], ['doppelt', 'schon eingelesen'], ['fertig', 'übernommen'],
    ['preview', 'Ansehen'], ['drop', 'Datei ablegen'], ['folder', 'Ordner']];
  const im1 = ['konto4', 'normal', 'geloescht', 'gehalt', 'fremd', 'gross', 'zeilen', 'doppelt', 'fertig', 'folder'], imP = ['konto', 'konto4', 'normal', 'geloescht', 'gehalt', 'fremd', 'gross', 'zeilen', 'doppelt', 'fertig', 'preview', 'folder'];
  await sheet('import-states', 'p3-import-states.html', IM, [[1920, 'light', ['konto', 'preview'], 2], [1920, 'light', im1, 3], [1920, 'light', ['drop'], 1], [1920, 'dark', ['drop'], 1],
    [412, 'light', imP, 4], [412, 'dark', imP, 4]]);
  const NO = [['step1', '1'], ['step2', '2'], ['step3', '3'], ['step4', '4'], ['suggest', 'Vorschläge'], ['hidden', 'ausgeblendet'], ['rows', 'Einstellung'], ['switchedOff', 'ausgeschaltet']];
  await sheet('notes-states', 'p3-notes-states.html', NO, [[1920, 'light', ['step1', 'step2', 'step3', 'step4'], 4], [1920, 'light', ['suggest', 'rows', 'switchedOff'], 3],
    [412, 'light', 'all', 7], [412, 'dark', 'all', 7]]);
  const FP = [['normal', 'Monat · normal'], ['leer', 'Monat · leer'], ['wenig', 'Monat · wenig'], ['viel', 'Monat · viel'], ['ueber', 'Monat · über Budget'],
    ['buchungen', 'Buchungen'], ['konten', 'Konten'], ['editor', 'Konto bearbeiten']];
  await sheet('finance-page', 'p3-finance-page.html', FP, [[1920, 'light', ['normal'], 1], [1920, 'dark', ['normal'], 1], [1920, 'light', ['buchungen', 'konten'], 2]]);
  await sheet('finance-page-412', 'p3-finance-page.html', FP, [[412, 'light', 'all', 8], [412, 'dark', 'all', 8]]);
}
await browser.close();
