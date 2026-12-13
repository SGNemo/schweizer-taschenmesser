import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openEditor } from './money-helpers';
import { enable, mainNav, ready, showAllWidgets, openFoldedGroup } from './helpers';

const CORE = ['todos:next', 'finance:balance', 'invoices:due', 'subscriptions:next'];

test.describe('Home screen', () => {
  test.beforeEach(async ({ page }) => {
    await showAllWidgets(page);
  });

  test('is the start route; the logo leads back from any module', async ({ page }) => {
    await ready(page, '/');
    await expect(page.getByRole('heading', { name: 'Übersicht', level: 1 })).toBeVisible();
    await ready(page, '/todos');
    await page.getByRole('link', { name: 'Zur Übersicht' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Übersicht', level: 1 })).toBeVisible();
  });

  test('navigation separates the home entry from the module list', async ({ page }, info) => {
    test.skip(info.project.name === 'pixel-7', 'the labelled module list is the desktop sidebar');
    await ready(page, '/todos');
    const nav = mainNav(page);
    // The home entry stands alone above the favourites bar and the area blocks (each area folds with its heading button).
    await expect(nav.getByRole('heading', { name: 'Favoriten' })).toBeVisible();
    await expect(nav.getByRole('button', { name: /Planen/ })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Übersicht' })).toBeVisible();
  });

  test('N05: every widget head carries its signature mark at the same place, hidden from assistive tech', async ({
    page,
  }) => {
    await ready(page, '/');
    const widgets = page.locator('[data-testid^="widget-"][data-widget]');
    await expect(widgets.first()).toBeVisible();
    const n = await widgets.count();
    for (let i = 0; i < n; i++) {
      const w = widgets.nth(i);
      if (!(await w.isVisible())) continue;
      const mark = w.getByTestId('signature-mark');
      await expect(mark).toHaveCount(1);
      await expect(mark).toHaveAttribute('aria-hidden', 'true');
      await expect(mark.locator('svg[data-signature]')).toHaveCount(1);
      // In the head row next to the title, at its right end, whatever the widget variant.
      // Measured in one go: widgets still loading above would shift two separate reads apart.
      const { dy, gap } = await w.evaluate((el) => {
        const h = el.querySelector('h2')!.getBoundingClientRect();
        const m = el.querySelector('[data-testid="signature-mark"]')!.getBoundingClientRect();
        return {
          dy: Math.abs(h.top + h.height / 2 - (m.top + m.height / 2)),
          gap: m.left - h.right,
        };
      });
      expect(dy).toBeLessThan(12);
      expect(gap).toBeGreaterThanOrEqual(-1);
    }
  });

  test('Alt+Home goes to the home screen', async ({ page }, info) => {
    test.skip(info.project.name === 'pixel-7', 'keyboard shortcut is a desktop feature');
    await ready(page, '/todos');
    await page.keyboard.press('Alt+Home');
    await expect(page).toHaveURL(/\/$/);
  });

  test('every active module has a widget; the vault widget shows status only', async ({ page }) => {
    await enable(page, 'accounts');
    await ready(page, '/');
    for (const key of CORE) await expect(page.getByTestId(`widget-${key}`)).toBeVisible();
    // a vault that does not exist yet is no card but one entry of „Noch einzurichten“ (QA round 7 H1)
    await expect(page.getByTestId('widget-accounts:status')).toHaveCount(0);
    const vault = page.getByTestId('home-setup-accounts:status');
    await vault.getByRole('button', { name: 'Passwort-Tresor: Tresor einrichten' }).click();
    await expect(page).toHaveURL(/\/accounts/);
  });

  test('QA round 7 H1: "Geld" follows the Heute card; cards that are not set up stand in one row at the end', async ({
    page,
  }) => {
    await enable(page, 'accounts');
    await ready(page, '/');
    await expect(page.getByTestId('widget-finance:free')).toBeVisible();
    const order = await page
      .locator('[data-testid^="widget-"]')
      .evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.testid));
    expect(order.slice(0, 2)).toEqual(['widget-todos:next', 'widget-finance:free']);
    // weather without a place and a vault not created yet: no card, one entry each with its step
    const row = page.getByTestId('home-setup-row');
    await expect(row.getByRole('heading', { name: 'Noch einzurichten' })).toBeVisible();
    await expect(row.getByTestId('home-setup-weather:today')).toBeVisible();
    await expect(row.getByTestId('home-setup-accounts:status')).toBeVisible();
    await expect(page.getByTestId('widget-weather:today')).toHaveCount(0);
    for (const button of await row.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }
    // the saved layout is untouched: the edit mode still shows the cards
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await expect(page.getByTestId('widget-weather:today')).toBeVisible();
    await expect(page.getByTestId('home-setup-row')).toHaveCount(0);
  });

  test('empty widgets offer a next step', async ({ page }) => {
    await ready(page, '/');
    await expect(
      page.getByTestId('widget-todos:next').getByRole('link', { name: 'Aufgabe eintragen' }),
    ).toBeVisible();
  });

  test('edit mode: size, hide via the widget list, show again, reset', async ({ page }) => {
    await ready(page, '/');
    await page.getByRole('button', { name: 'Anpassen' }).click();

    const size = page.getByRole('group', { name: 'Größe von Kontostand' });
    await size.getByRole('button', { name: 'L', exact: true }).click();
    await expect(size.getByRole('button', { name: 'L', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await page.getByRole('button', { name: 'Karten', exact: true }).click();
    const sheet = page.getByRole('dialog', { name: 'Karten der Übersicht' });
    await expect(sheet).toContainText('Ausblenden betrifft nur die Übersicht');
    const todos = sheet.getByRole('switch', { name: 'Heute', exact: true });
    await todos.click();
    await expect(todos).toHaveAttribute('aria-checked', 'false');
    await sheet.getByRole('button', { name: 'Schließen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByTestId('widget-todos:next')).toHaveCount(0);
    // hiding on the home screen never deactivates the module
    await page.goto('/library');
    await expect(
      page.getByTestId('module-todos').getByText('Aktiv', { exact: true }),
    ).toBeVisible();

    await page.goto('/');
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await page.getByRole('button', { name: 'Zurücksetzen' }).click();
    await page.getByRole('button', { name: 'Auf Standard zurücksetzen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page
        .getByRole('group', { name: 'Größe von Kontostand' })
        .getByRole('button', { name: 'S', exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await page.getByRole('button', { name: 'Fertig' }).click();
  });

  test('"Jetzt wichtig" ranks overdue things first; todos can be ticked in the widget and undone', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
    // This test is about the classic strip: switch the calm mode ("Ruhiges Jetzt wichtig") off first.
    await ready(page, '/settings/accessibility');
    await openFoldedGroup(page, 'focus', 'aids');
    const calm = page.getByRole('switch', { name: /Ruhiges/ });
    await expect(calm).toHaveAttribute('aria-checked', 'true');
    await calm.click();
    await expect(calm).toHaveAttribute('aria-checked', 'false');
    await ready(page, '/');
    // Nothing urgent yet: the strip is not rendered at all (no placeholder text).
    await expect(page.getByRole('region', { name: 'Jetzt wichtig' })).toHaveCount(0);

    for (const [title, due] of [
      ['Steuer abgeben', '2026-09-26'],
      ['Müll rausbringen', '2026-09-29'],
    ] as const) {
      await ready(page, '/todos');
      await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
      await page.getByRole('dialog').getByLabel('Titel').fill(title);
      await page
        .getByRole('dialog')
        .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
        .click();
      await openEditor(page, page.getByRole('button', { name: new RegExp(title) }));
      await page.getByLabel('Fällig am').fill(due);
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
        .click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    }

    await ready(page, '/');
    const strip = page.getByRole('region', { name: 'Jetzt wichtig' });
    await expect(strip).toBeVisible();
    const items = strip.getByRole('link');
    // QA 8 H1: the overdue ToDo counts into today's: one entry, no separate „überfällig“ entry.
    await expect(items.first()).toContainText('2 ToDos für heute');
    await expect(items.first()).toContainText('Steuer abgeben');
    await expect(items.first()).toHaveAttribute('data-tone', 'accent');
    await expect(strip).not.toContainText('ToDo überfällig');

    // State is never colour only: the overdue row names the day it was due (N08).
    // the one ToDo card: „Jetzt dran“ takes the one due today, „Danach“ lists the rest with the open list's summary
    const widget = page.getByTestId('widget-todos:next');
    await expect(widget.getByTestId('next-card')).toContainText('Müll rausbringen');
    await expect(widget).toContainText('2 offen · 1 wartet noch');
    // a phone shows the narrow card: the line and „Jetzt dran“, no rows to tick (pictures round 2)
    if ((page.viewportSize()?.width ?? 0) < 900) {
      await expect(widget.getByTestId('todos-after')).toHaveCount(0);
      return;
    }
    await expect(widget).toContainText('war am Sa. fällig');
    await expect(widget).toContainText('Heute');

    await widget.getByLabel('Steuer abgeben').click();
    await expect(widget).not.toContainText('Steuer abgeben');
    const toast = page.getByRole('status').filter({ hasText: 'Erledigt' });
    await expect(toast).toBeVisible();
    await toast.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(widget).toContainText('Steuer abgeben');
    await expect(widget).toContainText('2 offen · 1 wartet noch');
  });

  test('the strip can be hidden in edit mode and the header links to the module', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
    await ready(page, '/todos');
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Alt');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await openEditor(page, page.getByRole('button', { name: /Alt/ }));
    await page.getByLabel('Fällig am').fill('2026-09-20');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await ready(page, '/');
    await expect(page.getByRole('region', { name: 'Jetzt wichtig' })).toBeVisible();
    await page
      .getByTestId('widget-todos:next')
      .getByRole('link', { name: 'Heute', exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/\/todos$/);

    await ready(page, '/');
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await page.getByRole('button', { name: 'Karten', exact: true }).click();
    await page.getByRole('switch', { name: 'Jetzt wichtig' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Schließen' }).click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByRole('region', { name: 'Jetzt wichtig' })).toHaveCount(0);
  });

  test('filled home screen (strip, due lists, checklist) passes axe in both themes and densities', async ({
    page,
  }) => {
    await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
    await ready(page, '/todos');
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    await page.getByRole('dialog').getByLabel('Titel').fill('Alt');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
      .click();
    await openEditor(page, page.getByRole('button', { name: /Alt/ }));
    await page.getByLabel('Fällig am').fill('2026-09-20');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const scheme of ['light', 'dark'] as const) {
      for (const density of ['normal', 'compact']) {
        await page.emulateMedia({ colorScheme: scheme });
        await page.addInitScript((d) => localStorage.setItem('tm-density', d), density);
        await ready(page, '/');
        await expect(page.getByRole('region', { name: 'Jetzt wichtig' })).toBeVisible();
        const results = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          results.violations.map((v) => `${v.id}: ${v.help}`),
          `${scheme}/${density}`,
        ).toEqual([]);
      }
    }
  });
});
