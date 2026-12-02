import { expect, test, type Page } from '@playwright/test';
import { enable, moreFields, openBookmarksMenu, ready } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  // Links open in a new tab; nothing may actually leave the test machine.
  await page
    .context()
    .route(/^https:\/\/(?!localhost).*/, (route) => route.fulfill({ body: 'ok' }));
});

async function add(page: Page, title: string, url: string, tags = '', kind = '') {
  await ready(page, '/bookmarks?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill(title);
  if (url) await dialog.getByLabel('Adresse (Link)').fill(url);
  if (tags || kind) await moreFields(page);
  if (kind) await dialog.getByLabel('Art').selectOption({ label: kind });
  if (tags) await dialog.getByLabel('Tags').fill(tags);
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);
}

const rowOf = (page: Page, title: string) =>
  page
    .getByRole('group', { name: 'Merkliste' })
    .getByRole('listitem')
    .filter({ has: page.getByText(title, { exact: true }) });

async function rowMenu(page: Page, title: string) {
  await rowOf(page, title).getByRole('button', { name: 'Weitere Aktionen' }).click();
  const menu = page.getByRole('menu', { name: 'Weitere Aktionen' });
  await expect(menu).toBeVisible();
  return menu;
}

test.describe('Calm Merkliste page (focus audit 2)', () => {
  test.beforeEach(async ({ page }) => {
    await enable(page, 'bookmarks');
    await add(page, 'Pasta Rezept', 'koch.de/pasta', 'Kochen, Rezept');
    await add(page, 'Dune', '', 'Film', 'Film/Serie');
  });

  test('a row has one link (the title) and a menu; the title opens the address', async ({
    page,
    isMobile,
  }) => {
    const row = rowOf(page, 'Pasta Rezept');
    await expect(row.getByRole('link')).toHaveCount(1);
    await expect(row.getByRole('link')).toHaveAttribute('rel', 'noreferrer noopener');
    await expect(row).toContainText('koch.de');
    // Domain and tags as text; the phone leaves the tags out (one meta line, 0b-8 follow-up 15).
    if (isMobile) await expect(row).not.toContainText('#Kochen');
    else await expect(row).toContainText('#Kochen · #Rezept');
    await expect(row.getByRole('button', { name: 'Weitere Aktionen' })).toBeVisible();
    // No row anywhere carries more than one link (no separate "Link öffnen" icon any more).
    for (const item of await page
      .getByRole('group', { name: 'Merkliste' })
      .getByRole('listitem')
      .all())
      expect(await item.getByRole('link').count()).toBeLessThanOrEqual(1);

    const popup = page.context().waitForEvent('page');
    await row.getByRole('link', { name: /Pasta Rezept/ }).click();
    expect((await popup).url()).toBe('https://koch.de/pasta');
  });

  test('an entry without an address opens the editor from its title', async ({ page }) => {
    const row = rowOf(page, 'Dune');
    await expect(row.getByRole('link')).toHaveCount(0);
    await row.getByRole('button', { name: /^Dune/ }).click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toHaveValue('Dune');
  });

  test('edit through the row menu', async ({ page }) => {
    const menu = await rowMenu(page, 'Pasta Rezept');
    for (const name of ['Bearbeiten', 'Link kopieren', 'Duplizieren', 'Löschen'])
      await expect(menu.getByRole('menuitem', { name })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'Bearbeiten' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titel').fill('Pasta Rezept neu');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog).toHaveCount(0);
    await expect(rowOf(page, 'Pasta Rezept neu')).toBeVisible();
  });

  test('delete through the row menu, with undo', async ({ page }) => {
    await (await rowMenu(page, 'Dune')).getByRole('menuitem', { name: 'Löschen' }).click();
    await expect(rowOf(page, 'Dune')).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(rowOf(page, 'Dune')).toBeVisible();
  });

  test('tag filter from the row menu, named on the page, one tap takes it back', async ({
    page,
  }) => {
    const menu = await rowMenu(page, 'Pasta Rezept');
    await menu.getByRole('menuitem', { name: 'Kochen', exact: true }).click();
    await expect(page.getByTestId('bookmarks-filter')).toContainText('Gefiltert: #Kochen');
    await expect(rowOf(page, 'Pasta Rezept')).toBeVisible();
    await expect(rowOf(page, 'Dune')).toHaveCount(0);
    await page
      .getByTestId('bookmarks-filter')
      .getByRole('button', { name: 'Alle anzeigen' })
      .click();
    await expect(page.getByTestId('bookmarks-filter')).toHaveCount(0);
    await expect(rowOf(page, 'Dune')).toBeVisible();
  });

  test('status, type and tag filters and the grouping live in the page menu', async ({ page }) => {
    // Nothing of that sits on the page itself.
    const main = page.locator('main');
    await expect(main.getByRole('button', { name: /^Kochen \(1\)/ })).toHaveCount(0);
    await expect(main.getByLabel('Art')).toHaveCount(0);
    await expect(main.getByRole('switch', { name: 'Mehr Felder anzeigen' })).toHaveCount(0);

    const menu = await openBookmarksMenu(page);
    await expect(
      menu.getByRole('menuitemcheckbox', { name: 'Offen', exact: true }),
    ).toHaveAttribute('aria-checked', 'true');
    await expect(
      menu.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
    ).toBeVisible();
    await menu.getByRole('menuitemcheckbox', { name: 'Film/Serie' }).click();
    await expect(page.getByTestId('bookmarks-filter')).toContainText('Film/Serie');
    await expect(rowOf(page, 'Dune')).toBeVisible();
    await expect(rowOf(page, 'Pasta Rezept')).toHaveCount(0);
    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Alle Arten' })
      .click();
    await expect(rowOf(page, 'Pasta Rezept')).toBeVisible();
  });

  test('entries are grouped; "Gruppieren nach" changes it and nothing is lost', async ({
    page,
  }) => {
    const list = page.getByRole('group', { name: 'Merkliste' });
    await expect(list.getByRole('heading', { name: /Heute/ })).toBeVisible(); // "Zuletzt hinzugefügt"
    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Erster Tag' })
      .click();
    await expect(list.getByRole('heading', { name: /Film/ })).toBeVisible();
    await expect(list.getByRole('heading', { name: /Kochen/ })).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(2);
    // The grouping is kept: after a reload the list is still grouped by tag.
    await ready(page, '/bookmarks');
    await expect(
      page.getByRole('group', { name: 'Merkliste' }).getByRole('heading', { name: /Kochen/ }),
    ).toBeVisible();
    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Art', exact: true })
      .click();
    await expect(list.getByRole('heading', { name: /Link/ })).toBeVisible();
    await expect(list.getByRole('listitem')).toHaveCount(2);
  });
});

test.describe('Role of the Merkliste (round 2026-11)', () => {
  test('the empty page says what belongs here; "Kaufen" and "Ausprobieren" are kinds', async ({
    page,
  }) => {
    await enable(page, 'bookmarks');
    await ready(page, '/bookmarks');
    await expect(page.getByTestId('bookmarks-empty')).toContainText(
      'was du dir anschauen, lesen, kaufen oder ausprobieren willst',
    );
    await ready(page, '/bookmarks?view=links');
    await expect(page.getByTestId('bookmarks-empty')).toContainText(
      'Die Lesezeichen deines Browsers ersetzt das nicht.',
    );
    await add(page, 'Kopfhörer', '', '', 'Kaufen');
    await add(page, 'Sauerteig ansetzen', '', '', 'Ausprobieren');
    // A thing to buy gets the default Bedenkzeit and stands in its own group (finance & saving package 2).
    await expect(page.getByTestId('bookmarks-think')).toContainText('Kopfhörer');
    await expect(rowOf(page, 'Kopfhörer')).toContainText('Bedenkzeit bis');
    await expect(rowOf(page, 'Sauerteig ansetzen')).toContainText('Ausprobieren');
  });
});

test.describe('Capture (round 2026-11, package 2)', () => {
  test('a page that is already saved is named; the hint opens it', async ({ page }) => {
    await enable(page, 'bookmarks');
    await add(page, 'Pasta Rezept', 'koch.de/pasta');
    await ready(page, '/bookmarks?new=1');
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.getByRole('checkbox', { name: /Vorschau von der Seite holen/ }),
    ).toHaveCount(0);
    await dialog.getByLabel('Adresse (Link)').fill('https://www.koch.de/pasta/?utm_source=mail');
    await expect(dialog.getByTestId('bookmark-duplicate')).toContainText(
      'Schon gemerkt: „Pasta Rezept“',
    );
    await dialog.getByRole('button', { name: 'Vorhandenen öffnen' }).click();
    await expect(page.getByRole('dialog').getByLabel('Titel')).toHaveValue('Pasta Rezept');
    await expect(page.getByRole('dialog').getByTestId('bookmark-duplicate')).toHaveCount(0);
  });
});

