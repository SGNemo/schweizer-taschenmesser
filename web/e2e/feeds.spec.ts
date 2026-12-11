import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enable } from './helpers';
import { NOW, SYNC, mockSyncServer } from './fixtures/feedsHeadlines';

test('Feeds: hinzufügen, gruppieren, doppelte erkennen, bearbeiten, entfernen', async ({
  page,
}) => {
  await enable(page, 'feeds');
  await page.goto('/feeds');
  await page
    .getByRole('button', { name: /Feed (hinzufügen|eintragen)/ })
    .first()
    .click();

  // The add dialog takes a search word or an address; an address goes on to the form.
  const finder = page.getByRole('dialog', { name: 'Feed eintragen' });
  await finder
    .getByRole('searchbox', { name: 'Suchen oder Adresse einfügen' })
    .fill('blog.example.org/feed.xml');
  // "Ansehen" goes online only on this click; without the app or a sync server it says so calmly.
  await finder.getByRole('button', { name: 'Ansehen' }).click();
  await expect(
    finder.getByText(/Die Vorschau geht in der App oder mit eigenem Sync-Server/),
  ).toBeVisible();
  await finder.getByRole('button', { name: 'Trotzdem eintragen' }).click();

  const dialog = page.getByRole('dialog', { name: 'Feed eintragen' });
  await dialog.getByRole('textbox', { name: /Adresse des Feeds/ }).fill('keine adresse');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Das ist keine Web-Adresse (http oder https).',
  );

  await dialog
    .getByRole('textbox', { name: /Adresse des Feeds/ })
    .fill('blog.example.org/feed.xml');
  await dialog.getByRole('combobox', { name: 'Gruppe' }).fill('Blogs');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();

  // Name defaults to the host; the list is grouped.
  await expect(page.getByRole('heading', { name: /Blogs/ })).toBeVisible();
  await expect(page.getByText('blog.example.org').first()).toBeVisible();
  await expect(page.getByTestId('feeds-tile').first()).toContainText('Artikel');

  // The same feed twice is refused.
  await page
    .locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible')
    .first()
    .click();
  await page
    .getByRole('searchbox', { name: 'Suchen oder Adresse einfügen' })
    .fill('blog.example.org');
  await page.getByRole('button', { name: 'Ohne Vorschau eintragen' }).click();
  const again = page.getByRole('dialog', { name: 'Feed eintragen' });
  await again
    .getByRole('textbox', { name: /Adresse des Feeds/ })
    .fill('https://www.blog.example.org/feed.xml');
  await again.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(again.getByRole('alert')).toHaveText('Diesen Feed hast du schon.');
  await again.getByRole('button', { name: 'Abbrechen' }).click();

  // Remove it again.
  await page.getByRole('button', { name: /Aktionen für blog.example.org/ }).click();
  await page.getByRole('menuitem', { name: /Entfernen/ }).click();
  await expect(page.getByText('Noch keine Feeds').first()).toBeVisible();
});

test('Feeds: Vorschläge und Startkatalog mit einem Tipp', async ({ page }) => {
  await enable(page, 'feeds');
  await page.goto('/feeds');
  const suggestions = page.getByTestId('feeds-suggestions');
  await expect(suggestions.getByRole('button', { name: /abonnieren/ })).toHaveCount(3);
  await suggestions.getByRole('button', { name: 'tagesschau.de abonnieren' }).click();
  await expect(page.getByRole('heading', { name: /Nachrichten/ })).toBeVisible();

  await page
    .locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible')
    .first()
    .click();
  const finder = page.getByRole('dialog', { name: 'Feed eintragen' });
  await expect(finder.getByTestId('feeds-catalog-added-tagesschau')).toBeVisible();
  await finder.getByRole('searchbox', { name: 'Suchen oder Adresse einfügen' }).fill('Österreich');
  await finder.getByRole('button', { name: 'ORF.at abonnieren' }).click();
  await expect(finder.getByTestId('feeds-catalog-added-orf')).toBeVisible();
  await finder.getByRole('button', { name: 'Fertig' }).click();
  await expect(page.getByRole('heading', { name: /Regional/ })).toBeVisible();
});

