import { expect, test, type Page } from '@playwright/test';
import {
  enableExample,
  mainNav,
  openNavArea,
  moduleSwitch,
  showAllWidgets,
  openAppearanceGroup,
} from './helpers';

test.describe('module library', () => {
  test.beforeEach(async ({ page }) => {
    await showAllWidgets(page);
  });

  test('fresh install has the core modules active with their widgets', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Übersicht', level: 1 })).toBeVisible();
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    await expect(page.getByTestId('widget-invoices:due')).toBeVisible();
    await expect(page.getByTestId('widget-subscriptions:next')).toBeVisible();
    await page.goto('/library');
    for (const id of ['calendar', 'todos', 'finance', 'invoices', 'subscriptions', 'weather']) {
      await expect(
        page.getByTestId(`module-${id}`).getByText('Aktiv', { exact: true }),
      ).toBeVisible();
    }
    await expect(page.getByTestId('module-example')).toContainText('Referenzmodul');
  });

  test('disabling every module shows the empty dashboard and leads to the library', async ({
    page,
  }) => {
    await page.goto('/library');
    for (const id of ['calendar', 'todos', 'finance', 'invoices', 'subscriptions', 'weather']) {
      const card = page.getByTestId(`module-${id}`);
      await moduleSwitch(card).click(); // no data: no dialog
      // the write is finished when the switch has flipped (a `goto` before that can lose it)
      await expect(moduleSwitch(card)).not.toBeChecked();
    }
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Noch keine Module aktiv' })).toBeVisible();
    await page.getByRole('button', { name: 'Module auswählen' }).click();
    await expect(page).toHaveURL(/\/library$/);
  });

  /** Example sits in the area "Wissen": a sidebar link on desktop, the area entry in the bottom bar on phones. */
  // Phone (Identity 4.0): the bottom bar holds two areas; "Wissen" is the third and lives in the "Mehr" sheet.
  const exampleNav = (page: Page, phone: boolean) =>
    phone
      ? page.getByRole('dialog', { name: 'Mehr' }).getByRole('link', { name: 'Wissen' })
      : mainNav(page).getByRole('link', { name: 'Beispiel' });
  const openMore = async (page: Page, phone: boolean) => {
    if (!phone) return;
    await mainNav(page).getByRole('button', { name: 'Mehr' }).click();
    await expect(page.getByRole('dialog', { name: 'Mehr' })).toBeVisible();
  };
  const closeMore = async (page: Page, phone: boolean) => {
    if (!phone) return;
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Mehr' })).toHaveCount(0);
  };

  test('enabling adds navigation, disabling removes it', async ({ page }, info) => {
    const phone = info.project.name === 'pixel-7';
    await page.goto('/library');
    await openMore(page, phone);
    await expect(exampleNav(page, phone)).toHaveCount(0);
    await closeMore(page, phone);

    await enableExample(page);
    // F06: on desktop only the area of the open page is unfolded; open "Wissen" by hand.
    if (!phone) await openNavArea(page, 'Wissen');
    await openMore(page, phone);
    await expect(exampleNav(page, phone)).toBeVisible();
    await closeMore(page, phone);

    const card = page.getByTestId('module-example');
    await moduleSwitch(card).click();
    await expect(moduleSwitch(card)).not.toBeChecked();
    await openMore(page, phone);
    await expect(exampleNav(page, phone)).toHaveCount(0);
    await closeMore(page, phone);
  });

  test('a disabled module route redirects to the library', async ({ page }) => {
    await page.goto('/example');
    await expect(page).toHaveURL(/\/library$/);
    await expect(page.getByText('Dieses Modul ist nicht aktiv.')).toBeVisible();
  });

  test('the toast of a disabled module switches it on and opens the address (QA 7, E3)', async ({
    page,
  }) => {
    await page.goto('/example');
    await expect(page).toHaveURL(/\/library$/);
    await expect(page.getByText('Dieses Modul ist nicht aktiv.')).toHaveCount(1);
    await page.getByRole('button', { name: 'Aktivieren' }).click();
    await expect(page).toHaveURL(/\/example$/);
    await expect(page.getByRole('textbox', { name: 'Hinzufügen' })).toBeVisible();
  });
});

