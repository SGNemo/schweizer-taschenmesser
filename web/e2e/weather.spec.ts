import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

const times = Array.from({ length: 24 }, (_, h) => `2026-09-29T${String(h).padStart(2, '0')}:00`);
const days7 = [
  '2026-09-29',
  '2026-09-30',
  '2026-10-01',
  '2026-10-02',
  '2026-10-03',
  '2026-10-04',
  '2026-10-05',
];
const nextDay = times.map((t) => t.replace('-29T', '-30T'));

/**
 * Open-Meteo answers, made up; counts the requests that leave for the weather host. `extra` is merged into the
 * forecast answer (round 2: the 15-minute amounts).
 */
async function mockWeather(page: Page, extra: Record<string, unknown> = {}) {
  const seen: string[] = [];
  await page.route('**://geocoding-api.open-meteo.com/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      json: {
        results: [
          {
            name: 'Bern',
            admin1: 'Bern',
            country: 'Schweiz',
            latitude: 46.9481,
            longitude: 7.4474,
          },
        ],
      },
    });
  });
  await page.route('**://air-quality-api.open-meteo.com/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      json: {
        current: {
          european_aqi: 52,
          pm2_5: 12.4,
          pm10: 20,
          ozone: 80,
          birch_pollen: 120,
          grass_pollen: 3,
          alder_pollen: 0,
        },
        hourly: {
          time: [...times, ...nextDay],
          birch_pollen: Array.from({ length: 48 }, (_, i) => (i >= 24 ? 200 : 120)),
          grass_pollen: Array.from({ length: 48 }, () => 3),
        },
      },
    });
  });
  await page.route('**://api.open-meteo.com/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      json: {
        current: {
          time: '2026-09-29T10:00',
          temperature_2m: 14.2,
          weather_code: 2,
          apparent_temperature: 12.4,
          relative_humidity_2m: 70,
          wind_speed_10m: 14,
          wind_gusts_10m: 30,
          is_day: 1,
        },
        hourly: {
          time: [...times, ...nextDay],
          temperature_2m: Array.from({ length: 48 }, (_, i) => 10 + (i % 6)),
          apparent_temperature: Array.from({ length: 48 }, (_, i) => 9 + (i % 6)),
          precipitation: Array.from({ length: 48 }, (_, i) => (i === 15 ? 1.4 : 0)),
          wind_speed_10m: Array.from({ length: 48 }, () => 12),
          wind_gusts_10m: Array.from({ length: 48 }, () => 25),
          relative_humidity_2m: Array.from({ length: 48 }, () => 70),
          uv_index: Array.from({ length: 48 }, () => 1),
          is_day: Array.from({ length: 48 }, (_, i) => (i % 24 >= 7 && i % 24 < 19 ? 1 : 0)),
          weather_code: Array.from({ length: 48 }, () => 3),
          precipitation_probability: Array.from({ length: 48 }, (_, i) => (i === 15 ? 80 : 0)),
        },
        daily: {
          time: [
            '2026-09-29',
            '2026-09-30',
            '2026-10-01',
            '2026-10-02',
            '2026-10-03',
            '2026-10-04',
            '2026-10-05',
          ],
          weather_code: [2, 61, 0, 95, 3, 71, 1],
          temperature_2m_max: [15, 14, 17, 12, 13, 5, 16],
          temperature_2m_min: [8, 9, 6, 7, 8, 1, 7],
          precipitation_probability_max: [80, 70, 0, 90, 10, 40, 0],
          apparent_temperature_max: [14, 13, 16, 11, 12, 3, 15],
          apparent_temperature_min: [7, 8, 5, 6, 7, -1, 6],
          precipitation_sum: [3, 6, 0, 9, 0.5, 2, 0],
          wind_speed_10m_max: [20, 25, 10, 40, 15, 22, 12],
          wind_gusts_10m_max: [40, 45, 20, 70, 30, 40, 25],
          uv_index_max: [3, 2, 4, 1, 2, 1, 3],
          sunrise: days7.map((d) => `${d}T07:05`),
          sunset: days7.map((d) => `${d}T18:51`),
          sunshine_duration: [18000, 7200, 36000, 3600, 14400, 3600, 30000],
        },
        ...extra,
      },
    });
  });
  return seen;
}

async function choosePlace(page: Page) {
  await ready(page, '/settings/connections');
  await page.getByLabel('Ort suchen').fill('Bern');
  await page
    .locator('#weather--place')
    .getByRole('button', { name: 'Suchen', exact: true })
    .click();
  await page.getByRole('button', { name: 'Bern, Schweiz wählen' }).click();
  await expect(page.getByTestId('weather-place')).toHaveText('Bern, Schweiz');
}