const OPML = `<?xml version="1.0"?>
<opml version="2.0"><head><title>t</title></head><body>
<outline text="Podcasts"><outline type="rss" text="Werkstatt" xmlUrl="https://werkstatt.example.org/p.rss"/></outline>
<outline type="rss" text="Blog" xmlUrl="https://blog.example.org/feed.xml"/>
<outline type="rss" text="Kaputt" xmlUrl="javascript:alert(1)"/>
</body></opml>`;

test('Feeds: OPML importieren (Vorschau, Bericht, Duplikat) und exportieren', async ({ page }) => {
  await enable(page, 'feeds');
  await page.goto('/feeds');
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  await page.getByRole('menuitem', { name: 'Importieren' }).click();
  const wizard = page.getByRole('dialog', { name: /Importieren/ });
  await wizard.getByRole('button', { name: /OPML-Datei/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await wizard.getByRole('button', { name: 'Datei wählen …' }).click();
  await (
    await chooser
  ).setFiles([{ name: 'abos.opml', mimeType: 'text/xml', buffer: Buffer.from(OPML) }]);

  await expect(wizard.getByText('2 Einträge erkannt')).toBeVisible();
  await expect(wizard.getByText(/1 Eintrag wird nicht unterstützt/)).toBeVisible();
  await wizard.getByRole('button', { name: '2 Einträge importieren' }).click();
  await expect(wizard.getByRole('status')).toHaveText('2 Einträge wurden importiert.');
  await wizard.getByRole('button', { name: 'Schließen' }).last().click();

  await expect(page.getByRole('heading', { name: /Podcasts/ })).toBeVisible();
  await expect(page.getByTestId('feeds-tile').filter({ hasText: 'Werkstatt' })).toContainText(
    'Podcast',
  );

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Weitere Aktionen' }).click();
  await page.getByRole('menuitem', { name: 'Als OPML exportieren' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^nemo-feeds-\d{4}-\d{2}-\d{2}\.opml$/);
});

/** Adds a feed through the form (no preview: nothing is fetched). */
async function addByForm(page: Page, url: string, title: string, group: string) {
  await page
    .locator(
      '[data-page-action]:visible, [data-testid="bottom-plus"]:visible, [data-testid="feeds-empty"] button',
    )
    .first()
    .click();
  await page.getByRole('searchbox', { name: 'Suchen oder Adresse einfügen' }).fill(url);
  await page.getByRole('button', { name: 'Ohne Vorschau eintragen' }).click();
  const form = page.getByRole('dialog', { name: 'Feed eintragen' });
  await form.getByRole('textbox', { name: /^Name/ }).fill(title);
  await form.getByRole('combobox', { name: 'Gruppe' }).fill(group);
  await form.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByTestId('feeds-tile').filter({ hasText: title })).toBeVisible();
}

test('Feeds: Schlagzeilen nur auf Klick – Karten mit Bild, Quelle, Alter und „In die Merkliste“', async ({
  page,
}) => {
  await page.clock.setFixedTime(NOW);
  await enable(page, 'feeds');
  await enable(page, 'bookmarks');
  const proxied: string[] = [];
  await mockSyncServer(page, { proxied });
  // Every request that leaves the app: before the click none may go to a feed host or the proxy.
  const outside: string[] = [];
  page.on('request', (r) => {
    if (!r.url().startsWith('http://localhost')) outside.push(r.url());
  });

  await page.goto('/feeds');
  await addByForm(page, 'tagesbericht.example.org/feed.xml', 'Tagesbericht', 'Nachrichten');
  await addByForm(page, 'werkstatt.example.org/podcast.rss', 'Werkstatt', 'Podcasts');
  await page.reload();
  await expect(page.getByTestId('feeds-tile')).toHaveCount(2);
  // Privacy: loading the page fetches nothing, and no picture of a foreign host is on it.
  expect(proxied).toEqual([]);
  expect(outside.filter((u) => /example\.org/.test(u) && !u.startsWith(SYNC))).toEqual([]);
  await expect(page.locator('img[src*="example.org"]')).toHaveCount(0);

  // Opening a feed is the click that fetches.
  await page.getByRole('button', { name: 'Tagesbericht öffnen' }).click();
  const open = page.getByTestId('feeds-open');
  await expect(open.getByRole('heading', { name: 'Tagesbericht', level: 2 })).toBeFocused();
  const articles = open.getByTestId('feeds-article');
  await expect(articles).toHaveCount(7);
  await expect(articles.first()).toContainText('Neue Brücke über den Fluss');
  await expect(articles.first()).toContainText('tagesbericht.example.org');
  await expect(articles.first()).toContainText('vor 12 Min.');
  await expect(articles.nth(3)).toContainText('gestern');
  // Pictures arrive through the proxy as blob: addresses (CSP), the article's and the feed's own.
  await expect(articles.first().locator('img')).toHaveAttribute('src', /^blob:/);
  await expect(open.locator('[aria-hidden="true"] img')).toHaveAttribute('src', /^blob:/);
  expect(proxied[0]).toBe('https://tagesbericht.example.org/feed.xml');
  expect(proxied).toContain('https://tagesbericht.example.org/logo.png');
  // Only the first articles' pictures are asked for, and never another feed.
  expect(proxied.every((u) => u.startsWith('https://tagesbericht.example.org/'))).toBe(true);

  // The open feed passes axe (AA) in both colour schemes: the stage's tint, the cards, the hint.
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const { violations } = await new AxeBuilder({ page })
      .include('[data-testid="feeds-open"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(
      violations.map((v) => `${colorScheme}: ${v.id} ${v.nodes[0]?.target.join(' ')}`),
    ).toEqual([]);
  }
  await page.emulateMedia({ colorScheme: 'light' });

  // "In die Merkliste" hands the article to the Merkliste (event, no module import).
  await articles
    .first()
    .getByRole('button', { name: /^In die Merkliste: Neue Brücke/ })
    .click();
  await expect(page.getByText('In der Merkliste gespeichert')).toBeVisible();
  await expect(
    articles.first().getByRole('img', { name: /^In der Merkliste: Neue Brücke/ }),
  ).toBeVisible();

  // "Aktualisieren" fetches again; back on the tiles the feed's picture fills its masthead.
  const before = proxied.length;
  await open.getByTestId('feeds-refresh').click();
  await expect.poll(() => proxied.length).toBeGreaterThan(before);
  await open.getByRole('button', { name: 'Alle Feeds' }).click();
  await expect(page.getByRole('button', { name: 'Tagesbericht öffnen' })).toBeFocused();
  await expect(
    page
      .getByTestId('feeds-tile')
      .filter({ hasText: 'Tagesbericht' })
      .getByTestId('feeds-tile-picture'),
  ).toBeVisible();

  // The podcast: its enclosures make the open view say "Podcast", the episodes are marked.
  await page.getByRole('button', { name: 'Werkstatt öffnen' }).click();
  await expect(page.getByTestId('feeds-open-kind')).toHaveText('Podcast');
  await expect(page.getByTestId('feeds-article').first()).toContainText('Folge');

  await page.goto('/bookmarks');
  await expect(
    page.getByText('Neue Brücke über den Fluss: Musterstadt baut ab Frühjahr'),
  ).toBeVisible();
});

test('Feeds: ohne App oder eigenen Sync-Server sagt das offene Feed es ruhig', async ({ page }) => {
  await enable(page, 'feeds');
  await page.goto('/feeds');
  await addByForm(page, 'tagesbericht.example.org/feed.xml', 'Tagesbericht', '');
  await page.getByRole('button', { name: 'Tagesbericht öffnen' }).click();
  await expect(page.getByTestId('feeds-open-notice')).toContainText(
    'Schlagzeilen holt Nemo in der App oder mit eigenem Sync-Server',
  );
  await expect(page.getByTestId('feeds-article')).toHaveCount(0);
});
