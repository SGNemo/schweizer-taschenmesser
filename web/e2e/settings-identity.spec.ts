import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers';

const categoryNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Einstellungs-Kategorien' });

test.describe('settings in identity v3', () => {
  test('the landing page has a status head with six states and one h1', async ({ page }) => {
    await ready(page, '/settings');
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.locator('main h1')).toHaveText('Einstellungen');
    const head = page.getByTestId('settings-head');
    await expect(head).toHaveAttribute('data-hue', 'slate');
    const tiles = page.getByTestId('settings-status').getByRole('link');
    await expect(tiles).toHaveCount(6);
    // every tile names its state and says what it means
    await expect(page.getByTestId('overview-backup')).toContainText('Backup');
    await page.getByTestId('overview-sync').click();
    await expect(page).toHaveURL(/\/settings\/sync$/);
  });

  test('a category page has its own head in the category hue', async ({ page }) => {
    await ready(page, '/settings/general');
    await expect(page.locator('main h1')).toHaveText('Allgemein');
    await expect(page.getByTestId('settings-head-allgemein')).toHaveAttribute('data-hue', 'slate');
    await ready(page, '/settings/appearance');
    await expect(page.getByTestId('settings-head-darstellung')).toHaveAttribute(
      'data-hue',
      'orchid',
    );
  });

  test('a module settings page carries the identity of the module', async ({ page }) => {
    await ready(page, '/settings/modules/todos');
    const head = page.getByTestId('module-settings-head');
    await expect(head).toHaveAttribute('data-hue', 'moss');
    await expect(head).toHaveAttribute('data-area', 'plan');
    await expect(page.locator('main h1')).toHaveText('ToDos');
  });

  test('an unknown category or module keeps one h1 and no status tiles over "not found"', async ({
    page,
  }) => {
    for (const path of ['/settings/xyz', '/settings/modules/doesnotexist']) {
      await ready(page, path);
      await expect(page.locator('main h1'), path).toHaveCount(1);
      await expect(page.locator('main h1'), path).toHaveText('Einstellungen');
      await expect(page.getByTestId('settings-status'), path).toHaveCount(0);
    }
  });

  // @desktop: desktop layout
  test(
    'the head sits in the same place on a category and on a module page',
    { tag: '@desktop' },
    async ({ page }) => {
      await ready(page, '/settings/appearance');
      const category = await page.getByTestId('settings-head-darstellung').boundingBox();
      await ready(page, '/settings/modules/todos');
      const module = await page.getByTestId('module-settings-head').boundingBox();
      expect(Math.abs((module?.y ?? -1) - (category?.y ?? -2))).toBeLessThanOrEqual(1);
    },
  );

  // @desktop: desktop layout
  test(
    'desktop: the navigation stays where it is while you click through the categories',
    { tag: '@desktop' },
    async ({ page }) => {
      await ready(page, '/settings');
      const nav = categoryNav(page);
      // measured at the top of the page: the sticky column follows the scroll, its place in the layout is what counts
      const top = async () => {
        // the app scrolls inside a container: bring every scrolling ancestor of the column back to the top
        await page.getByTestId('settings-nav').evaluate((el) => {
          for (let n: HTMLElement | null = el.parentElement; n; n = n.parentElement)
            n.scrollTop = 0;
          window.scrollTo(0, 0);
        });
        return (await page.getByTestId('settings-nav').boundingBox())?.y ?? -1;
      };
      const first = await top();
      for (const name of ['Allgemein', 'KI', 'Sync & Backup', 'Darstellung']) {
        await nav.getByRole('link', { name: new RegExp(name) }).click();
        await expect(nav.getByRole('link', { name: new RegExp(name) })).toHaveAttribute(
          'aria-current',
          'page',
        );
        expect(Math.abs((await top()) - first), `${name}: the column moved`).toBeLessThanOrEqual(1);
      }
      // the second level never grows the column: its groups are pills in the content
      await nav.getByRole('link', { name: 'Allgemein' }).click();
      await expect(page.getByTestId('subnav-allgemein')).toBeVisible();
      await expect(nav.getByTestId('subnav-allgemein')).toHaveCount(0);
    },
  );

  // @desktop: the grouped column is the desktop navigation
  test(
    'desktop: the category list is grouped, keyboard reachable and marks the open page',
    { tag: '@desktop' },
    async ({ page }) => {
      await ready(page, '/settings/sync');
      const nav = categoryNav(page);
      await expect(nav.getByText('Daten und Schutz')).toBeVisible();
      await expect(nav.getByRole('link', { name: /Sync/ })).toHaveAttribute('aria-current', 'page');
      await nav.getByRole('link', { name: 'Allgemein' }).focus();
      await page.keyboard.press('Tab');
      await expect(nav.getByRole('link', { name: 'Darstellung' })).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(page).toHaveURL(/\/settings\/appearance$/);
    },
  );

  // @desktop: desktop navigation
  test(
    'a changed setting says so in a quiet word in the list (QA 7, E2)',
    { tag: '@desktop' },
    async ({ page }) => {
      await ready(page, '/settings/appearance');
      await expect(page.getByTestId('differs-darstellung')).toHaveCount(0);
      await page.evaluate(() => localStorage.setItem('tm-density', 'compact'));
      await page.reload();
      const word = page.getByTestId('differs-darstellung');
      await expect(word).toBeVisible();
      await expect(word).toHaveText('geändert');
      await expect(word).toHaveAttribute('title', 'Weicht vom Standard ab');
    },
  );

  // @phone: phone only
  test(
    'phone: two levels, the list first and the category with its head and a way back',
    { tag: '@phone' },
    async ({ page }) => {
      await ready(page, '/settings');
      await expect(categoryNav(page).getByText('Daten und Schutz')).toBeVisible();
      await categoryNav(page)
        .getByRole('link', { name: /^Darstellung/ })
        .click();
      await expect(page).toHaveURL(/\/settings\/appearance$/);
      await expect(page.locator('main h1')).toHaveText('Darstellung');
      await page.getByRole('link', { name: 'Einstellungen' }).first().click();
      await expect(page).toHaveURL(/\/settings$/);
    },
  );

  test('no horizontal overflow at the phone width', async ({ page }) => {
    for (const path of ['/settings', '/settings/appearance', '/settings/modules/todos']) {
      await ready(page, path);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(over, path).toBeLessThanOrEqual(0);
    }
  });
});