test.describe('Plan and widget (round 2026-11, package 3)', () => {
  test('"In den Plan" offers a Merkzettel to the planner; taking it out keeps it', async ({
    page,
  }) => {
    await enable(page, 'todos');
    await enable(page, 'planner');
    await enable(page, 'bookmarks');
    await add(page, 'Dune', '', '', 'Film/Serie');
    await (await rowMenu(page, 'Dune')).getByRole('menuitem', { name: 'In den Plan' }).click();
    await expect(page.getByText('Steht jetzt im Plan.')).toBeVisible();
    await expect(rowOf(page, 'Dune')).toContainText('Im Plan · noch ohne Tag');
    // „Noch ohne Tag“ is the overview's (planner day room, package 1a): this week.
    await ready(page, '/planner?week=2026-09-28');
    // A wish has no day: nothing is spread unasked (planner rethink, package 1), so it sits in the folded group
    // „Noch ohne Tag“ until the person lays it on a day or applies „Neu verteilen“.
    const noDay = page.locator('[data-group="wait"]');
    await expect(noDay.locator('h2')).toContainText('Noch ohne Tag');
    await expect(page.locator('[data-testid^="day-"] li')).toHaveCount(0);
    await noDay.locator('h2').getByRole('button').click();
    await expect(noDay.getByText('Film/Serie: Dune').first()).toBeVisible();
    await ready(page, '/bookmarks');
    await (
      await rowMenu(page, 'Dune')
    )
      .getByRole('menuitem', { name: 'Aus dem Plan nehmen' })
      .click();
    await expect(rowOf(page, 'Dune')).not.toContainText('Im Plan');
    await expect(rowOf(page, 'Dune')).toBeVisible();
  });

  test('without the planner the menu has no plan entry', async ({ page }) => {
    await enable(page, 'bookmarks');
    await add(page, 'Dune', '', '', 'Film/Serie');
    const menu = await rowMenu(page, 'Dune');
    await expect(menu.getByRole('menuitem', { name: 'Bearbeiten' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'In den Plan' })).toHaveCount(0);
  });
});

