import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * Pictures round 2, package 4 (docs/design/pictures-round-2/handoff/4-calendar.md): the calendar card "Heute & Morgen"
 * shows no scene in the wide place – its list gets the card's whole width (before: 357 px beside the birds) – and keeps
 * the strip at the foot of a one-column card. With ToDos on the card is folded into the ToDo card, so ToDos are off.
 */
const CARD = '[data-testid="widget-calendar:today"]';

async function todosOff(page: Page) {
  await page.goto('/library');
  const toggle = page
    .getByTestId('module-todos')
    .getByRole('switch', { name: /einschalten|ausschalten/ });
  await expect(toggle).toBeEnabled();
  if (await toggle.isChecked()) await toggle.click();
  await expect(toggle).not.toBeChecked();
}

async function addEvent(page: Page, title: string, time: string) {
  await ready(page, '/calendar?new=1');
  await page.getByLabel('Titel').fill(title);
  await page.getByLabel('Beginn').fill(time);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-09-29T09:30:00'));
  await showAllWidgets(page);
  await todosOff(page);
  await addEvent(page, 'Zahnarzt', '14:00');
  await ready(page, '/');
}

test.describe('desktop, 1920', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });
  test('the wide card has no scene and its list takes the card’s content width', async ({
    page,
  }) => {
    await setUp(page);
    const card = page.locator(CARD);
    await expect(card).toHaveAttribute('data-wide-place', '');
    await expect(card).not.toHaveAttribute('data-picture', /.*/);
    await expect(card.getByText('Zahnarzt')).toBeVisible();
    await expect(card.locator('[data-card-picture]')).toHaveCount(0);
    const { list, content } = await card.evaluate((el) => {
      const section = el.querySelector('section')!;
      const body = el.querySelector('[class*="todayRow"]')!;
      const cs = getComputedStyle(section);
      return {
        list: body.getBoundingClientRect().width,
        content: section.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight),
      };
    });
    expect(list).toBeGreaterThan(357);
    expect(Math.abs(list - content)).toBeLessThan(2);
    // the panorama keeps its birds
    await expect(page.getByTestId('panorama').locator('[data-spot="wire"]')).toHaveCount(1);
  });
});

test.describe('phone, 412', () => {
  test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
  test('the card keeps its strip (kind scene)', async ({ page }) => {
    await setUp(page);
    const card = page.locator(CARD);
    await expect(card).not.toHaveAttribute('data-wide-place', /.*/);
    await expect(card).toHaveAttribute('data-picture', 'scene');
    await expect(card.locator('[data-card-picture]')).toHaveCount(1);
  });
});
