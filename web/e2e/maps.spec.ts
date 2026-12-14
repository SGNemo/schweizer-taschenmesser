import { expect, test, type Page } from '@playwright/test';
import { enable, ready, showAllWidgets, showPreview } from './helpers';
import { primaryActions } from './primaries';
import { overpassFixture } from '../src/modules/maps/own/fixtures';
import { SAMPLE_CENTER, samplePmtiles, sampleRegion } from '../src/modules/maps/own/sample';

// Preview modules, tools, connectors and sections are listed only with "In Arbeit anzeigen" (maturity).
test.beforeEach(({ page }) => showPreview(page));

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** On a phone the list is a bottom sheet; raise it when it is down (no-op on wide pages). */
async function raiseSheet(page: Page): Promise<void> {
  const grip = page.getByRole('button', { name: 'Liste aufklappen' });
  if (await grip.count()) await grip.click();
}

const hostOf = (url: string): string => new URL(url).host;

// A 1x1 transparent PNG: the tiles of the mocked map server.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

/** Mocks OpenStreetMap's tile and search hosts; `seen` collects every URL that goes out. */
async function mockOsm(page: Page) {
  const seen: string[] = [];
  await page.route('**://tile.openstreetmap.org/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      body: PNG,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  await page.route('**://nominatim.openstreetmap.org/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: [
        {
          display_name: 'Schlossplatz, Erlangen, Bayern, Deutschland',
          lat: '49.5981',
          lon: '11.0044',
          boundingbox: ['49.5950', '49.6010', '11.0000', '11.0090'],
        },
      ],
    });
  });
  await page.route('**://overpass-api.de/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: overpassFixture(),
    });
  });
  await page.route('**://api.transitous.org/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        itineraries: [
          {
            duration: 1800,
            startTime: '2026-09-29T08:00:00Z',
            endTime: '2026-09-29T08:30:00Z',
            transfers: 0,
            legs: [
              {
                mode: 'REGIONAL_RAIL',
                startTime: '2026-09-29T08:00:00Z',
                endTime: '2026-09-29T08:30:00Z',
                from: { name: 'Erlangen Hbf', lat: 49.5959, lon: 11.0 },
                to: { name: 'Nürnberg Hbf', lat: 49.4521, lon: 11.0767 },
                routeShortName: 'RE 1',
                headsign: 'Nürnberg',
              },
            ],
          },
        ],
      },
    });
  });
  await page.route('**://routing.openstreetmap.de/**', async (route) => {
    seen.push(route.request().url());
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: {
        code: 'Ok',
        routes: [
          {
            distance: 3400,
            duration: 1260,
            geometry: {
              coordinates: [
                [11.0044, 49.5981],
                [11.015, 49.585],
                [11.0257, 49.5712],
              ],
            },
            legs: [
              {
                steps: [
                  {
                    distance: 900,
                    duration: 300,
                    name: 'Hauptstraße',
                    maneuver: { type: 'depart' },
                  },
                  { distance: 0, duration: 0, name: '', maneuver: { type: 'arrive' } },
                ],
              },
            ],
          },
        ],
      },
    });
  });
  // An own host with a region file: answers range requests (and a preflight, should one come).
  const file = samplePmtiles();
  await page.route('**://maps.example/**', async (route) => {
    seen.push(route.request().url());
    if (route.request().method() === 'OPTIONS') {
      await route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': '*',
          'access-control-allow-methods': 'GET',
        },
      });
      return;
    }
    const m = /^bytes=(\d+)-(\d+)$/.exec(route.request().headers()['range'] ?? '');
    const start = m ? Number(m[1]) : 0;
    const end = m ? Math.min(Number(m[2]), file.length - 1) : file.length - 1;
    await route.fulfill({
      status: m ? 206 : 200,
      body: Buffer.from(file.subarray(start, end + 1)),
      contentType: 'application/octet-stream',
      headers: {
        'access-control-allow-origin': '*',
        'content-range': `bytes ${start}-${end}/${file.length}`,
      },
    });
  });
  return seen;
}

