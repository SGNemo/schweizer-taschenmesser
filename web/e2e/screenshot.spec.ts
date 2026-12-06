import { expect, test, type Page } from '@playwright/test';
import { pickTool, showPreview } from './helpers';

// Preview modules, tools, connectors and sections are listed only with "In Arbeit anzeigen" (maturity).
test.beforeEach(({ page }) => showPreview(page));

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** The tool is off by default: switch it on in the library, then open it from the toolbar. */
async function openTool(page: Page) {
  await page.goto('/tools');
  const card = page.getByTestId('tool-screenshot');
  await card.getByLabel('Bildschirmfoto einschalten').click();
  await expect(card.getByLabel('Bildschirmfoto einschalten')).toBeChecked();
  return pickTool(page, 'Bildschirmfoto');
}

/** A stand-in for the browser's screen picker: a 320 × 200 canvas as the "screen". */
const fakeScreen = () => {
  navigator.mediaDevices.getDisplayMedia = async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 200;
    const ctx = canvas.getContext('2d')!;
    const paint = () => {
      ctx.fillStyle = '#336699';
      ctx.fillRect(0, 0, 320, 200);
      requestAnimationFrame(paint);
    };
    paint();
    return canvas.captureStream(15);
  };
};

test.describe('Screenshot tool', () => {
  test('is off by default and appears in the library', async ({ page }) => {
    await page.goto('/tools');
    await expect(
      page.getByTestId('tool-screenshot').getByLabel('Bildschirmfoto einschalten'),
    ).not.toBeChecked();
  });

  test('takes a picture, shows it and saves it as a PNG named after the time', async ({ page }) => {
    await page.addInitScript(fakeScreen);
    const sheet = await openTool(page);
    await sheet.getByRole('button', { name: 'Bildschirm aufnehmen' }).click();
    const preview = sheet.getByTestId('screenshot-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('alt', /320 × 200 Pixel/);

    const download = page.waitForEvent('download');
    await sheet.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    expect((await download).suggestedFilename()).toBe('bildschirmfoto-2026-09-29-1000.png');

    await sheet.getByRole('button', { name: 'Verwerfen' }).click();
    await expect(preview).toHaveCount(0);
  });

  test('with the pause ticked it counts down calmly, then takes the picture', async ({ page }) => {
    await page.addInitScript(fakeScreen);
    const sheet = await openTool(page);
    await sheet.getByLabel('Nach 3 Sekunden aufnehmen').check();
    await sheet.getByRole('button', { name: 'Bildschirm aufnehmen' }).click();
    await expect(sheet.getByTestId('screenshot-countdown')).toContainText('Aufnahme in');
    await expect(sheet.getByTestId('screenshot-preview')).toBeVisible({ timeout: 10_000 });
    await expect(sheet.getByTestId('screenshot-countdown')).toHaveCount(0);
  });

  test('the pause can be stopped and nothing is captured', async ({ page }) => {
    await page.addInitScript(fakeScreen);
    const sheet = await openTool(page);
    await sheet.getByLabel('Nach 3 Sekunden aufnehmen').check();
    await sheet.getByRole('button', { name: 'Bildschirm aufnehmen' }).click();
    await sheet.getByRole('button', { name: 'Abbrechen' }).click();
    await expect(sheet.getByText('Nichts aufgenommen.')).toBeVisible({ timeout: 10_000 });
    await expect(sheet.getByTestId('screenshot-preview')).toHaveCount(0);
  });

  test('copies the picture to the clipboard as a PNG', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions are Chromium only');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(fakeScreen);
    const sheet = await openTool(page);
    await sheet.getByRole('button', { name: 'Bildschirm aufnehmen' }).click();
    await sheet.getByRole('button', { name: 'Kopieren' }).click();
    // The write is asynchronous: poll until the clipboard holds the picture.
    await expect
      .poll(() =>
        page
          .evaluate(async () => (await navigator.clipboard.read())[0]?.types[0])
          .catch(() => undefined),
      )
      .toBe('image/png');
  });

  test('a dismissed picker leaves no error, only "Nichts aufgenommen."', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getDisplayMedia = () =>
        Promise.reject(new DOMException('dismissed', 'NotAllowedError'));
    });
    const sheet = await openTool(page);
    await sheet.getByRole('button', { name: 'Bildschirm aufnehmen' }).click();
    await expect(sheet.getByText('Nichts aufgenommen.')).toBeVisible();
    await expect(sheet.getByTestId('screenshot-preview')).toHaveCount(0);
  });

  test('where the device cannot capture, the tool says so and offers no button', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator.mediaDevices, 'getDisplayMedia', { value: undefined });
    });
    const sheet = await openTool(page);
    await expect(sheet.getByTestId('screenshot-unsupported')).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Bildschirm aufnehmen' })).toHaveCount(0);
  });
});

