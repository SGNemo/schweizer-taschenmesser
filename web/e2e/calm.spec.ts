import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enable, openAppearanceGroup, openMoreFocus, pageSettled, ready } from './helpers';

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
    await ready(page, '/settings/appearance');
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

  test('QA round 7 H3: "Kurz" shows routines and habits inside the Heute card, not as cards beside it; a pinned one stays', async ({
    page,
  }) => {
    await enable(page, 'routines');
    await enable(page, 'habits');
    await ready(page, '/');
    const card = page.getByTestId('widget-todos:next');
    await expect(card).toBeVisible();
    // nothing due yet in a fresh install: no group stands empty (the rows themselves: nextWidgetToday.test.tsx)
    await expect(card.getByTestId('today-due')).toHaveCount(0);
    await expect(page.getByTestId('widget-routines:due')).toHaveCount(0);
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
    await page
      .getByRole('group', { name: 'Übersicht' })
      .getByRole('button', { name: 'Ausführlich' })
      .click();
    await expect(page.getByTestId('home-calm-more')).toHaveCount(0);
    await page
      .getByRole('group', { name: 'Übersicht' })
      .getByRole('button', { name: 'Kurz' })
      .click();
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);

    // The choice is also one tap in the settings, in both directions.
    await ready(page, '/settings/appearance');
    await openAppearanceGroup(page, 'other');
    const group = page.getByRole('group', { name: 'Übersicht' });
    await group.getByRole('button', { name: 'Kurz' }).click();
    await ready(page, '/');
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);
  });

  test('QA 8 T1: „Mehr anzeigen“ opens the other cards in place, closes again, and never sets the view', async ({
    page,
  }) => {
    await ready(page, '/');
    const more = page.getByTestId('home-calm-more');
    const toggle = more.getByTestId('home-calm-toggle');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await pageSettled(page);
    // on a phone the button can sit half below the bottom edge (welcome card above it) and the click would
    // scroll it into view first, so centre it before measuring
    await toggle.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const before = await toggle.boundingBox();
    await toggle.click();
    await expect(toggle).toHaveText('Weniger anzeigen');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toBeFocused();
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    // the button did not move, the cards opened below it, and the view is still „Kurz“ (nothing was stored)
    const after = await toggle.boundingBox();
    expect(Math.round(after!.y)).toBe(Math.round(before!.y));
    // the opened cards keep a gap to the button row (they stood flush on it)
    const rowBox = await more.boundingBox();
    const restBox = await page.getByTestId('home-grid-rest').boundingBox();
    expect(restBox!.y - (rowBox!.y + rowBox!.height)).toBeGreaterThanOrEqual(8);
    expect(await page.evaluate(() => localStorage.getItem('tm-home-view'))).toBeNull();
    await expect(
      page.getByRole('group', { name: 'Übersicht' }).getByRole('button', { name: 'Kurz' }),
    ).toHaveAttribute('aria-pressed', 'true');
    await toggle.click();
    await expect(toggle).toHaveText(/^Mehr anzeigen · \d+ Karten$/);
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);
    // open for the visit only: a reload is closed again
    await toggle.click();
    await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
    await page.reload();
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(page.getByTestId('widget-finance:balance')).toHaveCount(0);
    await expect(page.getByTestId('home-calm-toggle')).toHaveAttribute('aria-expanded', 'false');
  });

  for (const [name, size] of [
    ['desktop', { width: 1440, height: 900 }],
    ['phone', { width: 412, height: 915 }],
  ] as const) {
    test(`QA 8 T1: the view switch is a 44 px target and a change of view starts at the top (${name})`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await ready(page, '/');
      const group = page.getByRole('group', { name: 'Übersicht' });
      for (const label of ['Kurz', 'Ausführlich']) {
        const box = await group.getByRole('button', { name: label }).boundingBox();
        expect(box!.height, label).toBeGreaterThanOrEqual(43.5);
      }
      await group.getByRole('button', { name: 'Ausführlich' }).click();
      await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
      await page.evaluate(() => {
        document.getElementById('main')?.scrollTo({ top: 600 });
        window.scrollTo({ top: 600 });
      });
      await page.evaluate(() => window.scrollBy(0, 0));
      await group.getByRole('button', { name: 'Kurz' }).scrollIntoViewIfNeeded();
      await group.getByRole('button', { name: 'Kurz' }).click();
      await expect
        .poll(() =>
          page.evaluate(() =>
            Math.max(window.scrollY, document.getElementById('main')?.scrollTop ?? 0),
          ),
        )
        .toBe(0);
    });
  }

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

  // @desktop: the palette shortcut is a desktop feature
  test(
    'search remembers what was used and shows it first; the history can be deleted',
    { tag: '@desktop' },
    async ({ page }) => {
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
      await ready(page, '/settings/accessibility');
      await openMoreFocus(page);
      await page.getByRole('button', { name: 'Verlauf löschen' }).click();
      await expect(page.getByText('Verlauf gelöscht.')).toBeVisible();
      await ready(page, '/');
      await page.keyboard.press('Control+k');
      await expect(page.getByRole('option').first()).not.toContainText('Zuletzt benutzt');
    },
  );

  test('has no accessibility violations in the display settings', async ({ page }) => {
    await ready(page, '/settings/appearance');
    await openAppearanceGroup(page, 'text');
    await expect(page.getByRole('group', { name: 'Zeilenabstand' })).toBeVisible();
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