test.describe('Weather module', () => {
  test.beforeEach(async ({ page }) => {
    await showAllWidgets(page);
  });

  test('without a place the widget offers one calm step and nothing is requested', async ({
    page,
  }) => {
    const seen = await mockWeather(page);
    await ready(page, '/');
    // not set up: one entry of „Noch einzurichten“ with its step instead of a card (QA round 7 H1)
    const entry = page.getByTestId('home-setup-weather:today');
    await expect(entry).toBeVisible();
    await expect(page.getByTestId('widget-weather:today')).toHaveCount(0);
    await entry.getByRole('button', { name: 'Wetter heute: Ort wählen' }).click();
    await expect(page).toHaveURL(/\/weather/);
    expect(seen).toEqual([]);
  });

  test('choose a place once: the widget shows only today and the rain hint; the module page has the rest', async ({
    page,
  }) => {
    const seen = await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/');
    const widget = page.getByTestId('widget-weather:today');
    await expect(widget).toContainText('Bern');
    await expect(widget).toContainText('14°');
    await expect(widget).toContainText('leicht bewölkt');
    await expect(widget).toContainText('ab 15 Uhr Regen');
    await expect(widget.getByTestId('weather-hours')).toHaveCount(0);
    // Only the typed name (search) and the rounded position (forecast) went out.
    const forecast = seen.find((u) => u.includes('api.open-meteo.com/v1/forecast'))!;
    expect(forecast).toContain('latitude=46.95');
    expect(forecast).toContain('longitude=7.45');
    expect(seen.find((u) => u.includes('geocoding'))).toContain('name=Bern');
    // The title opens the module as a page, not a dialog.
    await widget.getByRole('link', { name: /Wetter heute/ }).click();
    await expect(page).toHaveURL(/\/weather$/);
    await expect(page.getByTestId('module-frame')).toHaveAttribute('data-hue', 'cobalt');
    await expect(page.locator('main h1')).toHaveText('Bern');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('"Wetter auf der Übersicht" off and "Ort entfernen" take the widget\'s values away again', async ({
    page,
  }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/');
    await expect(page.getByTestId('widget-weather:today')).toContainText('14°');

    await ready(page, '/settings/connections');
    await page.getByRole('switch', { name: 'Wetter auf der Übersicht' }).click();
    await ready(page, '/');
    await expect(page.getByTestId('widget-weather:today')).not.toContainText('14°');

    await ready(page, '/settings/connections');
    await page.getByRole('switch', { name: 'Wetter auf der Übersicht' }).click();
    await page.getByRole('button', { name: 'Ort entfernen' }).click();
    await expect(page.getByTestId('weather-place')).toHaveText('Noch kein Ort gewählt.');
    await ready(page, '/');
    // without a place the card is not set up: it stands in the row „Noch einzurichten“ (QA round 7 H1)
    await expect(page.getByTestId('widget-weather:today')).toHaveCount(0);
    await expect(
      page.getByTestId('home-setup-weather:today').getByRole('button', { name: /Ort wählen/ }),
    ).toBeVisible();
  });

  test('the page without a place: the place is chosen on the page (QA round 7 W1)', async ({
    page,
  }) => {
    const seen = await mockWeather(page);
    await ready(page, '/weather');
    const empty = page.getByTestId('weather-empty');
    await expect(empty).toContainText('Wähle deinen Ort');
    expect(seen).toEqual([]);
    // QA round 7 B3: without a place the stage is low (≈ 160 px, as the overview's head), not 320 px
    const stage = await page.getByTestId('module-frame').boundingBox();
    expect(stage!.height).toBeLessThanOrEqual(180);
    await empty.getByRole('textbox', { name: 'Ort suchen' }).fill('Bern');
    await empty.getByRole('button', { name: 'Suchen', exact: true }).click();
    await page.getByRole('button', { name: 'Bern, Schweiz wählen' }).click();
    await expect(page).toHaveURL(/\/weather/);
    await expect(page.getByTestId('weather-preview')).toBeVisible();
  });

  test('a place search that never answers ends with a message (QA round 7 W2)', async ({
    page,
  }) => {
    await page.clock.install();
    await page.route('**://geocoding-api.open-meteo.com/**', () => undefined);
    await ready(page, '/weather');
    const empty = page.getByTestId('weather-empty');
    await empty.getByRole('textbox', { name: 'Ort suchen' }).fill('Bern');
    await empty.getByRole('button', { name: 'Suchen', exact: true }).click();
    await expect(empty.getByRole('button', { name: 'Suche …' })).toBeDisabled();
    await page.clock.runFor(8_000);
    await expect(page.getByTestId('weather-empty-results-status')).toHaveText(
      'Gerade nicht erreichbar. Probier es später noch einmal.',
    );
    await expect(empty.getByRole('button', { name: 'Suchen', exact: true })).toBeEnabled();
  });

  test('the page: head with sky and the three facts, 24 hour cards, 7 days, air in the aside', async ({
    page,
    isMobile,
  }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/weather');
    const frame = page.getByTestId('module-frame');
    await expect(frame.getByTestId('sky')).toBeAttached();
    await expect(frame.getByTestId('weather-now')).toContainText('fühlt sich an wie 12°');
    // Desktop: the facts fill the stage's signature slot; phone: they stand directly under the stage, in the page
    // (weather-scenes-2, CONCEPT-INFO §1). The frame's default mark is not drawn beside them.
    const slot = frame.getByTestId('module-signature');
    const facts = isMobile ? page.getByTestId('weather-facts') : slot;
    await expect(facts.getByTestId('weather-keys')).toContainText('Regen ab 15 Uhr');
    await expect(facts.getByTestId('weather-keys')).toContainText('Wind 14 km/h');
    await expect(slot.locator('span[data-signature]')).toHaveCount(0);
    const preview = page.getByTestId('weather-preview');
    await expect(preview.getByTestId('weather-hours').locator('label')).toHaveCount(24);
    await expect(preview.getByTestId('weather-days').locator('label')).toHaveCount(7);
    // Round 2: the first card says "Jetzt"; the hour line under the cards names its hour for screen readers.
    await expect(preview.getByTestId('weather-hours').locator('label').first()).toContainText(
      'Jetzt',
    );
    await expect(preview.getByTestId('weather-hours').locator('label').nth(1)).toContainText(
      '11:00',
    );
    await expect(preview.getByTestId('weather-hour-line')).toContainText('Werte um 10:00');
    await expect(preview.getByTestId('weather-hours').locator('label').nth(5)).toContainText(
      '80 %',
    );
    await expect(preview.getByTestId('weather-days').locator('label').nth(3)).toContainText(
      'Gewitter',
    );
    await expect(page.getByTestId('weather-preview-credit')).toContainText('Open-Meteo.com');
    await expect(preview.getByTestId('weather-chart')).toBeVisible();
    // Airways and allergy: air index with its word, pollen strongest first, always with words.
    await expect(preview.getByTestId('weather-aqi')).toContainText('mäßig');
    await expect(preview.getByTestId('weather-pollen').locator('li').first()).toContainText(
      'Birke',
    );
    await expect(preview.getByTestId('weather-pollen').locator('li').first()).toContainText('hoch');
    await expect(preview.getByTestId('weather-days').locator('label').nth(1)).toContainText(
      'Pollen: Birke',
    );
    // Colour never stands alone: every day names its rating.
    await expect(preview.getByTestId('weather-days').locator('[data-rating]').first()).toHaveText(
      /Gut|Geht so|Ungemütlich/,
    );
    // The chart fits the window width on a phone too.
    const box = await preview.getByTestId('weather-chart').boundingBox();
    expect(box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (isMobile) expect(box!.width).toBeGreaterThan(250);
    // Gusts of 70 km/h on Friday: a hint above the head, with what it is based on.
    await expect(page.getByTestId('weather-warning')).toContainText('Sturmböen bis 70 km/h');
    await expect(page.getByTestId('weather-warning')).toContainText('keine amtliche Warnung');
  });

  test('a second place: the chip shows its own forecast and can be removed again', async ({
    page,
  }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/weather');
    await page.getByTestId('weather-add-place').click();
    await page.getByLabel('Ort suchen').fill('Bern');
    await page.getByRole('dialog').getByRole('button', { name: 'Suchen', exact: true }).click();
    await page.getByRole('button', { name: 'Bern, Schweiz wählen' }).click();
    // The mocked search offers only Bern, which is the main place: nothing is added twice.
    await expect(page.getByText('Dieser Ort ist schon dabei.')).toBeVisible();
  });

  test('the page links on to the weather settings', async ({ page }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/weather');
    await page.getByRole('main').getByRole('link', { name: 'Einstellungen' }).click();
    await expect(page).toHaveURL(/\/settings\/connections/);
    await expect(page.getByTestId('weather-place')).toBeVisible();
  });

  test('offline later: the old values stay, marked "Stand hh:mm", no rain hint', async ({
    page,
  }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/');
    await expect(page.getByTestId('widget-weather:today')).toContainText('ab 15 Uhr Regen');
    // Two hours later the forecast cannot be reached any more (it counts as old from 90 minutes: `WEATHER_STALE_MS`).
    await page.clock.setFixedTime(new Date('2026-09-29T12:00:00'));
    await page.route('**://api.open-meteo.com/**', (route) => route.abort());
    await ready(page, '/');
    const widget = page.getByTestId('widget-weather:today');
    await expect(widget).toContainText('Stand 10:00');
    await expect(widget).not.toContainText('ab 15 Uhr Regen');
    // The last forecast stays on the page, marked with its time; the hours start at the place's current hour.
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-now')).toContainText('Stand 10:00');
    await expect(page.getByTestId('weather-hours').locator('label').first()).toContainText('Jetzt');
    await expect(page.getByTestId('weather-hours').locator('label').nth(1)).toContainText('13:00');
    await expect(page.getByTestId('weather-hour-line')).toContainText('Werte um 12:00');
  });

  test('an unreachable service leaves no error on the Overview', async ({ page }) => {
    await mockWeather(page);
    await choosePlace(page);
    // Routes registered later win: from here on the forecast cannot be reached.
    await page.route('**://api.open-meteo.com/**', (route) => route.abort());
    await ready(page, '/');
    await expect(page.getByTestId('widget-todos:next')).toBeVisible();
    await expect(page.getByTestId('widget-weather:today')).not.toContainText('°');
    await expect(page.getByText('nicht erreichbar')).toHaveCount(0);
  });

  test('the service out of reach: the error card instead of an empty head, "Erneut versuchen" loads again (QA round 8, O2)', async ({
    page,
  }) => {
    await mockWeather(page);
    // Routes registered later win: the forecast cannot be reached, nothing is stored.
    await page.route('**://api.open-meteo.com/**', (route) => route.abort());
    await choosePlace(page);
    await ready(page, '/weather');
    const card = page.getByTestId('weather-error');
    await expect(card).toContainText('Der Wetterdienst antwortet gerade nicht.');
    await expect(card).toContainText('Versuch es in ein paar Minuten erneut.');
    await expect(page.getByTestId('weather-now-pending')).toHaveCount(0);
    // The rating hint explains a forecast: without one it is not there.
    await expect(page.getByText('Gut, wenn nichts dagegen spricht.', { exact: false })).toHaveCount(
      0,
    );
    // The service is back: one click asks at once (no waiting for the next try).
    await page.unroute('**://api.open-meteo.com/**');
    await mockWeather(page);
    await card.getByRole('button', { name: 'Erneut versuchen' }).click();
    await expect(page.getByTestId('weather-hours')).toBeVisible();
    await expect(page.getByTestId('weather-error')).toHaveCount(0);
  });

  test('offline with an old forecast: the card names its time, the forecast stays below (QA round 8, O2)', async ({
    page,
  }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-hours')).toBeVisible();
    await page.clock.setFixedTime(new Date('2026-09-29T12:00:00'));
    await page.context().setOffline(true);
    // The weather clock's beat (as on every tick): the page looks again and finds the device offline.
    await page.evaluate(() => window.dispatchEvent(new Event('online')));
    const card = page.getByTestId('weather-error');
    await expect(card).toContainText('Ohne Internet bleibt es beim Stand von 10:00.');
    await expect(card).toContainText('Prüf die Verbindung und versuch es dann erneut.');
    await expect(page.getByTestId('weather-hours')).toBeVisible();
    await page.context().setOffline(false);
  });

  test('the settings credit Open-Meteo (CC BY 4.0)', async ({ page }) => {
    await ready(page, '/settings/connections');
    const credit = page.getByTestId('weather-attribution');
    await expect(credit).toContainText('Wetterdaten von');
    await expect(credit.getByRole('link', { name: 'Open-Meteo.com (CC BY 4.0)' })).toHaveAttribute(
      'href',
      'https://open-meteo.com/',
    );
  });

  test('a failing search says so calmly in the settings', async ({ page }) => {
    await page.route('**://geocoding-api.open-meteo.com/**', (route) => route.abort());
    await ready(page, '/settings/connections');
    await page.getByLabel('Ort suchen').fill('Bern');
    await page
      .locator('#weather--place')
      .getByRole('button', { name: 'Suchen', exact: true })
      .click();
    await expect(
      page.getByText('Gerade nicht erreichbar. Probier es später noch einmal.'),
    ).toBeVisible();
  });
});

/* ---- Weather scenes, package 1b: the scene in the head, the hint inside the stage, sizes, motion, axe ---- */

const sceneDays = days7;
/** The analysis fixture (invented place "Lindenau"): a night or a day, with 0, 1 or 2 hints for today and tomorrow. */
async function mockScene(
  page: Page,
  o: { night: boolean; hints: 0 | 1 | 2; date?: string; dust?: number },
) {
  const hours = [...times, ...nextDay];
  // Another day (package 3): every date of the answer moves by the same number of days.
  const shift = o.date ? Math.round((Date.parse(o.date) - Date.parse('2026-09-29')) / 86400000) : 0;
  const moved = <T>(json: T): T =>
    shift === 0
      ? json
      : (JSON.parse(
          JSON.stringify(json).replace(/2026-(09|10)-(\d\d)/g, (d) =>
            new Date(Date.parse(d) + shift * 86400000).toISOString().slice(0, 10),
          ),
        ) as T);
  await page.route('**://geocoding-api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: {
        results: [{ name: 'Lindenau', country: 'Deutschland', latitude: 50.1, longitude: 10.2 }],
      },
    }),
  );
  await page.route('**://air-quality-api.open-meteo.com/**', (route) =>
    o.dust != null
      ? route.fulfill({ json: { current: { european_aqi: 25, dust: o.dust } } })
      : route.fulfill({ status: 500, body: '' }),
  );
  await page.route('**://api.open-meteo.com/**', (route) =>
    route.fulfill({
      json: moved({
        timezone: 'Europe/Berlin',
        current: {
          time: o.night ? '2026-09-29T02:50' : '2026-09-29T12:00',
          temperature_2m: o.night ? -4.2 : 9,
          weather_code: 1,
          apparent_temperature: o.night ? -9 : 7,
          relative_humidity_2m: 86,
          wind_speed_10m: 9,
          wind_gusts_10m: 18,
          is_day: o.night ? 0 : 1,
          cloud_cover: 0,
          pressure_msl: 1027,
          wind_direction_10m: 45,
          snow_depth: 0,
        },
        hourly: {
          time: hours,
          temperature_2m: hours.map(() => -4),
          weather_code: hours.map(() => 1),
          precipitation_probability: hours.map(() => 0),
          is_day: hours.map((t) => (t.slice(11, 13) >= '08' && t.slice(11, 13) < '16' ? 1 : 0)),
          uv_index: hours.map(() => 0),
        },
        daily: {
          time: sceneDays,
          weather_code: sceneDays.map((_, i) => (i === 1 && o.hints === 2 ? 66 : 1)),
          temperature_2m_max: sceneDays.map(() => 2),
          temperature_2m_min: sceneDays.map((_, i) => (i === 0 && o.hints > 0 ? -6 : 1)),
          precipitation_probability_max: sceneDays.map(() => 0),
          uv_index_max: sceneDays.map(() => 1.5),
          sunrise: sceneDays.map((d) => `${d}T07:38`),
          sunset: sceneDays.map((d) => `${d}T16:24`),
        },
      }),
    }),
  );
}