/** The Windows app's native snip, replaced by `core/platform/fakeSnip.ts` in desktop e2e builds. */
test.describe('Screenshot tool: native snip (desktop app)', () => {
  type Snip = {
    answer?: 'done' | 'cancelled' | 'failed';
    copied?: boolean;
    calls: { hideSelf: boolean; texts: { confirm: string } }[];
  };
  const control = (page: Page, patch: Partial<Snip>) =>
    page.evaluate((p) => {
      const w = window as unknown as { __tmSnip?: Snip };
      w.__tmSnip = { calls: [], ...w.__tmSnip, ...p };
    }, patch);
  const calls = (page: Page) =>
    page.evaluate(() => (window as unknown as { __tmSnip?: Snip }).__tmSnip?.calls ?? []);

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
  });

  test('takes a snip: picture on the page, copied toast, Nemo steps aside', async ({ page }) => {
    const sheet = await openTool(page);
    await expect(sheet.getByRole('button', { name: 'Bildschirm aufnehmen' })).toHaveCount(0);
    await sheet.getByTestId('screenshot-take').click();
    const preview = sheet.getByTestId('screenshot-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toHaveAttribute('alt', /2 × 1 Pixel/);
    await expect(preview).toHaveAttribute('data-capture-ms', '1');
    await expect(preview).toHaveAttribute('data-shown-ms', '2');
    await expect(page.getByText('Aufgenommen und in die Zwischenablage kopiert.')).toBeVisible();
    const [call] = await calls(page);
    expect(call).toMatchObject({ hideSelf: true, texts: { confirm: 'Übernehmen' } });
    await expect(sheet.getByTestId('screenshot-take')).toHaveText('Neuer Ausschnitt');
  });

  test('says so when the clipboard did not take the picture', async ({ page }) => {
    const sheet = await openTool(page);
    await control(page, { copied: false });
    await sheet.getByTestId('screenshot-take').click();
    await expect(sheet.getByTestId('screenshot-preview')).toBeVisible();
    await expect(page.getByText(/In die Zwischenablage ging es nicht/)).toBeVisible();
  });

  test('Esc in the overlay leaves "Nichts aufgenommen." and no picture', async ({ page }) => {
    const sheet = await openTool(page);
    await control(page, { answer: 'cancelled' });
    await sheet.getByTestId('screenshot-take').click();
    await expect(sheet.getByText('Nichts aufgenommen.')).toBeVisible();
    await expect(sheet.getByTestId('screenshot-preview')).toHaveCount(0);
  });

  test('with the pause Nemo stays in the picture', async ({ page }) => {
    const sheet = await openTool(page);
    await sheet.getByLabel('Nach 3 Sekunden aufnehmen').check();
    await sheet.getByTestId('screenshot-take').click();
    await expect(sheet.getByTestId('screenshot-countdown')).toContainText('Aufnahme in');
    await expect(sheet.getByTestId('screenshot-preview')).toBeVisible({ timeout: 10_000 });
    const [call] = await calls(page);
    expect(call).toMatchObject({ hideSelf: false });
  });
  test('the global snip key is off, set under Einstellungen → Werkzeuge, and gone with the tool', async ({
    page,
  }) => {
    type Key = { accelerator: string | null; texts: { title: string; copied: string } };
    const lastKey = () =>
      page.evaluate(
        () => (window as unknown as { __tmSnip?: { keys?: Key[] } }).__tmSnip?.keys?.at(-1) ?? null,
      );
    await page.goto('/settings/werkzeuge#tools');
    const field = page.getByTestId('snip-hotkey-record');
    // The tool is off: no key field, and no key is set.
    await expect(page.getByText('Bildschirmfoto', { exact: true }).first()).toBeVisible();
    await expect(field).toHaveCount(0);
    const toolSwitch = page.getByRole('switch', { name: 'Bildschirmfoto', exact: true });
    await toolSwitch.click();
    await expect(toolSwitch).toBeChecked();
    await expect(field).toBeVisible();
    expect((await lastKey())?.accelerator ?? null).toBeNull();
    await field.click();
    await expect(field).toHaveAttribute('data-hotkey-recording', 'true');
    await page.keyboard.press('Control+Shift+KeyY');
    await expect.poll(async () => (await lastKey())?.accelerator).toBe('Ctrl+Shift+Y');
    expect(await lastKey()).toMatchObject({
      texts: { title: 'Bildschirmfoto', copied: 'Ausschnitt liegt in der Zwischenablage.' },
    });
    // Tool off again: the key is released.
    await toolSwitch.click();
    await expect(toolSwitch).not.toBeChecked();
    await expect(field).toHaveCount(0);
    await expect.poll(async () => (await lastKey())?.accelerator).toBeNull();
  });
});