test.describe('entries (local-first data)', () => {
  test('create, complete, persist across reload, delete', async ({ page }) => {
    await enableExample(page);
    await page.goto('/example'); // navigation to modules is covered by the shell tests
    await expect(page).toHaveURL(/\/example$/);

    await page.getByRole('textbox', { name: 'Hinzufügen' }).fill('Milch kaufen');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await expect(page.getByText('Milch kaufen')).toBeVisible();

    // State flows through IndexedDB + live query, so assert instead of using .check().
    await page.getByRole('checkbox', { name: 'Milch kaufen' }).click();
    await expect(page.getByRole('checkbox', { name: 'Milch kaufen' })).toBeChecked();
    await page.reload();
    await expect(page.getByRole('checkbox', { name: 'Milch kaufen' })).toBeChecked();

    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByText('Milch kaufen')).toHaveCount(0);
    await expect(page.getByText('Noch keine Einträge.')).toBeVisible();
  });

  test('data survives disable/enable with "keep" and is wiped with "delete"', async ({ page }) => {
    await enableExample(page);
    await page.goto('/example');
    await page.getByRole('textbox', { name: 'Hinzufügen' }).fill('Bleibt');
    await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
    await expect(page.getByText('Bleibt')).toBeVisible();

    await page.goto('/library');
    const card = page.getByTestId('module-example');
    await moduleSwitch(card).click();
    await page.getByRole('button', { name: 'Daten behalten (ausgeblendet)' }).click();
    // The switch flips only once the live query has caught up; clicking before that switches it off again.
    await expect(moduleSwitch(card)).not.toBeChecked();
    await moduleSwitch(card).click();
    // Let the write reach IndexedDB before navigating away.
    await expect(card.getByText('Aktiv', { exact: true })).toBeVisible();
    await page.goto('/example');
    await expect(page.getByText('Bleibt')).toBeVisible();

    await page.goto('/library');
    await moduleSwitch(card).click();
    await page.getByRole('button', { name: 'Daten löschen' }).click();
    // The switch flips only once the live query has caught up; clicking before that switches it off again.
    await expect(moduleSwitch(card)).not.toBeChecked();
    await moduleSwitch(card).click();
    // Let the write reach IndexedDB before navigating away.
    await expect(card.getByText('Aktiv', { exact: true })).toBeVisible();
    await page.goto('/example');
    await expect(page.getByText('Noch keine Einträge.')).toBeVisible();
  });

  test('quick add opens the module create form', async ({ page }) => {
    await enableExample(page);
    await page.goto('/');
    await page.getByRole('button', { name: /Neu: etwas eintragen|Neu eintragen/ }).click();
    // The form types are folded below the one text field.
    await page.getByText('Oder mit dem ganzen Formular').click();
    await page.getByRole('link', { name: 'Beispiel: neuer Eintrag' }).click();
    await expect(page).toHaveURL(/\/example/);
    await expect(page.getByRole('textbox', { name: 'Hinzufügen' })).toBeFocused();
  });
});

test.describe('shell', () => {
  test('uses sidebar on desktop and bottom navigation on phones', async ({ page }, info) => {
    await page.goto('/');
    const nav = mainNav(page);
    await expect(nav).toHaveCount(1); // exactly one is visible
    const box = await nav.boundingBox();
    if (info.project.name === 'pixel-7') {
      expect(box!.y).toBeGreaterThan(400); // bottom bar
    } else {
      expect(box!.x).toBeLessThan(50); // left sidebar
    }
  });

  test('command palette navigates', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Suchen' }).click();
    await page.getByRole('combobox').fill('einst');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/settings(\/allgemein)?$/);
  });

  test('Ctrl+K opens the palette on desktop', async ({ page }, info) => {
    test.skip(info.project.name === 'pixel-7', 'keyboard shortcut is a desktop feature');
    await page.goto('/');
    // The shortcut is registered once the shell has mounted.
    await expect(page.getByRole('heading', { name: 'Übersicht', level: 1 })).toBeVisible();
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('combobox')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('combobox')).toHaveCount(0);
  });

  test('theme choice is applied and remembered', async ({ page }) => {
    await page.goto('/settings/appearance');
    await openAppearanceGroup(page, 'theme');
    // The category's own field: on wide screens the quick bar above it has a "Farbschema" group, too.
    await page.locator('#appearance--theme').getByRole('button', { name: 'Dunkel' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('module settings appear for active modules and persist', async ({ page }) => {
    await enableExample(page);
    await page.goto('/settings/modules/example');
    const toggle = page.getByRole('switch', { name: 'Erledigte anzeigen' });
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    await toggle.click();
    // Wait until the write went through IndexedDB and the live query reflects it.
    await expect(toggle).toHaveAttribute('aria-checked', 'false');
    await page.reload();
    await expect(page.getByRole('switch', { name: 'Erledigte anzeigen' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });
});
