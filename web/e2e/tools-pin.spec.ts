import { expect, test, devices } from '@playwright/test';
// Pinned tools on the overview (feature "Werkzeuge anpinnen"): pinned at the tool, a chip bar on the overview,
// reordered by a long press and drag on a phone (Android), kept over a reload.
import { pickTool, ready } from './helpers';
test.use({ ...devices['Pixel 7'] });
test('phone: pin two tools, long-press drag reorders, survives reload', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  await ready(page, '/');
  for (const name of ['Rechner', 'Timer & Stoppuhr']) {
    const d = await pickTool(page, name);
    const pin = d.getByTestId('tool-pin');
    await expect(pin).toBeVisible();
    await pin.tap();
    await expect(pin).toHaveAttribute('data-pinned', '');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  const chips = page.getByTestId('pinned-tools').locator('[data-pinned-tool]');
  await expect(chips).toHaveCount(2);
  const order = () =>
    chips.evaluateAll((els) => els.map((e) => e.getAttribute('data-pinned-tool')));
  const before = await order();
  // long press (> 250 ms) on the second chip, then move it onto the first: touch sensor of dnd-kit
  const a = (await chips.nth(1).boundingBox())!;
  const b = (await chips.nth(0).boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const at = (x: number, y: number) => [{ x, y, id: 1 }];
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: at(a.x + a.width / 2, a.y + a.height / 2),
  });
  await page.waitForTimeout(400);
  for (let i = 1; i <= 10; i++) {
    const x = a.x + a.width / 2 + ((b.x + 4 - (a.x + a.width / 2)) * i) / 10;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at(x, a.y + a.height / 2),
    });
    await page.waitForTimeout(30);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(order).toEqual([before[1], before[0]]);
  // stored: the bar no longer holds an order of its own
  await expect(page.getByTestId('pinned-tools')).not.toHaveAttribute('data-saving');
  await page.reload();
  await expect(chips).toHaveCount(2);
  await expect.poll(order).toEqual([before[1], before[0]]);
  // a tap opens the tool
  await chips.first().tap();
  await expect(page.getByRole('dialog')).toBeVisible();
});
