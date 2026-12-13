import { expect, test, type Page, type Request } from '@playwright/test';
import { backSettled, dismissNotices, enable, ready, showPreview } from './helpers';

/**
 * Uhr, package 4: "Wetter bei Orten zeigen". Off by default (no request at all); on, each city of the offline table
 * gets the weather now from one lean request with its rounded position (never the place's name); a bare zone gets the
 * calm "kein Wetter" line. Network mocked.
 */
test.use({ timezoneId: 'Europe/Berlin' });

const asked: Request[] = [];

test.beforeEach(async ({ page }) => {
  asked.length = 0;
  await page.clock.setFixedTime(new Date('2026-01-15T12:00:00+01:00'));
  await page.route('**://*.open-meteo.com/**', (route) => {
    asked.push(route.request());
    return route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ current: { temperature_2m: 7.4, weather_code: 3, is_day: 1 } }),
    });
  });
  await showPreview(page);
  await dismissNotices(page);
  await enable(page, 'clock');
});

async function addPlace(page: Page, query: string, hit: string) {
  await page.goto('/clock?new=1');
  const dialog = page.getByRole('dialog', { name: 'Ort eintragen' });
  await dialog.getByLabel('Stadt oder Zeitzone').fill(query);
  await dialog.getByTestId('clock-hit').filter({ hasText: hit }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await backSettled(page);
}

async function weatherOn(page: Page) {
  await ready(page, '/settings/modules/clock');
  const toggle = page.getByLabel('Wetter bei Orten zeigen');
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
}

test('off by default: the clock asks nothing and shows no weather', async ({ page }) => {
  await addPlace(page, 'Tokio', 'Tokio');
  await expect(page.getByTestId('clock-place')).toContainText('Tokio');
  // eslint-disable-next-line no-restricted-syntax -- absence: no weather request may follow
  await page.waitForTimeout(500);
  await expect(page.getByTestId('clock-weather')).toHaveCount(0);
  expect(asked).toHaveLength(0);
});

test('on, but the weather requests are off (Verbindungen → Wetter): still nothing is asked', async ({
  page,
}) => {
  await addPlace(page, 'Tokio', 'Tokio');
  await ready(page, '/settings/connections');
  const weather = page.getByRole('switch', { name: 'Wetter auf der Übersicht' });
  await weather.click();
  await expect(weather).not.toBeChecked();
  await weatherOn(page);
  await page.goto('/clock');
  await expect(page.getByTestId('clock-place')).toContainText('Tokio');
  // eslint-disable-next-line no-restricted-syntax -- absence: no weather request may follow
  await page.waitForTimeout(500);
  await expect(page.getByTestId('clock-weather')).toHaveCount(0);
  expect(asked).toHaveLength(0);
});

test('on: a city shows icon, temperature and word; a zone gets the calm line', async ({ page }) => {
  await addPlace(page, 'Tokio', 'Tokio');
  await addPlace(page, 'America/Boise', 'Boise');
  await weatherOn(page);
  await page.goto('/clock');

  const tokyo = page.getByTestId('clock-place').filter({ hasText: 'Tokio' });
  await expect(tokyo.getByTestId('clock-weather')).toHaveText('7° · bedeckt');
  await expect(tokyo.getByTestId('clock-weather').locator('svg')).toHaveCount(1);
  const zone = page.getByTestId('clock-place').filter({ hasText: 'Boise' });
  await expect(zone.getByTestId('clock-weather')).toHaveText('Kein Wetter für diesen Ort');

  // One lean request: the rounded position only, nothing hourly, never the place's name.
  expect(asked).toHaveLength(1);
  const url = new URL(asked[0]!.url());
  expect(url.searchParams.get('latitude')).toBe('35.7');
  expect(url.searchParams.get('current')).toBe('temperature_2m,weather_code,is_day');
  expect(url.searchParams.has('hourly')).toBe(false);
  expect(asked[0]!.url()).not.toMatch(/tok/i);

  // Within the hour a second visit asks nothing again.
  await page.reload();
  await expect(tokyo.getByTestId('clock-weather')).toHaveText('7° · bedeckt');
  expect(asked).toHaveLength(1);
});

test('a failed request leaves a calm line and is not repeated at once', async ({ page }) => {
  await page.unroute('**://*.open-meteo.com/**');
  await page.route('**://*.open-meteo.com/**', (route) => {
    asked.push(route.request());
    return route.abort();
  });
  await addPlace(page, 'New York', 'New York');
  await weatherOn(page);
  await page.goto('/clock');
  await expect(page.getByTestId('clock-weather')).toHaveText('Wetter gerade nicht abrufbar');
  await page.reload();
  await expect(page.getByTestId('clock-weather')).toHaveText('Wetter gerade nicht abrufbar');
  expect(asked).toHaveLength(1);
});

test('412 px: the weather line fits, no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 900 });
  await addPlace(page, 'Rio', 'Rio de Janeiro');
  await weatherOn(page);
  await page.goto('/clock');
  await expect(page.getByTestId('clock-weather')).toHaveText('7° · bedeckt');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