/**
 * The fixture town goes straight into the module's local tables, in the row shape the repo writes
 * (envelope + data; nothing of it is ever queued for sync): an own map without a build.
 */
async function storeSampleTown(page: Page) {
  const { id, region, tiles } = sampleRegion();
  await page.evaluate(
    async ({ id, region, tiles }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const envelope = (key: string) => ({
        id: key,
        createdAt: 1_700_000_000_000,
        updatedAt: 1_700_000_000_000,
        deviceId: 'e2e',
        deletedAt: null,
        _f: {},
      });
      const tx = db.transaction(['maps_region', 'maps_tile'], 'readwrite');
      tx.objectStore('maps_region').put({ ...region, ...envelope(id) });
      for (const t of tiles)
        tx.objectStore('maps_tile').put({
          ...t.data,
          bytes: new Uint8Array(t.data.bytes).buffer,
          ...envelope(t.id),
        });
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    {
      id,
      region,
      tiles: tiles.map((t) => ({
        id: t.id,
        data: { ...t.data, bytes: Array.from(new Uint8Array(t.data.bytes)) },
      })),
    },
  );
}

test.describe('Karten & Orte', () => {
  test('the module is off until it is switched on; then the lists open without any request', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps');
    await expect(page.getByRole('heading', { name: 'Karten & Orte' })).toBeVisible();
    await expect(page.getByText('Noch keine Orte.')).toBeVisible();
    expect(seen).toEqual([]);
  });

  test('search, save a place, see it as a marker, open it in another app; the Overview shows it as a tile', async ({
    page,
    isMobile,
  }) => {
    const seen = await mockOsm(page);
    await showAllWidgets(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=map');
    // The first look at the map brings the one-time notice (clicked away by the helper); tiles follow.
    await expect(page.getByTestId('tile-map')).toBeVisible();
    // An auto-waiting assertion runs the helper's notice handler (a bare poll would not); then the veil goes.
    await expect(page.getByTestId('map-show')).toHaveCount(0);
    await expect.poll(() => seen.some((u) => hostOf(u) === 'tile.openstreetmap.org')).toBe(true);

    await page.getByLabel('Ort oder Adresse suchen').fill('Schlossplatz Erlangen');
    await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
    await expect
      .poll(() => seen.find((u) => hostOf(u) === 'nominatim.openstreetmap.org'))
      .toContain('q=Schlossplatz+Erlangen');
    await page
      .getByTestId('map-hits')
      .getByText(/Schlossplatz, Erlangen/)
      .click();
    const card = page.getByTestId('map-selection');
    await expect(card).toContainText('Schlossplatz');
    // The map apps live in the card's "⋯" and open through the platform (no links): window.open on the web.
    await page.evaluate(() => {
      (window as unknown as { opened: string[] }).opened = [];
      window.open = (u) => {
        (window as unknown as { opened: string[] }).opened.push(String(u));
        return null;
      };
    });
    await card.getByRole('button', { name: 'Mehr zu diesem Ort' }).click();
    await page.getByRole('menuitem', { name: 'Google Maps' }).click();
    expect(await page.evaluate(() => (window as unknown as { opened: string[] }).opened)).toEqual([
      'https://www.google.com/maps/search/?api=1&query=49.5981,11.0044',
    ]);
    await card.getByRole('button', { name: 'Als Ort speichern' }).click();
    await page.getByLabel('Name').fill('Schloss');
    await page.getByRole('switch', { name: 'Auf der Übersicht zeigen' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByTestId('map-marker')).toHaveAttribute('aria-label', 'Schloss');

    // The map fits the window (also on a phone) and the marker is inside it.
    const map = await page.getByTestId('tile-map').boundingBox();
    expect(map!.width).toBeLessThanOrEqual(page.viewportSize()!.width);
    if (isMobile) expect(map!.width).toBeGreaterThan(250);

    await page.getByRole('button', { name: 'Orte', exact: true }).click();
    // The saved point is that place now: its row stands in the list (the selection card names it too).
    await expect(page.getByRole('listitem').filter({ hasText: 'Schloss' })).toBeVisible();
    // One primary per tab, and it follows the tab; "Navigieren" sits in the row menu (round 6, U14).
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      // Identity 4.0: the phone's one action is the plus of the bottom bar.
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Ort');
      await expect.poll(() => primaryActions(page)).toEqual([]);
    } else await expect.poll(() => primaryActions(page)).toEqual(['Ort eintragen']);
    await expect(page.getByRole('button', { name: 'Zu Schloss navigieren' })).toHaveCount(0);
    const placeRow = page.getByRole('listitem').filter({ hasText: 'Schloss' });
    await placeRow.getByRole('button', { name: 'Karten & Orte' }).click();
    await expect(page.getByRole('menuitem', { name: 'Navigieren' })).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Routen', exact: true }).click();
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      // Identity 4.0: the phone's one action is the plus of the bottom bar.
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Route');
      await expect.poll(() => primaryActions(page)).toEqual([]);
    } else await expect.poll(() => primaryActions(page)).toEqual(['Route eintragen']);
    // One view: the map stays visible while the routes list is shown.
    await expect(page.getByTestId('tile-map')).toBeVisible();
    expect((await primaryActions(page)).length).toBeLessThanOrEqual(1);
    expect(await primaryActions(page)).not.toContain('Suchen');
    await page.getByRole('button', { name: 'Orte', exact: true }).click();
    // "Ort eintragen" opens the map with the search field ready.
    if ((page.viewportSize()?.width ?? 1280) < 900) {
      // Identity 4.0: the phone's one action is the plus of the bottom bar.
      await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Ort');
      await page.getByTestId('bottom-plus').click();
    } else await page.getByRole('button', { name: /Ort (hinzufügen|eintragen)/ }).click();
    await expect(page.getByLabel('Ort oder Adresse suchen')).toBeFocused();

    await ready(page, '/');
    await page.getByRole('button', { name: 'Schloss' }).click();
    await expect(page).toHaveURL(/\/maps\?(.*)view=map/);
    await expect(page.getByTestId('map-selection')).toContainText('Schloss');
  });

  // @phone: the bottom sheet exists on the phone only
  test(
    'phone: a place clicked in the list is centred above the lowered sheet',
    { tag: '@phone' },
    async ({ page }) => {
      const seen = await mockOsm(page);
      await enable(page, 'maps');
      await ready(page, '/maps?view=map');
      // An auto-waiting assertion runs the helper's notice handler (a bare poll would not); then the veil goes.
      await expect(page.getByTestId('map-show')).toHaveCount(0);
      await expect.poll(() => seen.some((u) => hostOf(u) === 'tile.openstreetmap.org')).toBe(true);
      await page.getByLabel('Ort oder Adresse suchen').fill('Schlossplatz Erlangen');
      await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
      await page
        .getByTestId('map-hits')
        .getByText(/Schlossplatz, Erlangen/)
        .click();
      await page
        .getByTestId('map-selection')
        .getByRole('button', { name: 'Als Ort speichern' })
        .click();
      await page.getByLabel('Name').fill('Schloss');
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
        .click();
      await expect(page.getByTestId('map-marker')).toHaveAttribute('aria-label', 'Schloss');

      // Fresh page (notice already read): the list is the only way to send the map to the place.
      await ready(page, '/maps?view=places');
      const sheet = page.getByRole('region', { name: 'Orte und Routen' });
      await page.getByRole('button', { name: 'Liste einklappen' }).click();
      await expect(page.getByRole('button', { name: 'Liste aufklappen' })).toBeVisible();
      await page.getByRole('button', { name: 'Liste aufklappen' }).click();
      const row = sheet.getByRole('listitem').filter({ hasText: 'Schloss' });
      await row
        .getByRole('button', { name: /Schloss/ })
        .first()
        .click();

      const pin = page.locator('[data-testid="map-marker"][aria-label="Schloss"]');
      await expect(pin).toBeVisible();
      await expect
        .poll(async () => {
          const m = await pin.boundingBox();
          const sh = await sheet.boundingBox();
          const map = await page.getByTestId('tile-map').boundingBox();
          if (!m || !sh || !map) return 'missing box';
          const ok = m.y + m.height <= sh.y && m.y >= map.y;
          return ok
            ? 'above sheet'
            : `pin bottom ${m.y + m.height}, sheet top ${sh.y}, map top ${map.y}`;
        })
        .toBe('above sheet');
    },
  );

  test('K1a one view: list and map together, the map stays mounted', async ({ page, isMobile }) => {
    await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=places');
    const map = page.getByTestId('tile-map');
    await expect(map).toBeVisible();
    await expect(page.getByText(/Name, Adresse oder Koordinaten/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Karte', exact: true })).toHaveCount(0);
    await expect(page.getByRole('tab', { name: 'Karte', exact: true })).toHaveCount(0);
    const list = isMobile
      ? page.getByRole('region', { name: 'Orte und Routen' })
      : page.getByRole('complementary', { name: 'Orte und Routen' });
    await expect(list).toBeVisible();
    if (!isMobile) {
      // Wide: the places list and the map stand side by side.
      const lb = await list.boundingBox();
      const mb = await map.boundingBox();
      expect(lb!.width).toBeGreaterThan(0);
      expect(mb!.width).toBeGreaterThan(0);
      expect(lb!.x + lb!.width <= mb!.x + 1 || mb!.x + mb!.width <= lb!.x + 1).toBe(true);
    } else {
      // Phone: the grip lowers and raises the list part of the sheet.
      const lower = page.getByRole('button', { name: 'Liste einklappen' });
      await expect(lower).toHaveAttribute('aria-expanded', 'true');
      await lower.click();
      const raise = page.getByRole('button', { name: 'Liste aufklappen' });
      await expect(raise).toHaveAttribute('aria-expanded', 'false');
      await expect(map).toBeVisible();
      await raise.click();
      await expect(page.getByRole('button', { name: 'Liste einklappen' })).toBeVisible();
    }

    // The map element survives the switch Orte -> Routen -> Orte and ?view=routes.
    await map.evaluate((el) => el.setAttribute('data-k1a-mark', '1'));
    await page.getByRole('button', { name: 'Routen', exact: true }).click();
    await expect(map).toBeVisible();
    await expect(page.locator('[data-testid="tile-map"][data-k1a-mark="1"]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Orte', exact: true }).click();
    await expect(page.locator('[data-testid="tile-map"][data-k1a-mark="1"]')).toHaveCount(1);

    await ready(page, '/maps?view=routes');
    await expect(map).toBeVisible();

    // The search answers land in the list block "Treffer".
    await page.getByLabel('Ort oder Adresse suchen').fill('Schlossplatz Erlangen');
    await page.getByRole('search').getByRole('button', { name: 'Suchen' }).click();
    const results = page.getByTestId('map-results');
    await expect(results).toBeVisible();
    await expect(results.getByTestId('map-hits')).toBeVisible();
    await expect(results.getByRole('button', { name: 'Treffer schließen' })).toBeVisible();
  });

  test('a route is saved from the list of places and opens in other apps from its menu', async ({
    page,
  }) => {
    await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=routes');
    await page
      .getByRole('button', { name: /Route (hinzufügen|eintragen)/ })
      .first()
      .click();
    await page.getByLabel('Name').first().fill('Zum Markt');
    await page.getByLabel('Unterwegs mit').selectOption('bike');
    const from = page.getByTestId('endpoint-Start');
    await from.getByLabel('Ort suchen').fill('49.5981, 11.0044');
    await from.getByRole('button', { name: 'Suchen' }).click();
    await from.getByRole('button', { name: '49.5981, 11.0044' }).click();
    const to = page.getByTestId('endpoint-Ziel');
    await to.getByLabel('Ort suchen').fill('49.5712, 11.0257');
    await to.getByRole('button', { name: 'Suchen' }).click();
    await to.getByRole('button', { name: '49.5712, 11.0257' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    // K1b: the row says "from → to"; mode, distance and time are its figures.
    const row = page.getByText(/^49\.5981, 11\.0044 → 49\.5712, 11\.0257$/);
    await expect(row).toBeVisible();
    await expect(page.getByText('Zum Markt')).toBeVisible();
    await expect(page.getByTestId('route-row-figures').first()).toHaveAttribute(
      'aria-label',
      /^Fahrrad · Luftlinie etwa 3,\d km · ca\. \d+ Min$/,
    );
  });

  test('a saved route is calculated on the map only on click: line, distance, time and steps', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=routes');
    await page
      .getByRole('button', { name: /Route (hinzufügen|eintragen)/ })
      .first()
      .click();
    await page.getByLabel('Name').first().fill('Zum Markt');
    await page.getByLabel('Unterwegs mit').selectOption('bike');
    const from = page.getByTestId('endpoint-Start');
    await from.getByLabel('Ort suchen').fill('49.5981, 11.0044');
    await from.getByRole('button', { name: 'Suchen' }).click();
    await from.getByRole('button', { name: '49.5981, 11.0044' }).click();
    const to = page.getByTestId('endpoint-Ziel');
    await to.getByLabel('Ort suchen').fill('49.5712, 11.0257');
    await to.getByRole('button', { name: 'Suchen' }).click();
    await to.getByRole('button', { name: '49.5712, 11.0257' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByText('Zum Markt')).toBeVisible();
    expect(seen.filter((u) => hostOf(u) === 'routing.openstreetmap.de')).toEqual([]);

    await page.getByRole('button', { name: 'Karten & Orte', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Route auf der Karte berechnen' }).click();
    const plan = page.getByTestId('map-plan');
    await expect(plan).toContainText('21 Min');
    await expect(plan.getByTestId('map-plan-steps')).toContainText('Los geht’s auf Hauptstraße');
    await expect(page.getByTestId('map-line')).toBeAttached();
    expect(seen.filter((u) => hostOf(u) === 'routing.openstreetmap.de')).toHaveLength(1);
    await plan.getByRole('button', { name: 'Route ausblenden' }).click();
    await expect(page.getByTestId('map-line')).toHaveCount(0);
  });

  test('a bus and train route finds connections only on click: list, line and steps', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=routes');
    await page
      .getByRole('button', { name: /Route (hinzufügen|eintragen)/ })
      .first()
      .click();
    await page.getByLabel('Name').first().fill('Mit dem Zug');
    await page.getByLabel('Unterwegs mit').selectOption('transit');
    const from = page.getByTestId('endpoint-Start');
    await from.getByLabel('Ort suchen').fill('49.5959, 11.0');
    await from.getByRole('button', { name: 'Suchen' }).click();
    await from.getByRole('button', { name: '49.5959, 11' }).click();
    const to = page.getByTestId('endpoint-Ziel');
    await to.getByLabel('Ort suchen').fill('49.4521, 11.0767');
    await to.getByRole('button', { name: 'Suchen' }).click();
    await to.getByRole('button', { name: '49.4521, 11.0767' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(page.getByText('Mit dem Zug')).toBeVisible();
    expect(seen.filter((u) => hostOf(u) === 'api.transitous.org')).toEqual([]);

    await page.getByRole('button', { name: 'Karten & Orte', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Verbindungen suchen' }).click();
    const card = page.getByTestId('map-transit');
    await expect(card.getByTestId('map-transit-options')).toContainText('30 Min');
    await expect(card.getByTestId('map-transit-steps')).toContainText('RE 1 → Nürnberg');
    await expect(page.getByTestId('map-line')).toBeAttached();
    expect(seen.filter((u) => hostOf(u) === 'api.transitous.org')).toHaveLength(1);
  });

  test('the own map draws its stored tiles itself; offline-only leaves everything else empty', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    const coveredRequests = () =>
      seen.filter(
        (u) => hostOf(u) === 'tile.openstreetmap.org' && /\/1[2-9]\/\d+\/\d+\.png$/.test(u),
      );
    await enable(page, 'maps');
    await ready(page, '/maps');

    await storeSampleTown(page);

    await ready(page, '/maps?view=map');
    await expect(page.getByTestId('tile-map')).toBeVisible();
    // Coordinates are read locally (no search request) and put the map on the town at zoom 16.
    const centre = `${SAMPLE_CENTER.lat}, ${SAMPLE_CENTER.lon}`;
    await page.getByLabel('Ort oder Adresse suchen').fill(centre);
    await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
    await page.getByTestId('map-hits').getByText(centre).click();
    const map = page.getByTestId('tile-map');
    await expect.poll(() => map.locator('img[src^="blob:"]').count()).toBeGreaterThan(3);
    expect(seen.filter((u) => hostOf(u) === 'nominatim.openstreetmap.org')).toEqual([]);
    expect(coveredRequests()).toEqual([]);
    await test.info().attach('own-map', { body: await map.screenshot(), contentType: 'image/png' });

    // Zooming out beyond the stored zooms still shows the online tiles (the default).
    for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Verkleinern' }).click();
    await expect
      .poll(
        () => seen.filter((u) => hostOf(u) === 'tile.openstreetmap.org' && /\/10\//.test(u)).length,
      )
      .toBeGreaterThan(0);

    // "Nur eigene Karte (offline)": nothing outside the own map is requested or drawn.
    await ready(page, '/settings/modules/maps');
    const toggle = page.getByRole('switch', { name: 'Nur eigene Karte (offline)' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
    const before = seen.length;
    await ready(page, '/maps?view=map');
    await expect(page.getByTestId('tile-map')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Verkleinern' })).toBeVisible();
    // eslint-disable-next-line no-restricted-syntax -- absence: no tile request
    await page.waitForTimeout(400); // give a stray request the chance to show up
    expect(seen.slice(before).filter((u) => hostOf(u) === 'tile.openstreetmap.org')).toEqual([]);
    await expect(page.getByTestId('tile-map').locator('img')).toHaveCount(0);
    await expect(page.getByText(/konnten nicht geladen werden/)).toHaveCount(0);
  });

  test('the own map is built from the map data service only on click, cell by cell, and can be deleted', async ({
    page,
    isMobile,
  }) => {
    const seen = await mockOsm(page);
    await enable(page, 'maps');
    await ready(page, '/maps?view=map');
    await page.getByLabel('Ort oder Adresse suchen').fill('Schlossplatz Erlangen');
    await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
    await page
      .getByTestId('map-hits')
      .getByText(/Schlossplatz, Erlangen/)
      .click();
    const card = page.getByTestId('map-selection');
    expect(seen.filter((u) => hostOf(u) === 'overpass-api.de')).toEqual([]);
    // The first build brings its own one-time notice (clicked away by the helper), then the requests.
    await card.getByRole('button', { name: 'Mehr zu diesem Ort' }).click();
    await page.getByRole('menuitem', { name: 'Eigene Karte erzeugen' }).click();
    const row = page.getByTestId('map-region');
    await expect(row).toContainText('Schlossplatz');
    await expect(row).toHaveAttribute('data-status', 'done', { timeout: 20_000 });
    await expect(row).toContainText(/Fertig · \d+ Teile/);
    expect(seen.filter((u) => hostOf(u) === 'overpass-api.de').length).toBeGreaterThanOrEqual(1);
    // Every request is a POST with the query in its body, never in the address.
    for (const u of seen.filter((u) => hostOf(u) === 'overpass-api.de'))
      expect(u).not.toContain('data=');
    // The map draws its own tiles for the built area.
    const map = page.getByTestId('tile-map');
    await expect.poll(() => map.locator('img[src^="blob:"]').count()).toBeGreaterThan(0);
    await test
      .info()
      .attach('own-map-built', { body: await map.screenshot(), contentType: 'image/png' });

    // "Genauer machen": the same area again at the full level (buildings, paths, names).
    await raiseSheet(page);
    const before = seen.filter((u) => hostOf(u) === 'overpass-api.de').length;
    await row.getByRole('button', { name: 'Genauer machen' }).click();
    await expect(row).toHaveAttribute('data-status', 'done', { timeout: 20_000 });
    await expect(row).toContainText(/genau · Fertig/);
    expect(seen.filter((u) => hostOf(u) === 'overpass-api.de').length).toBeGreaterThan(before);
    await expect(row.getByRole('button', { name: 'Genauer machen' })).toHaveCount(0);

    // Zoomed out, the shown area has cells no own map holds: "Hier erweitern" builds just those
    // (two steps: a wide desktop window at z12 would mean dozens of cells, a second each; the narrow
    // phone stage at z14 still lies inside the built area, so it takes a third).
    for (let i = 0; i < (isMobile ? 3 : 2); i++)
      await page.getByRole('button', { name: 'Verkleinern' }).click();
    await page.getByTestId('map-extend').click();
    await expect(page.getByTestId('map-region')).toHaveCount(2);
    // The e2e clock is frozen, so both regions share a creation time: find the new one by name.
    const section = page.getByTestId('map-region').filter({ hasText: 'Kartenausschnitt' });
    await expect(section).toHaveCount(1);
    await expect(section).toHaveAttribute('data-status', 'done', { timeout: 45_000 });

    await raiseSheet(page);
    await page.getByRole('button', { name: 'Alle Karten löschen' }).click();
    await expect(page.getByText('Alle eigenen Karten löschen?')).toBeVisible();
    await page.getByRole('button', { name: 'Alle Karten löschen' }).click();
    await expect(page.getByTestId('map-region')).toHaveCount(0);
  });

  test('a region file on an own host is copied with range requests; the map data service is never asked', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    const fileRequests = () => seen.filter((u) => hostOf(u) === 'maps.example');
    await enable(page, 'maps');
    // The address of the file is a module setting (saved on leaving the field).
    await ready(page, '/settings/modules/maps');
    const field = page.getByLabel('Kartendatei (Adresse)');
    await field.fill('https://maps.example/nemostadt.pmtiles');
    await field.blur();
    // The save is asynchronous: leaving the page before it landed would drop it.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            new Promise<string>((resolve, reject) => {
              const open = indexedDB.open('taschenmesser');
              open.onerror = () => reject(open.error);
              open.onsuccess = () => {
                const req = open.result.transaction('_settings').objectStore('_settings').getAll();
                req.onsuccess = () => {
                  open.result.close();
                  resolve(JSON.stringify(req.result));
                };
                req.onerror = () => reject(req.error);
              };
            }),
        ),
      )
      .toContain('https://maps.example/nemostadt.pmtiles');
    await ready(page, '/settings/modules/maps');
    await expect(page.getByLabel('Kartendatei (Adresse)')).toHaveValue(
      'https://maps.example/nemostadt.pmtiles',
    );
    expect(fileRequests()).toEqual([]);

    await ready(page, '/maps?view=map');
    await page.getByLabel('Ort oder Adresse suchen').fill('Schlossplatz Erlangen');
    await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
    await page
      .getByTestId('map-hits')
      .getByText(/Schlossplatz, Erlangen/)
      .click();
    await page
      .getByTestId('map-selection')
      .getByRole('button', { name: 'Mehr zu diesem Ort' })
      .click();
    await page.getByRole('menuitem', { name: 'Eigene Karte erzeugen' }).click();
    const row = page.getByTestId('map-region');
    await expect(row).toHaveAttribute('data-status', 'done', { timeout: 30_000 });
    await expect(row).toContainText(/aus Kartendatei · genau · Fertig/);
    await expect(row).toContainText('Kartendaten © OpenStreetMap-Mitwirkende (Beispiel)');
    await expect(row.getByRole('button', { name: 'Genauer machen' })).toHaveCount(0);
    expect(seen.filter((u) => hostOf(u) === 'overpass-api.de')).toEqual([]);
    expect(fileRequests().length).toBeGreaterThan(1);
    // The map draws the copied tiles itself.
    const map = page.getByTestId('tile-map');
    await expect.poll(() => map.locator('img[src^="blob:"]').count()).toBeGreaterThan(0);
    await test
      .info()
      .attach('own-map-file', { body: await map.screenshot(), contentType: 'image/png' });
  });

  test('the search answers from the own map first; the words go online only on click', async ({
    page,
  }) => {
    const seen = await mockOsm(page);
    const nominatim = () => seen.filter((u) => hostOf(u) === 'nominatim.openstreetmap.org');
    await enable(page, 'maps');
    await ready(page, '/maps');
    await storeSampleTown(page);
    await ready(page, '/maps?view=map');
    await page.getByLabel('Ort oder Adresse suchen').fill('Amsel');
    await page.locator('main form').getByRole('button', { name: 'Suchen' }).click();
    const own = page.getByTestId('map-own-hits');
    await expect(own).toContainText('Amselweg');
    await expect(own).toContainText('Straße · Nemostadt (Beispiel)');
    await expect(page.getByText('Aus deiner Karte')).toBeVisible();
    expect(nominatim()).toEqual([]);
    await expect(page.getByTestId('map-hits')).toHaveCount(0);
    // The words leave the device on this click only.
    await page.getByTestId('map-search-online').click();
    await expect(page.getByTestId('map-hits')).toContainText('Erlangen');
    expect(nominatim()).toHaveLength(1);
    // A hit of the own map opens the place on the map.
    await own.getByText('Amselweg').click();
    await expect(page.getByTestId('map-selection')).toContainText('Amselweg');
    await expect(page.getByTestId('tile-map')).toBeVisible();
  });
  test('„Ort eintragen“: 2 clicks and 2 × Enter from the list to the saved place', async ({
    page,
  }) => {
    await mockOsm(page);
    await enable(page, 'maps');
    // The map's one-time notice was read on an earlier visit (the first visit: next test).
    await page.goto('/maps?view=map');
    await page.getByRole('dialog').getByRole('button', { name: 'Verstanden' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await ready(page, '/maps');
    // Click 1: the one action of the page (desktop: in the head; phone: the plus of the bottom bar).
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    const search = page.getByLabel('Ort oder Adresse suchen');
    await expect(search).toBeFocused();
    await page.keyboard.insertText('Schlossplatz Erlangen');
    await page.keyboard.press('Enter');
    // Click 2: the hit. The form opens with the place, without a detour over "Als Ort speichern".
    await page
      .getByTestId('map-hits')
      .getByText(/Schlossplatz, Erlangen/)
      .click();
    const dialog = page.getByRole('dialog', { name: 'Ort eintragen' });
    await expect(dialog.getByLabel('Name')).toHaveValue('Schlossplatz');
    await expect(dialog.getByLabel('Name')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog).toHaveCount(0);
    await expect(page.getByTestId('map-marker')).toHaveAttribute('aria-label', 'Schlossplatz');
    // A hit picked without "Ort eintragen" before only shows the place, as before.
    await search.fill('Schlossplatz Erlangen');
    await search.press('Enter');
    await page
      .getByTestId('map-hits')
      .getByText(/Schlossplatz, Erlangen/)
      .click();
    await expect(page.getByTestId('map-selection')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
  test('„Ort eintragen“ on the first visit: the notice first, then the search has the focus', async ({
    page,
  }) => {
    await mockOsm(page);
    await enable(page, 'maps');
    await page.goto('/maps');
    await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
    const notice = page.getByRole('dialog');
    await expect(notice.getByTestId('notice-dialog')).toBeVisible();
    const search = page.getByLabel('Ort oder Adresse suchen');
    await expect(search).not.toBeFocused();
    await notice.getByRole('button', { name: 'Verstanden' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(search).toBeFocused();
    await page.keyboard.insertText('Schlossplatz Erlangen');
    await expect(search).toHaveValue('Schlossplatz Erlangen');
  });
});
