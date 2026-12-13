import { expect, type Page } from '@playwright/test';
import { animationsDone, frames, pageSettled, test } from './helpers';
import { startSeeded } from './guards';

/**
 * The panorama "Mein Tag" in the overview's head is never painted stale after its box changes (sidebar folding,
 * window resize): at every ResizeObserver callback on the box, the svg's viewBox already has the box's aspect ratio
 * (`ui/scene/useBox.ts` draws every changed box in the same frame, before the paint). Before, the old drawing was
 * stretched into the new box for one frame. A jump of the window (≥ 200 px: fullscreen, maximise) is the exception:
 * the page comes first and the picture follows after the first paint (fix "fullscreen in three steps", 2026-12), so
 * there only the drawing after that is checked.
 */
test.use({
  viewport: { width: 1440, height: 900 },
  seeded: { scale: 'medium', desktop: true, preview: true },
});

interface Sample {
  box: number;
  view: number;
}

async function calls(page: Page): Promise<number> {
  return page.evaluate(() => (window as unknown as { __pano: unknown[] }).__pano.length);
}

test('the panorama is drawn for its new box in the very frame it changes', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('tm-home-view', 'all');
    localStorage.setItem('tm-pictures', 'playful');
  });
  await startSeeded(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  const pano = page.getByTestId('panorama');
  await expect(pano).toBeVisible();
  await expect(pano.locator(':scope > svg')).toHaveAttribute('viewBox', /.+/);
  await pageSettled(page);

  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="panorama"]')!;
    const samples: { box: number; view: number }[] = [];
    (window as unknown as { __pano: typeof samples }).__pano = samples;
    new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const svg = el.querySelector(':scope > svg')!;
      const vb = svg
        .getAttribute('viewBox')!
        .split(/[\s,]+/)
        .map(Number);
      samples.push({ box: r.width / r.height, view: vb[2] / vb[3] });
    }).observe(el);
  });
  await frames(page); // the observer's first call

  const stale = async () =>
    (await page.evaluate(() => (window as unknown as { __pano: Sample[] }).__pano)).filter(
      (s) => Math.abs(s.view / s.box - 1) > 0.002,
    );
  const steps: [string, () => Promise<void>][] = [
    ['collapse', () => page.getByRole('button', { name: 'Einklappen' }).click()],
    ['expand', () => page.getByRole('button', { name: 'Seitenleiste ausklappen' }).click()],
    ['resize step', () => page.setViewportSize({ width: 1380, height: 900 })],
  ];
  for (const [name, act] of steps) {
    const before = await calls(page);
    await act();
    await expect.poll(() => calls(page), { message: name }).toBeGreaterThan(before);
    // the box has stopped changing (the sidebar's width change is over)
    await animationsDone(page);
    await frames(page);
    expect(await stale(), `${name}: stale samples`).toEqual([]);
  }

  // A jump: the picture is drawn for the new box right after the first paint.
  await page.setViewportSize({ width: 1180, height: 900 });
  await expect
    .poll(() =>
      page.evaluate(() => {
        const el = document.querySelector('[data-testid="panorama"]')!;
        const r = el.getBoundingClientRect();
        const vb = el
          .querySelector(':scope > svg')!
          .getAttribute('viewBox')!
          .split(/[\s,]+/)
          .map(Number);
        return Math.abs(vb[2] / vb[3] / (r.width / r.height) - 1) <= 0.002;
      }),
    )
    .toBe(true);
});