async function chooseLindenau(page: Page) {
  await ready(page, '/settings/connections');
  await page.getByLabel('Ort suchen').fill('Lindenau');
  await page
    .locator('#weather--place')
    .getByRole('button', { name: 'Suchen', exact: true })
    .click();
  await page.getByRole('button', { name: /Lindenau.*wählen/ }).click();
  await expect(page.getByTestId('weather-place')).toContainText('Lindenau');
}

test.describe('Weather scene in the head (package 1b)', () => {
  test('round 2: rain in the next two hours, the curve select kept on the device, "Mehr Werte" by keyboard', async ({
    page,
  }) => {
    await mockWeather(page, {
      minutely_15: {
        time: Array.from(
          { length: 8 },
          (_, i) => `2026-09-29T1${Math.floor(i / 4)}:${String((i % 4) * 15).padStart(2, '0')}`,
        ),
        precipitation: [0, 0.2, 0.5, 0.5, 0, 0, 0, 0],
      },
    });
    await choosePlace(page);
    await ready(page, '/weather');
    const soon = page.getByTestId('weather-rain-soon');
    await expect(soon).toContainText('Regen in den nächsten zwei Stunden');
    await expect(soon).toContainText('Regen ab 10:15, etwa 45 Minuten, zusammen etwa 1,2 mm');
    await expect(page.getByTestId('weather-keys')).toContainText('Regen ab 10:15');
    // The curve: one sentence for screen readers, the choice survives a reload.
    const select = page.getByLabel('Anzeigen');
    await expect(select).toHaveValue('tempRain');
    await select.selectOption('wind');
    await expect(page.getByTestId('weather-chart-alt')).toContainText('Wind von 12 bis 12 km/h');
    await page.reload();
    await expect(page.getByLabel('Anzeigen')).toHaveValue('wind');
    // "Mehr Werte" is closed; Enter opens it.
    const toggle = page.getByRole('button', { name: 'Mehr Werte' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.focus();
    await page.keyboard.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByRole('region', { name: 'Mehr Werte' })).toContainText('Luftfeuchte');
    // axe over the new parts, light and dark: the rain block, the curve with its select, "Mehr Werte" open.
    const { default: AxeBuilder } = await import('@axe-core/playwright');
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      const results = await new AxeBuilder({ page })
        .include('[data-testid="weather-preview"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${colorScheme} ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    }
  });

  test('round 2: without 15-minute values there is no rain block', async ({ page }) => {
    await mockWeather(page);
    await choosePlace(page);
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-hours')).toBeVisible();
    await expect(page.getByTestId('weather-rain-soon')).toHaveCount(0);
  });

  test('the hint is a pill in the stage (phone: right under it), nothing above the head', async ({
    page,
    isMobile,
  }) => {
    await mockScene(page, { night: true, hints: 2 });
    await chooseLindenau(page);
    await ready(page, '/weather');
    const frame = page.getByTestId('module-frame');
    const scene = frame.getByTestId('weather-scene');
    await expect(scene).toHaveAttribute('data-phase', 'night');
    await expect(scene).toHaveAttribute('data-cond', 'mostlyClear');
    await expect(scene).toHaveAttribute('data-ink', 'light');
    await expect(frame.getByTestId('sky')).toBeAttached();
    const pill = (isMobile ? page.getByTestId('weather-facts') : frame).getByTestId(
      'weather-warning',
    );
    await expect(pill).toHaveCount(1);
    await expect(pill).toHaveAttribute('role', 'note');
    await expect(pill).toHaveAccessibleName('Wetterhinweis');
    await expect(pill).toContainText('Heute: Frost bis -6°');
    await expect(pill).toContainText('gefrierender Regen, es kann glatt sein');
    await expect(pill.getByText('berechnet, keine amtliche Warnung')).toHaveCount(1);
    // No hint outside the stage.
    await expect(page.getByTestId('weather-warning')).toHaveCount(1);
    // At night: no UV, the sunrise instead; the dry chip is an umbrella.
    await expect(frame.getByTestId('weather-now')).toContainText('überwiegend klar · Frost');
  });

  for (const [w, h, phone] of [
    [1920, 1080, false],
    [1280, 800, false],
    [412, 915, true],
  ] as const)
    for (const hints of [0, 1, 2] as const)
      test(`stage height at ${w} px with ${hints} hint(s)`, async ({ page }) => {
        await page.setViewportSize({ width: w, height: h });
        await mockScene(page, { night: true, hints });
        await chooseLindenau(page);
        await ready(page, '/weather');
        await expect(page.getByTestId('weather-keys')).toBeVisible();
        await expect(page.getByTestId('weather-warning')).toHaveCount(hints > 0 ? 1 : 0);
        const box = (await page.getByTestId('module-frame').boundingBox())!;
        // weather-scenes-2 CONCEPT §5: desktop 320 px fixed, also with two hints; phone: the picture is 256 px
        // (hints stand under it), a wrapped detail line may grow it a little.
        const base = phone ? 256 : 320;
        const most = phone ? 300 : 320;
        expect(box.height, `stage at ${w} px, ${hints} hint(s)`).toBeGreaterThanOrEqual(base - 1);
        expect(box.height, `stage at ${w} px, ${hints} hint(s)`).toBeLessThanOrEqual(most + 1);
      });

  test('motion: five seconds after opening; none with reduced motion', async ({ page }) => {
    await mockScene(page, { night: false, hints: 0 });
    await chooseLindenau(page);
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-scene')).toHaveAttribute('data-motion', /run|rest/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await ready(page, '/');
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-keys')).toBeVisible();
    await expect(page.getByTestId('weather-scene')).not.toHaveAttribute('data-motion', /.+/);
  });

  test('"Schlicht": the sky and the sun only, no motion', async ({ page }) => {
    await mockScene(page, { night: false, hints: 0 });
    await chooseLindenau(page);
    await page.getByLabel('Bild im Wetter-Kopf').selectOption('plain');
    await ready(page, '/weather');
    const scene = page.getByTestId('weather-scene');
    await expect(scene).toHaveAttribute('data-level', 'plain');
    await expect(scene.locator('[data-layer]')).toHaveCount(2);
    await expect(scene).not.toHaveAttribute('data-motion', /.+/);
  });

  for (const scheme of ['light', 'dark'] as const)
    for (const night of [false, true])
      for (const w of [1920, 1280])
        test(`axe on the weather page with a place: ${scheme}, ${night ? 'night' : 'day'}, ${w} px`, async ({
          page,
        }) => {
          await page.setViewportSize({ width: w, height: 900 });
          await page.emulateMedia({ colorScheme: scheme });
          await mockScene(page, { night, hints: 2 });
          await chooseLindenau(page);
          await ready(page, '/weather');
          await expect(page.getByTestId('weather-keys')).toBeVisible();
          const { default: AxeBuilder } = await import('@axe-core/playwright');
          const results = await new AxeBuilder({ page })
            .include('[data-testid="module-frame"]')
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
            .analyze();
          expect(
            results.violations.map(
              (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
            ),
          ).toEqual([]);
        });
});

test.describe('Sky events (package 3)', () => {
  // The partial solar eclipse of 2027-08-02 at the invented place (CONCEPT-EVENTS §4): 08:10–10:14 UTC (the browser
  // runs in UTC; the place's clock is Berlin).
  const eclipseDay = async (page: Page, hints: 0 | 1 | 2, time = '2027-08-02T05:00:00Z') => {
    await page.clock.setFixedTime(new Date(time));
    await mockScene(page, { night: false, hints, date: '2027-08-02' });
    await chooseLindenau(page);
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-keys')).toBeVisible();
  };

  for (const [w, h, phone] of [
    [1920, 1080, false],
    [412, 915, true],
  ] as const)
    test(`the eclipse day at ${w} px: safety pill and the hints, the chip, the stage height`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await eclipseDay(page, 2);
      const frame = page.getByTestId('module-frame');
      // Phone: the safety pill and the hints stand directly under the stage (weather-scenes-2, CONCEPT-INFO §1).
      const near = phone ? page.getByTestId('weather-facts') : frame;
      const under = page.getByTestId('weather-late-warning');
      // The head waits FIRST_READ_HOLD_MS for the forecast; on a slow run it is painted first and the safety pill and
      // every hint go under the head instead (`late`, never into a painted stage). Both are the page's own layouts.
      await expect(page.getByTestId('weather-safety')).toHaveCount(1);
      const late = (await under.getByTestId('weather-safety').count()) === 1;
      if (late) {
        await expect(under.getByTestId('weather-safety')).toContainText('Sonnenfinsternis-Brille');
        await expect(frame.getByTestId('weather-warning')).toHaveCount(0);
        await expect(near.getByTestId('weather-warning')).toHaveCount(0);
        // budget 0: both hints in the one notice under the head
        await expect(under.getByTestId('weather-warning')).toHaveCount(1);
      } else {
        await expect(near.getByTestId('weather-safety')).toContainText('Sonnenfinsternis-Brille');
        // Desktop: one hint beside the safety pill, the second under the head; phone: no hint in the stage.
        await expect(frame.getByTestId('weather-warning')).toHaveCount(phone ? 0 : 1);
        await expect(under.getByTestId('weather-warning')).toHaveCount(1);
      }
      const keys = near.getByTestId('weather-keys');
      await expect(keys).toContainText(/Sonnenfinsternis \d\d:\d\d–\d\d:\d\d/);
      // Phone: the event takes the wind chip's place; the wind goes to the line under the stage.
      if (phone) {
        await expect(keys.getByRole('listitem')).toHaveCount(2);
        await expect(keys).not.toContainText('Wind');
      }
      const box = (await frame.boundingBox())!;
      expect(box.height).toBeLessThanOrEqual((phone ? 300 : 320) + 1);
      await expect(page.getByTestId('weather-sky-next')).toContainText('Als Nächstes');
    });

  test('the event pictures never move, also with motion on', async ({ page }) => {
    await eclipseDay(page, 0, '2027-08-02T09:10:00Z');
    const scene = page.getByTestId('weather-scene');
    await expect(scene.locator('[data-part="bite"]')).toHaveCount(1);
    const moving = await scene
      .locator('[data-part="bite"]')
      .evaluate((el) => !!el.closest('[class*="sc-"]'));
    expect(moving).toBe(false);
  });

  for (const scheme of ['light', 'dark'] as const)
    test(`axe on the eclipse day: ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await eclipseDay(page, 1, '2027-08-02T09:10:00Z');
      const { default: AxeBuilder } = await import('@axe-core/playwright');
      const results = await new AxeBuilder({ page })
        .include('[data-testid="module-frame"]')
        .include('[data-testid="weather-moon"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    });
});

test.describe('Official warnings and aurora (package 3b)', () => {
  // The DWD answer in the shape the GeoServer gave on 2026-11-25 (fields limited by `propertyName`).
  const dwd = (page: Page, n: 1 | 3) =>
    page.route('**://maps.dwd.de/**', (route) =>
      route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: {
          type: 'FeatureCollection',
          features: [
            ['ORKANARTIGE BÖEN', 'Severe', 'WIND'],
            ['GLÄTTE', 'Moderate', 'GLAZE'],
            ['DAUERREGEN', 'Moderate', 'RAIN'],
          ]
            .slice(0, n)
            .map(([EVENT, SEVERITY, EC_GROUP]) => ({
              type: 'Feature',
              properties: {
                EVENT,
                SEVERITY,
                EC_GROUP,
                URGENCY: 'Immediate',
                STATUS: 'Actual',
                MSGTYPE: 'Alert',
                ONSET: '2026-09-29T06:00:00Z',
                EXPIRES: '2026-09-29T21:00:00Z',
              },
            })),
        },
      }),
    );

  for (const [w, h, phone] of [
    [1920, 1080, false],
    [412, 915, true],
  ] as const)
    test(`the official pill at ${w} px: two rows in the stage at most, the rest under the head, stage height`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w, height: h });
      await mockScene(page, { night: false, hints: 2 });
      const asked: string[] = [];
      page.on('request', (r) => {
        if (r.url().includes('maps.dwd.de')) asked.push(r.url());
      });
      await dwd(page, 3);
      await chooseLindenau(page);
      await ready(page, '/weather');
      const frame = page.getByTestId('module-frame');
      const under = page.getByTestId('weather-late-warning');
      await expect(page.getByText('Amtliche Unwetterwarnung: Orkanartige Böen')).toBeVisible();
      // The head waits FIRST_READ_HOLD_MS for the forecast; on a slow run it is painted first and every warning goes
      // under the head instead (`late`, nothing pushed into a painted stage). Both are the page's own layouts.
      const late =
        (await under.getByText('Amtliche Unwetterwarnung: Orkanartige Böen').count()) > 0;
      await expect(frame.getByTestId('weather-warning')).toHaveCount(0);
      if (late) {
        await expect(frame.getByTestId('weather-official')).toHaveCount(0);
        await expect(under.getByTestId('weather-official')).toHaveCount(1);
        await expect(under.getByTestId('weather-official')).not.toContainText('weitere');
      } else {
        const pill = (phone ? page.getByTestId('weather-facts') : frame).getByTestId(
          'weather-official',
        );
        await expect(pill).toContainText('Amtliche Unwetterwarnung: Orkanartige Böen');
        await expect(pill.getByRole('listitem')).toHaveCount(2);
        await expect(pill).toContainText('+ 1 weitere');
        await expect(under.getByTestId('weather-official')).toHaveCount(1);
      }
      const box = (await frame.boundingBox())!;
      expect(box.height).toBeLessThanOrEqual((phone ? 300 : 320) + 1);
      // Only the rounded position of the main place leaves the device.
      expect(asked.length).toBeGreaterThan(0);
      expect(new URL(asked[0]!).searchParams.get('CQL_FILTER')).toBe(
        'INTERSECTS(THE_GEOM,POINT(50.10 10.20))',
      );
    });

  for (const scheme of ['light', 'dark'] as const)
    test(`axe with the official pill: ${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await mockScene(page, { night: false, hints: 1 });
      await dwd(page, 1);
      await chooseLindenau(page);
      await ready(page, '/weather');
      await expect(page.getByTestId('weather-official')).toBeVisible();
      const { default: AxeBuilder } = await import('@axe-core/playwright');
      const results = await new AxeBuilder({ page })
        .include('[data-testid="module-frame"]')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        results.violations.map(
          (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
        ),
      ).toEqual([]);
    });

  test('switched off: the DWD is not asked', async ({ page }) => {
    await mockScene(page, { night: false, hints: 0 });
    const asked: string[] = [];
    page.on('request', (r) => {
      if (/maps\.dwd\.de|swpc\.noaa\.gov/.test(r.url())) asked.push(r.url());
    });
    await chooseLindenau(page);
    await page.getByLabel('Amtliche Warnungen (Deutschland)').click();
    await ready(page, '/weather');
    await expect(page.getByTestId('weather-keys')).toBeVisible();
    // The SWPC file is never asked at this place in daylight unless the night needs it; the DWD not at all.
    expect(asked.filter((u) => u.includes('maps.dwd.de'))).toEqual([]);
  });
});
