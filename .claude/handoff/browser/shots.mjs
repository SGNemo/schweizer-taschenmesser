import { chromium } from '/home/user/schweizer-taschenmesser/web/node_modules/playwright/index.mjs';
const BASE = 'http://localhost:4180';
const OUT = process.env.OUT ?? '/tmp/claude-0/s/129130003531/scratchpad/after/';
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const DSF = Number(process.env.DSF ?? 1);
const MARKS = ['Nachrichten', 'Wetter', 'Bahn-Fahrplan', 'Rezepte', 'Bibliothek', 'Stadtplan', 'Wörterbuch', 'Bank'];
const HIST = ['Startseite', 'Wetter heute', 'Fahrplan Bern–Zürich', 'Pasta-Rezept', 'Öffnungszeiten', 'Ausleihe verlängern', 'Karte Altstadt', 'Übersetzung', 'Kontoauszug-Hilfe', 'Konzertkalender', 'Gartenblog', 'Kinoprogramm', 'Velotouren', 'Schwimmbad', 'Leserbriefe'];

async function seed(page, withData, previews = false) {
  await page.evaluate(({ withData, MARKS, HIST, previews }) => new Promise((res, rej) => {
    const o = indexedDB.open('taschenmesser');
    o.onsuccess = () => {
      const db = o.result;
      const tx = db.transaction(['_modules', 'browser_history', 'browser_bookmark', 'browser_preview', '_settings'], 'readwrite');
      const env = (at) => ({ createdAt: at, updatedAt: at, deviceId: 'shot', deletedAt: null, _f: {} });
      tx.objectStore('_modules').put({ id: 'browser', enabled: true, dataPolicy: null, ...env(1) });
      if (withData) {
        const base = Date.now() - 3600_000;
        MARKS.forEach((t, i) => tx.objectStore('browser_bookmark').put({ id: crypto.randomUUID(), title: t, url: `https://${['news','wetter','bahn','rezepte','bibliothek','stadtplan','woerterbuch','bank'][i]}.example.org/`, ...env(base + i) }));
        HIST.forEach((t, i) => tx.objectStore('browser_history').put({ id: crypto.randomUUID(), title: t, url: `https://site${i}.example.org/seite/${i}`, ...env(base + i * 60000) }));
      }
      if (previews) {
        tx.objectStore('_settings').put({ id: 'module.browser', tabPreview: true, ...env(1) });
        // Small generated pictures (no network): a sky, a hill and a sun in a few palettes.
        const pal = [['#7fb3d5', '#2e86c1', '#f4d03f'], ['#f5b7b1', '#c0392b', '#fdfefe'], ['#a9dfbf', '#1e8449', '#f9e79f'], ['#d7bde2', '#6c3483', '#fad7a0'], ['#aed6f1', '#1b4f72', '#f0b27a']];
        const urls = ['https://news.example.org/', 'https://wetter.example.org/', 'https://rezepte.example.org/', 'https://stadtplan.example.org/', 'https://site14.example.org/seite/14', 'https://site12.example.org/seite/12'];
        urls.forEach((url, i) => {
          const [sky, hill, sun] = pal[i % pal.length];
          const c = document.createElement('canvas'); c.width = 320; c.height = 200;
          const g = c.getContext('2d');
          const grad = g.createLinearGradient(0, 0, 0, 200); grad.addColorStop(0, sky); grad.addColorStop(1, '#ffffff');
          g.fillStyle = grad; g.fillRect(0, 0, 320, 200);
          g.fillStyle = sun; g.beginPath(); g.arc(70 + i * 30, 60, 26, 0, Math.PI * 2); g.fill();
          g.fillStyle = hill; g.beginPath(); g.moveTo(0, 200); g.quadraticCurveTo(120, 90 + i * 8, 320, 150); g.lineTo(320, 200); g.fill();
          tx.objectStore('browser_preview').put({ id: 'p' + i, url, image: c.toDataURL('image/webp', 0.7), ...env(Date.now() - i) });
        });
      }
      tx.oncomplete = () => { db.close(); res(); };
      tx.onerror = () => rej(tx.error);
    };
    o.onerror = () => rej(o.error);
  }), { withData, MARKS, HIST, previews });
}

async function ctxFor(browser, kind, viewport, withData, scheme = 'light', previews = false) {
  const ctx = await browser.newContext({ baseURL: BASE, viewport, deviceScaleFactor: DSF, locale: 'de-DE', colorScheme: scheme, serviceWorkers: 'block', isMobile: kind === 'android', hasTouch: kind === 'android' });
  await ctx.addInitScript((k) => localStorage.setItem('__tmPlatformKind', k), kind);
  // Realistic page titles: the e2e stand-in names every page "Testseite <host>"; the script swaps that for a title per host.
  await ctx.route(/\/assets\/web-.*\.js$/, async (route) => {
    const res = await route.fetch();
    const body = (await res.text()).replace(/`Testseite \$\{new URL\((\w+)\)\.host\}`/, (m, v) => `(globalThis.__shotTitles?.[new URL(${v}).host] ?? ${m})`);
    await route.fulfill({ response: res, body });
  });
  await ctx.addInitScript((t) => { globalThis.__shotTitles = t; }, TITLES);
  const page = await ctx.newPage();
  await page.goto('/');
  await page.locator('main h1').first().waitFor();
  await seed(page, withData, previews);
  await page.goto('/browser');
  await page.getByLabel('Adresse oder Suchbegriff').waitFor();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  return { ctx, page };
}
const snap = async (page, name) => { await page.waitForTimeout(600); await page.screenshot({ path: OUT + name }); console.log('wrote', name); };
const want = (name) => !ONLY || ONLY.test(name);

