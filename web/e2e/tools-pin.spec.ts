import { expect, test, devices } from '@playwright/test';
// Pinned tools on the overview (feature "Werkzeuge anpinnen"): pinned at the tool, a chip bar on the overview,
// reordered by a long press and drag on a phone (Android), kept over a reload.
import { frames, pickTool, ready } from './helpers';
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
  // eslint-disable-next-line no-restricted-syntax -- a long press is held time (the touch sensor arms after 250 ms)
  await page.waitForTimeout(400);
  for (let i = 1; i <= 10; i++) {
    const x = a.x + a.width / 2 + ((b.x + 4 - (a.x + a.width / 2)) * i) / 10;
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: at(x, a.y + a.height / 2),
    });
    await frames(page, 1);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(order).toEqual([before[1], before[0]]);
  // stored: the bar no longer holds an order of its own
  await expect(page.getByTestId('pinned-tools')).not.toHaveAttribute('data-saving');
  await page.reload();
  await expect(chips).toHaveCount(2);
  await expect.poll(order).toEqual([before[1], before[0]]);
  // a tap starts the tool on its own: no toolbox list, the first field has the focus
  const first = (await order())[0];
  await chips.first().tap();
  const launch = page.getByTestId('tool-launch');
  await expect(launch).toBeVisible();
  await expect(launch).toHaveAttribute('data-tool', first!);
  await expect(page.getByRole('navigation', { name: 'Werkzeugliste' })).toHaveCount(0);
  // calculator: the expression field; timer: the minutes field
  const field = launch.getByRole(first === 'calc' ? 'textbox' : 'spinbutton').first();
  await expect(field).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('tool-launch')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(chips).toHaveCount(2);
});

test('desktop: Enter on a chip starts the tool in its first field, Escape closes it', async ({
  page,
}) => {
  await ready(page, '/');
  const d = await pickTool(page, 'Rechner');
  await d.getByTestId('tool-pin').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const chip = page.getByTestId('pinned-tools').locator('[data-pinned-tool="calc"]');
  await chip.focus();
  await page.keyboard.press('Enter');
  const launch = page.getByTestId('tool-launch');
  await expect(launch).toBeVisible();
  await expect(launch.getByRole('textbox').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(launch).toHaveCount(0);
  // back on the overview, on the chip it came from
  await expect(chip).toBeFocused();
});
