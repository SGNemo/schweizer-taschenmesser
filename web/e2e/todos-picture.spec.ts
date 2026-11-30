import { expect, test, type Locator, type Page } from '@playwright/test';
import { ready } from './helpers';

/**
 * Pictures round 2, package 2 (handoff 2 "Tests" 1, 5): the lake on the ToDos page – at 1920 above the open ToDo
 * (the column's width × 250), beside the list once the detail is closed (340 × 250), at 412 a 120 px strip after
 * „Als Nächstes“ – and its caption's contrast on the page background in both themes (≥ 4.5 : 1, on the colours the
 * browser paints).
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

async function addTodo(page: Page, title: string) {
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  await page.getByRole('dialog').getByLabel('Titel').fill(title);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: title })).toBeVisible();
}

/** Two ToDos, one ticked: the caption reads „1 heute erledigt“. */
async function seed(page: Page) {
  await ready(page, '/todos');
  await addTodo(page, 'Formular ausfüllen');
  await addTodo(page, 'Bücher zurückbringen');
  await page.getByRole('checkbox', { name: 'Bücher zurückbringen' }).click();
}

/** The caption's ink against the first painted background behind it, both as the browser paints them (sRGB). */
async function contrast(caption: Locator): Promise<number> {
  return caption.evaluate((el) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const rgba = (css: string) => {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = css;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255] as const;
    };
    let bg: readonly [number, number, number, number] | undefined;
    for (let n: Element | null = el; n && !bg; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && rgba(c)[3] > 0.99) bg = rgba(c);
    }
    bg ??= rgba(getComputedStyle(document.body).backgroundColor);
    const ink = rgba(getComputedStyle(el).color);
    // ink with alpha over the background
    const over = [0, 1, 2].map((i) => ink[i]! * ink[3] + bg![i]! * (1 - ink[3]));
    const lum = (c: readonly number[]) => {
      const [r, g, b] = c.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };
    const [a, b] = [lum(over), lum(bg)];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });
}

test.describe('the lake on the ToDos page, 1920', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('above the open ToDo, then beside the list; the caption reads in both themes', async ({
    page,
  }) => {
    await seed(page);
    const aside = page.locator('main aside');
    const box = page.getByTestId('todos-picture');
    await expect(box).toHaveCount(1);
    await expect(box).toHaveAttribute('data-place', 'aside');
    await expect(aside.getByTestId('todos-picture')).toBeVisible();
    const pic = box.getByTestId('card-picture');
    await expect(pic.locator('svg')).toBeVisible();
    const p = (await pic.boundingBox())!;
    const col = (await aside.getByTestId('todos-picture').boundingBox())!;
    expect(Math.round(p.height)).toBe(250);
    expect(Math.round(p.width)).toBe(Math.round(col.width));
    const caption = box.getByTestId('todos-picture-caption');
    await expect(caption).toHaveText(/1 heute erledigt\s*Erledigt ansehen/);
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      expect(await contrast(caption.locator('span'))).toBeGreaterThanOrEqual(4.5);
      expect(await contrast(caption.getByRole('link'))).toBeGreaterThanOrEqual(4.5);
    }
    const link = (await caption.getByRole('link').boundingBox())!;
    expect(link.height).toBeGreaterThanOrEqual(44);

    // closed detail: the 340 × 250 panel beside the list
    await aside.getByRole('button', { name: /schließen/i }).click();
    await expect(page.locator('main aside')).toHaveCount(0);
    await expect(box).toHaveAttribute('data-place', 'beside');
    const q = (await box.getByTestId('card-picture').boundingBox())!;
    expect(Math.round(q.width)).toBe(340);
    expect(Math.round(q.height)).toBe(250);
    const row = (await page.getByRole('checkbox', { name: 'Formular ausfüllen' }).boundingBox())!;
    expect(q.x).toBeGreaterThan(row.x);

    // the link opens the tab „Erledigt“, where it is not shown
    await caption.getByRole('link').click();
    await expect(page).toHaveURL(/view=done/);
    await expect(caption).toHaveText('1 heute erledigt');

    // the board shows no picture
    await page.goto('/todos?view=board');
    await expect(page.getByRole('heading', { name: 'ToDos' })).toBeVisible();
    await expect(page.getByTestId('todos-picture')).toHaveCount(0);
  });
});

test.describe('the lake on the ToDos page, 412', () => {
  test.use({ viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true });

  test('a 120 px strip after „Als Nächstes“, full width, its caption under it', async ({
    page,
  }) => {
    await seed(page);
    const box = page.getByTestId('todos-picture');
    await expect(box).toHaveAttribute('data-place', 'strip');
    const pic = box.getByTestId('card-picture');
    await expect(pic.locator('svg')).toBeVisible();
    const p = (await pic.boundingBox())!;
    const next = (await page.getByTestId('today-card').boundingBox())!;
    expect(Math.round(p.height)).toBe(120);
    expect(Math.abs(p.width - next.width)).toBeLessThanOrEqual(1);
    expect(p.y).toBeGreaterThanOrEqual(next.y + next.height);
    const caption = box.getByTestId('todos-picture-caption');
    await expect(caption).toContainText('1 heute erledigt');
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      expect(await contrast(caption.locator('span'))).toBeGreaterThanOrEqual(4.5);
    }
  });
});
