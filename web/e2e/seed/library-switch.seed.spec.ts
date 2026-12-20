import { expect } from '@playwright/test';
import { test } from './helpers';
import { openPage, PHONE, startSeeded } from './guards';

/**
 * QA 8 O10 (T4-O18, T5-F14, T6-10, T7-04): the library switch is named after its module (the state is aria-checked,
 * as in Einstellungen → Module), is a 44 px target, the head counts "x von n an", and the rows carry no grey sketch
 * bars that read as a loading state.
 */
test.use({ seeded: { scale: 'small', preview: true } });

for (const [name, viewport, phone] of [
  ['1440', { width: 1440, height: 900 }, false],
  ['412', PHONE, true],
] as const) {
  test(`library at ${name}: switch name and size, count and no sketch bars`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await startSeeded(page, { phone });
    await openPage(page, '/library');
    const card = page.getByTestId('module-todos');
    const sw = card.getByRole('switch');
    // Every module is on in the seed: the state is aria-checked, the name is the plain module name of the row.
    await expect(sw).toHaveAttribute('aria-checked', 'true');
    const moduleName = (await card.locator('[data-card-name]').textContent())?.trim() ?? '';
    expect(moduleName).not.toBe('');
    await expect(sw).toHaveAccessibleName(moduleName);
    // A 44 px target in both directions.
    const box = await sw.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    await expect(page.getByTestId('library-figures')).toContainText(/\d+ von \d+ an/);
    await expect(page.getByTestId('library-figures')).not.toContainText('verfügbar');
    await expect(page.getByTestId('widget-miniature')).toHaveCount(0);
  });
}