async function openTabs(page, n, loadingAt = -1) {
  const hosts = ['news', 'wetter', 'bahn', 'rezepte', 'bibliothek', 'stadtplan', 'woerterbuch', 'bank'];
  for (let i = 0; i < n; i++) {
    if (i > 0) await page.getByRole('button', { name: 'Neuer Tab', exact: true }).click();
    const a = page.getByLabel('Adresse oder Suchbegriff');
    const url = i === loadingAt ? `https://${hosts[i]}.example.org/hang-test` : `https://${hosts[i]}.example.org/`;
    await a.fill(url);
    await a.press('Enter');
    if (i !== loadingAt) await page.getByRole('button', { name: TITLES[`${hosts[i]}.example.org`], exact: true }).waitFor();
    else await page.waitForTimeout(300);
  }
}
const TITLES = {
  'news.example.org': 'Tagesschau – Nachrichten',
  'wetter.example.org': 'Wetter Bern: 7 Tage',
  'bahn.example.org': 'Fahrplan Bern–Zürich',
  'rezepte.example.org': 'Risotto mit Kürbis',
  'bibliothek.example.org': 'Stadtbibliothek – Konto',
  'stadtplan.example.org': 'Stadtplan Altstadt',
  'woerterbuch.example.org': 'Wörterbuch Deutsch–Englisch',
  'bank.example.org': 'E-Banking Login',
};
const more = (page) => page.locator('main').getByRole('button', { name: 'Mehr', exact: true });

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const D = { width: 1280, height: 800 };
const A = { width: 390, height: 844 };
const box = async (loc) => (await loc.count()) ? loc.first().boundingBox() : null;
async function probe(page, label) {
  const recentHead = await box(page.getByRole('heading', { name: 'Zuletzt besucht' }));
  const recentTile = await box(page.getByRole('list', { name: 'Zuletzt besucht' }).getByRole('button'));
  const markTile = await box(page.getByRole('list', { name: 'Lesezeichen' }).getByRole('button'));
  const vh = page.viewportSize().height;
  console.log(label, JSON.stringify({ vh, recentHead, recentTileBottom: recentTile && recentTile.y + recentTile.height, markTileTop: markTile?.y }));
}
let ctx, page;
if (want('d-start.png')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', D, true));
  await probe(page, 'desktop');
  await snap(page, 'd-start.png');
  await openTabs(page, 5, 4);
  await snap(page, 'd-page.png');
  await page.getByRole('button', { name: TITLES['wetter.example.org'], exact: true }).click();
  await more(page).click();
  await snap(page, 'd-menu.png');
  await page.getByRole('button', { name: 'Lesezeichen', exact: true }).click();
  await snap(page, 'd-bookmarks.png');
  await page.getByRole('button', { name: 'Zurück zum Menü' }).click();
  await page.getByRole('button', { name: 'Verlauf', exact: true }).click();
  await snap(page, 'd-history.png');
  await page.getByRole('button', { name: 'Zurück zum Menü' }).click();
  await page.getByRole('button', { name: /^Blocker/ }).click();
  await snap(page, 'd-blocker.png');
  await page.getByRole('button', { name: 'Zurück zum Menü' }).click();
  await page.getByRole('button', { name: 'Alle Tabs anzeigen' }).click();
  await snap(page, 'd-tabs.png');
  await page.getByTestId('tab-card').first().getByRole('button').first().click();
  await page.setViewportSize({ width: 720, height: 800 });
  await snap(page, 'd-narrow.png');
  await more(page).click();
  await snap(page, 'd-narrow-menu.png');
  await ctx.close();
}
if (want('d-8tabs')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', D, true));
  await openTabs(page, 8);
  await snap(page, 'd-8tabs.png');
  // hover an inactive tab: its × shows over the end of the title
  await page.getByRole('button', { name: TITLES['bahn.example.org'], exact: true }).hover();
  await snap(page, 'd-8tabs-hover.png');
  await page.setViewportSize({ width: 720, height: 800 });
  await page.getByRole('button', { name: TITLES['news.example.org'], exact: true }).click();
  await ctx.close();
}
if (want('d-5tabs-720')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', { width: 720, height: 800 }, true));
  await openTabs(page, 5);
  await snap(page, 'd-5tabs-720.png');
  await ctx.close();
}
if (want('d-start-empty')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', D, false));
  await snap(page, 'd-start-empty.png');
  await ctx.close();
}
if (want('d-start-dark')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', D, true, 'dark'));
  await snap(page, 'd-start-dark.png');
  await ctx.close();
}
if (want('d-start-previews')) {
  ({ ctx, page } = await ctxFor(browser, 'desktop', D, true, 'light', true));
  await snap(page, 'd-start-previews.png');
  await ctx.close();
}
if (want('a-start.png')) {
  ({ ctx, page } = await ctxFor(browser, 'android', A, true));
  await probe(page, 'android');
  {
    const a = page.getByLabel('Adresse oder Suchbegriff');
    await a.fill('news.example.org');
    await a.press('Enter');
  }
  await snap(page, 'a-start.png');
  await page.getByRole('button', { name: 'Lesezeichen verwalten' }).click();
  await snap(page, 'a-manage.png');
  await ctx.close();
}
if (want('a-start-empty')) {
  ({ ctx, page } = await ctxFor(browser, 'android', A, false));
  await snap(page, 'a-start-empty.png');
  await ctx.close();
}
if (want('a-start-previews')) {
  ({ ctx, page } = await ctxFor(browser, 'android', A, true, 'light', true));
  await snap(page, 'a-start-previews.png');
  await ctx.close();
}
await browser.close();
