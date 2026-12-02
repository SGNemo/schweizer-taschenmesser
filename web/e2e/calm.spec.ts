import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enable, openMoreFocus, ready, openAppearanceGroup } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

const html = (page: Page, attr: string) =>
  page.evaluate((a) => document.documentElement.getAttribute(a), attr);

test.describe('Calm display, capture and finding things again', () => {
  test('text size, line spacing and motion are device settings that survive a reload', async ({
    page,
  }) => {
    await ready(page, '/settings/darstellung');
    await openAppearanceGroup(page, 'text');
    await openAppearanceGroup(page, 'motion');
    await page
      .getByRole('group', { name: 'Textgröße' })
      .getByRole('button', { name: 'Sehr groß' })
      .click();
    await page
      .getByRole('group', { name: 'Zeilenabstand' })
      .getByRole('button', { name: 'Luftig' })
      .click();
    await page
      .getByRole('group', { name: 'Bewegung' })
      .getByRole('button', { name: 'Weniger' })
      .click();
    expect(await html(page, 'data-text-size')).toBe('xlarge');
    expect(await html(page, 'data-leading')).toBe('airy');
    expect(await html(page, 'data-motion')).toBe('reduce');

    await page.reload();
    // Applied before the app has started (no flash): the pre-paint script reads the stored choices.
    expect(await html(page, 'data-text-size')).toBe('xlarge');
    expect(await html(page, 'data-leading')).toBe('airy');
    expect(await html(page, 'data-motion')).toBe('reduce');
    const rootSize = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
    expect(rootSize).toBe('24px');

    await openAppearanceGroup(page, 'text');
    await page
      .getByRole('group', { name: 'Textgröße' })
      .getByRole('button', { name: 'Normal' })
      .click();
    expect(await html(page, 'data-text-size')).toBeNull();
  });

  test('QA round 7 H1 (Ü12): "Ruhig" shows "Heute dran" and "Heute geschafft" beside the Heute card; a hidden one stays away', async ({
    page,
  }) => {
    await enable(page, 'routines');
    await enable(page, 'habits');
    await ready(page, '/');
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(page.getByTestId('widget-routines:due')).toBeVisible();
    await expect(page.getByTestId('widget-habits:today')).toBeVisible();
    // hidden in the edit mode: away in "Ruhig" too
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await page
      .getByTestId('widget-habits:today')
      .getByRole('button', { name: 'Ausblenden' })
      .click();
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByTestId('widget-routines:due')).toBeVisible();
    await expect(page.getByTestId('widget-habits:today')).toHaveCount(0);
  });

  test('the calm home view is the default, shows only what starts the day and is undone in one tap', async ({
    page,
  }) => {
    await ready(page, '/');
    // One "Heute" card replaces "Jetzt dran", the plan, the time to the next appointment and the timeline.
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(page.getByTestId('widget-calendar:next')).toHaveCount(0);
    await expect(page.getByTestId('widget-calendar:today')).toHaveCount(0);
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);
    await expect(page.getByTestId('widget-todos:open')).toHaveCount(0);
    await expect(page.getByTestId('home-calm-more')).toContainText('Karten');
    // Ü13 (QA round 7): „Karte hinzufügen…“ is a button
    await expect(
      page.getByTestId('home-calm-more').getByRole('button', { name: 'Karte hinzufügen…' }),
    ).toBeVisible();

    await page.getByRole('button', { name: /^Mehr anzeigen · \d+ Karten$/ }).click();
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    await expect(page.getByTestId('home-calm-more')).toHaveCount(0);
    await page
      .getByRole('group', { name: 'Übersicht' })
      .getByRole('button', { name: 'Ruhig' })
      .click();
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);

    // The choice is also one tap in the settings, in both directions.
    await ready(page, '/settings/darstellung');
    await openAppearanceGroup(page, 'other');
    const group = page.getByRole('group', { name: 'Übersicht' });
    await group.getByRole('button', { name: 'Ruhig' }).click();
    await ready(page, '/');
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);
  });

  test('inbox: a vague capture lands in the inbox and is sorted one thing at a time', async ({
    page,
    isMobile,
  }) => {
    await ready(page, '/');
    // One entry per device (Identity 4.0): the top bar's "Neu" on the desktop, the plus of the bottom bar on the phone.
    await page
      .getByRole('button', {
        name: isMobile ? 'Neu eintragen' : 'Neu: etwas eintragen',
        exact: true,
      })
      .click();
    const box = page.getByRole('textbox', { name: 'Was möchtest du festhalten?' });
    await box.fill('Irgendwas mit Oma klären');
    // Enter only means something once the module states are loaded: the target chip shows that.
    await expect(page.getByTestId('capture-chips')).toContainText('Ziel: ToDos');
    await box.press('Enter');
    await expect(page.getByText('Gespeichert in ToDos')).toBeVisible();

    await ready(page, '/todos');
    await expect(page.getByTestId('todos-inbox')).toContainText(
      '1 Aufgabe liegt im Eingang, noch in keiner Liste.',
    );
    await page.getByRole('button', { name: 'Eingang sortieren' }).click();
    const sorter = page.getByTestId('inbox-sorter');
    await expect(sorter).toContainText('Irgendwas mit Oma klären');
    await sorter.getByRole('button', { name: 'Für heute' }).click();
    await expect(page.getByTestId('inbox-sorter-done')).toContainText(
      'Der Eingang ist leer. Gut gemacht.',
    );
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect(page.getByTestId('todos-inbox')).toHaveCount(0);

    await ready(page, '/');
    await expect(page.getByTestId('widget-todos:next')).toContainText('Irgendwas mit Oma klären');
  });

  test('search remembers what was used and shows it first; the history can be deleted', async ({
    page,
  }, info) => {
    test.skip(info.project.name === 'pixel-7', 'the palette shortcut is a desktop feature');
    await ready(page, '/');
    await page.keyboard.press('Control+k');
    const box = page.getByRole('combobox');
    await box.fill('einst');
    await box.press('Enter');
    await expect(page).toHaveURL(/\/settings/);

    await ready(page, '/');
    await page.keyboard.press('Control+k');
    const first = page.getByRole('option').first();
    await expect(first).toContainText('Einstellungen');
    await expect(first).toContainText('Zuletzt benutzt');

    await page.keyboard.press('Escape');
    await ready(page, '/settings/barrierefreiheit');
    await openMoreFocus(page);
    await page.getByRole('button', { name: 'Verlauf löschen' }).click();
    await expect(page.getByText('Verlauf gelöscht.')).toBeVisible();
    await ready(page, '/');
    await page.keyboard.press('Control+k');
    await expect(page.getByRole('option').first()).not.toContainText('Zuletzt benutzt');
  });

  test('has no accessibility violations in the display settings', async ({ page }) => {
    await ready(page, '/settings/darstellung');
    await openAppearanceGroup(page, 'text');
    await expect(page.getByRole('group', { name: 'Zeilenabstand' })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