test.describe('Calm Lesezeichen tiles (focus audit 2)', () => {
  test.beforeEach(async ({ page }) => {
    await enable(page, 'bookmarks');
    await add(page, 'Bahn', 'bahn.example.org', 'Reisen');
    await ready(page, '/bookmarks?view=links');
  });

  const tile = (page: Page, title: string) =>
    page.getByRole('list', { name: 'Reisen' }).getByRole('listitem').filter({ hasText: title });

  test('a tile opens the address from its title; the rest is in one "⋯" menu', async ({ page }) => {
    const row = tile(page, 'Bahn');
    await expect(row.getByRole('button', { name: /^Bahn/ })).toBeVisible();
    // No separate edit icon any more, one menu button instead.
    await expect(row.getByRole('button', { name: /Merkzettel bearbeiten/ })).toHaveCount(0);
    await expect(row.getByRole('button', { name: 'Weitere Aktionen' })).toBeVisible();
    const popup = page.context().waitForEvent('page');
    await row.getByRole('button', { name: /^Bahn/ }).click();
    expect((await popup).url()).toBe('https://bahn.example.org/');
  });

  test('edit and delete go through the tile menu', async ({ page }) => {
    await tile(page, 'Bahn').getByRole('button', { name: 'Weitere Aktionen' }).click();
    const menu = page.getByRole('menu', { name: 'Weitere Aktionen' });
    for (const name of ['Bearbeiten', 'Link kopieren', 'Duplizieren', 'Löschen'])
      await expect(menu.getByRole('menuitem', { name })).toBeVisible();
    await menu.getByRole('menuitem', { name: 'Bearbeiten' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Titel').fill('Bahn neu');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog).toHaveCount(0);
    await tile(page, 'Bahn neu').getByRole('button', { name: 'Weitere Aktionen' }).click();
    await page
      .getByRole('menu', { name: 'Weitere Aktionen' })
      .getByRole('menuitem', { name: 'Löschen' })
      .click();
    await expect(tile(page, 'Bahn neu')).toHaveCount(0);
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(tile(page, 'Bahn neu')).toBeVisible();
  });
});

test.describe('Pinboard (identity, cards, status)', () => {
  test('the cards view lists items with a status word', async ({ page }) => {
    await enable(page, 'bookmarks');
    await add(page, 'Pasta Rezept', 'koch.de/pasta', 'Kochen', 'Buch');
    // Identity 4.0: no signature block under the head (the pinboard is the empty state's motif).
    await expect(page.getByTestId('pinboard')).toHaveCount(0);
    const menu = await openBookmarksMenu(page);
    await menu.getByRole('menuitemcheckbox', { name: 'Pinnwand' }).click();
    const card = page.getByTestId('bookmark-card').filter({ hasText: 'Pasta Rezept' });
    await expect(card).toContainText('Buch');
    await card.getByRole('button', { name: /Pasta Rezept/ }).click();
    await page.getByRole('menuitem', { name: 'Als angefangen markieren' }).click();
    await expect(card).toContainText('Angefangen');
    // the choice of view is a setting and survives a reload
    await page.reload();
    await expect(
      page.getByTestId('bookmark-card').filter({ hasText: 'Pasta Rezept' }),
    ).toBeVisible();
  });
});
