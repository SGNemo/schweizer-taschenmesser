import { expect, test, type Locator, type Page } from '@playwright/test';
import { backSettled, enable, moreFields } from './helpers';
import { openPageMenu } from './money-helpers';
import { primaryActions } from './primaries';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** Controlled checkboxes update after the (async) database write: click, then wait for the state. */
async function tick(box: Locator) {
  await box.click();
  await expect(box).toBeChecked();
}

const rows = (page: Page) => page.getByRole('list', { name: 'Einkauf' }).getByRole('listitem');

/** A dialog just closed is a pending back traversal; `goto` before it settles can abort (`net::ERR_ABORTED`). */
async function open(page: Page, url: string) {
  await backSettled(page);
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible();
}

async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('Einkauf: quantities, duplicates, ticking, clearing bought entries (and undo)', async ({
  page,
}) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  await expect(page.getByRole('button', { name: 'Einkauf', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const input = page.getByLabel('Eintrag hinzufügen');
  await input.fill('2 Milch');
  await input.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Milch' })).toBeVisible();
  await input.fill('Brot');
  await input.press('Enter');
  await expect(page.getByRole('checkbox', { name: 'Brot' })).toBeVisible();
  await input.fill('brot'); // a duplicate of an open entry is ignored
  await input.press('Enter');
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByText('2', { exact: true })).toBeVisible(); // the quantity
  // One primary per view: "Neue Liste"; the inline add is secondary (round 6, U12).
  // Identity 4.0: on the phone the page's one action is the plus of the bottom bar, no filled button in the page.
  if ((page.viewportSize()?.width ?? 1280) < 900) {
    expect(await primaryActions(page)).toEqual([]);
    await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Liste');
  } else expect(await primaryActions(page)).toEqual(['Neue Liste']);

  await tick(page.getByRole('checkbox', { name: 'Milch' }));
  await page.getByRole('button', { name: 'Gekauftes entfernen (1)' }).click();
  await expect(page.getByText('1 Artikel entfernt.')).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Rückgängig' }).last().click();
  await expect(rows(page)).toHaveCount(2);
});

test('Packliste: pack, reset, copy as template, checklist and delete', async ({ page }) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Neue Liste' });
  await dialog.getByLabel('Name der Liste').fill('Urlaub');
  await dialog.getByLabel('Art').selectOption({ label: 'Packliste' });
  await save(page);
  await expect(page.getByRole('button', { name: 'Urlaub', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  const input = page.getByLabel('Eintrag hinzufügen');
  for (const item of ['Zahnbürste', 'Ladekabel']) {
    await input.fill(item);
    await input.press('Enter');
    // the write is async: wait for the row before the next fill, or the field is reset under it
    await expect(page.getByRole('checkbox', { name: item })).toBeVisible();
  }
  await expect(page.getByTestId('lists-progress')).toContainText('0 von 2 gepackt');
  await tick(page.getByRole('checkbox', { name: 'Zahnbürste' }));
  await expect(page.getByTestId('lists-progress')).toContainText('1 von 2 gepackt');
  await tick(page.getByRole('checkbox', { name: 'Ladekabel' }));
  await expect(page.getByTestId('lists-progress')).toContainText('Alles gepackt!');

  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Als Vorlage kopieren' }).click();
  await expect(page.getByRole('button', { name: 'Kopie von Urlaub' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByTestId('lists-progress')).toContainText('0 von 2 gepackt');

  await page.getByRole('button', { name: 'Urlaub', exact: true }).click();
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Alles zurücksetzen' }).click();
  await expect(page.getByTestId('lists-progress')).toContainText('0 von 2 gepackt');

  // Delete the copy through the editor; since round 2026-11 the shopping list can be deleted too (with undo).
  await page.getByRole('button', { name: 'Kopie von Urlaub' }).click();
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Liste bearbeiten' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Liste löschen' }).click();
  await expect(page.getByRole('button', { name: 'Kopie von Urlaub' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Einkauf', exact: true }).click();
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Liste bearbeiten' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Liste löschen' }).click();
  await expect(page.getByRole('button', { name: 'Einkauf', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByRole('button', { name: 'Einkauf', exact: true })).toBeVisible();
});

test('Listen verwalten: icon and colour, order, archive and bring back', async ({ page }) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Neue Liste' });
  await dialog.getByLabel('Name der Liste').fill('Geschenke');
  await dialog.getByRole('button', { name: 'Geschenk', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Geschenk', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.getByRole('button', { name: 'Farbe 3' }).click();
  await save(page);
  const tabs = page.getByRole('navigation', { name: 'Deine Listen' }).getByRole('button');
  await expect(tabs).toHaveText(['Einkauf', 'Geschenke']);

  // Move "Geschenke" in front of the shopping list.
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Listen verwalten' }).click();
  const manage = page.getByRole('dialog', { name: 'Listen verwalten' });
  await expect(manage.getByText('Hier landen neue Einkäufe')).toBeVisible();
  await manage.getByRole('button', { name: 'Geschenke weiter nach oben' }).click();
  // The row moved; the pressed arrow keeps the focus and the new place is said.
  await expect(manage.getByRole('button', { name: 'Geschenke weiter nach oben' })).toBeFocused();
  await expect(manage.getByRole('status')).toHaveText('Geschenke ist jetzt an Position 1 von 2.');
  await expect(manage.getByTestId('lists-manage').getByRole('listitem').first()).toContainText(
    'Geschenke',
  );
  await manage.getByRole('button', { name: 'Schließen' }).click();
  await expect(tabs).toHaveText(['Geschenke', 'Einkauf']);

  // Archive: out of the tab row, back through "Listen verwalten".
  await page.getByRole('button', { name: 'Geschenke', exact: true }).click();
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Liste archivieren' }).click();
  await expect(tabs).toHaveText(['Einkauf']);
  await backSettled(page);
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Listen verwalten' }).click();
  const archived = page.getByTestId('lists-archived');
  await expect(archived).toContainText('Geschenke');
  await archived.getByRole('button', { name: 'Geschenke bearbeiten' }).click();
  await page.getByRole('menuitem', { name: 'Zurückholen' }).click();
  await expect(page.getByTestId('lists-archived')).toHaveCount(0);
  await page
    .getByRole('dialog', { name: 'Listen verwalten' })
    .getByRole('button', { name: 'Schließen' })
    .click();
  await expect(tabs).toHaveText(['Einkauf', 'Geschenke']);
});

test('Lesezeichen: links as tiles, grouped by the first tag', async ({ page }) => {
  await enable(page, 'bookmarks');
  await open(page, '/bookmarks?view=links');
  await expect(page.getByText('Noch keine Lesezeichen')).toBeVisible();
  // An empty page: the head's action and the empty state's button open the same dialog.
  await page
    .getByRole('button', { name: /Lesezeichen (anlegen|eintragen)/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Bahn');
  await dialog.getByLabel('Adresse (Link)').fill('https://bahn.example.org');
  await moreFields(page);
  await dialog.getByLabel('Tags').fill('Reisen');
  await save(page);
  await expect(page.getByRole('heading', { name: 'Reisen' })).toBeVisible();
  // M1: a small icon tile – plate and name, no address line.
  await expect(page.getByRole('button', { name: 'Bahn', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Merkzettel', exact: true }).click();
  // The pinboard (default since M1): the link's card in the "Link" shelf (the kind is the shelf's, QA 8 M10).
  const card = page.getByRole('list', { name: 'Link', exact: true }).getByTestId('bookmark-card');
  await expect(card.getByRole('link', { name: 'Bahn', exact: true })).toBeVisible();
});

test('Vorlage als Start und Einträge zwischen Listen verschieben', async ({ page }) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Neue Liste' });
  await dialog.getByLabel('Vorlage').selectOption({ label: 'Wocheneinkauf' });
  await expect(dialog.getByLabel('Name der Liste')).toHaveValue('Wocheneinkauf');
  await expect(dialog.getByLabel('Art')).toHaveValue('shopping');
  await save(page);
  await expect(page.getByRole('button', { name: 'Wocheneinkauf', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('checkbox', { name: 'Kaffee' })).toBeVisible();

  // Move "Kaffee" to the shopping list through the entry's editor.
  await page
    .getByRole('listitem')
    .filter({ hasText: 'Kaffee' })
    .getByRole('button', { name: 'Eintrag bearbeiten' })
    .click();
  const editor = page.getByRole('dialog', { name: 'Eintrag bearbeiten' });
  await editor.getByLabel('Liste', { exact: true }).selectOption({ label: 'Einkauf' });
  await save(page);
  await expect(page.getByText('„Kaffee“ nach „Einkauf“ verschoben.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Kaffee' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Einkauf', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Kaffee' })).toBeVisible();
});

test('Teilen auf eine Liste und das Widget zeigt die gewählte Liste', async ({ page }) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Neue Liste' });
  await dialog.getByLabel('Name der Liste').fill('Baumarkt');
  await save(page);

  // A shared shopping list from a messenger: one entry per line, list marks gone.
  await backSettled(page);
  await page.goto('/share?text=' + encodeURIComponent('- 2 Milch\n- Brot'));
  await page.getByTestId('share-lists').click();
  const share = page.getByRole('dialog', { name: 'Auf eine Liste' });
  await expect(share.getByTestId('lists-share-preview')).toContainText('2 Milch');
  await expect(share.getByLabel('Liste', { exact: true })).toHaveValue('shopping-default');
  await share.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByText('2 Einträge auf „Einkauf“ gesetzt.')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Milch' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Brot' })).toBeVisible();

  // The widget follows the list chosen in its "⋯" menu.
  await page.getByRole('button', { name: 'Baumarkt', exact: true }).click();
  const menu = await openPageMenu(page);
  await expect(menu.getByRole('menuitemcheckbox', { name: 'Im Widget zeigen' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await menu.getByRole('menuitemcheckbox', { name: 'Im Widget zeigen' }).click();
  await expect(page.getByText('Das Widget zeigt jetzt „Baumarkt“.')).toBeVisible();
  await expect(
    (await openPageMenu(page)).getByRole('menuitemcheckbox', { name: 'Im Widget zeigen' }),
  ).toHaveAttribute('aria-checked', 'true');
});

test('Routinen: Vorlagen führen zu den Routinen, eine Checkliste wird zur Routine', async ({
  page,
}) => {
  await enable(page, 'lists');
  await open(page, '/lists');
  // Routines off: the template makes a checklist, the menu offers no routine.
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Aus Vorlage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Abendroutine' }).click();
  // The new list's tab (the frame's tab row; the page can show a template button of the same name meanwhile).
  const tab = page
    .getByTestId('module-frame')
    .getByRole('button', { name: 'Abendroutine', exact: true });
  await expect(tab).toHaveAttribute('aria-current', 'page');
  const menu = await openPageMenu(page);
  await expect(menu.getByRole('menuitem', { name: 'Als Routine übernehmen' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await enable(page, 'routines');
  await open(page, '/lists');
  await tab.click();
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Aus Vorlage' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('link', { name: 'Morgenroutine bei den Routinen' }),
  ).toHaveAttribute('href', '/routines?new=morning');
  await expect(dialog.getByRole('link', { name: 'Abendroutine bei den Routinen' })).toHaveAttribute(
    'href',
    '/routines?new=evening',
  );
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await (
    await openPageMenu(page)
  )
    .getByRole('menuitem', { name: 'Als Routine übernehmen' })
    .click();
  await expect(page).toHaveURL(/\/routines$/);
  await expect(page.getByRole('main').getByText('Abendroutine').first()).toBeVisible();
});
