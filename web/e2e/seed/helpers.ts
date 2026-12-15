import { test as base, expect, type BrowserContextOptions, type Page } from '@playwright/test';
import { settled } from '../helpers';

/** Reference date of all seeded E2E data (`page.clock.setFixedTime`). Seed version in the status. */
export const SEED_TODAY = '2026-09-29';

/**
 * Prepares a page of the dev-flavoured app (`playwright.config.ts` project `seed-dev`): fixed
 * clock, and the first-start auto-fill switched off unless a test is about it.
 */
export async function bootDev(page: Page, opts: { autofill?: boolean } = {}) {
  await page.clock.setFixedTime(new Date(`${SEED_TODAY}T10:00:00`));
  if (!opts.autofill)
    await page.addInitScript(() => {
      try {
        localStorage.setItem('tm-seed-autofilled', '1');
      } catch {
        // storage blocked – then auto-fill would not run either
      }
    });
}

/** Settings → Entwickler → "Testdaten laden" for `scale` and waits until the status shows it. */
export async function seedApp(page: Page, scale: 'small' | 'medium' | 'large' = 'small') {
  await page.goto('/settings/developer');
  await expect(page.locator('main h1')).toBeVisible();
  const section = page.locator('section[aria-labelledby="developer"]');
  await section.getByLabel('Umfang').selectOption(scale);
  await section.getByTestId('seed-load').click();
  await expect(section.getByTestId('seed-status')).toContainText(SEED_TODAY, { timeout: 60_000 });
}

/** What a seeded snapshot holds: the seed scale and how the app was set up while seeding. */
export interface SeedSnapshot {
  scale: 'small' | 'medium' | 'large';
  /** Seed as the desktop app (`__tmPlatformKind`), so desktop-only modules get their data. */
  desktop?: boolean;
  /** Seed with "In Arbeit anzeigen" on (`tm-show-preview`). */
  preview?: boolean;
}

type State = Exclude<BrowserContextOptions['storageState'], string | undefined>;

/**
 * FEEL_ARRIVAL=<fade>,<hold|nohold> (e.g. `out60,nohold`): the Dev-Preview's "Seitenwechsel" setting
 * (`layout/arrival/devArrival.ts`) written before boot, so the feel measurement and the seed guards run per variant.
 * Unset: nothing written (the default, `linear120,hold`).
 */
function arrivalFromEnv(): { fade: string; hold: boolean } | undefined {
  const raw = process.env.FEEL_ARRIVAL;
  if (!raw) return undefined;
  const [fade = 'linear120', hold = 'hold'] = raw.split(',');
  if (!['linear120', 'out60', 'none'].includes(fade) || !['hold', 'nohold'].includes(hold))
    throw new Error(`FEEL_ARRIVAL: expected <linear120|out60|none>,<hold|nohold>, got ${raw}`);
  return { fade, hold: hold === 'hold' };
}

/**
 * `test` with a seeded start: `test.use({ seeded: { scale: 'medium' } })` gives every test a fresh context
 * whose IndexedDB and localStorage are a copy of an app that went through "Testdaten laden" once per worker
 * (`seedApp`, the real UI path; 10 to 13 s per call). Tests still write only to their own copy. Specs about
 * loading the seed itself (`seed.spec.ts`) keep calling `seedApp`. The snapshot is taken in a plain context
 * (no viewport or phone emulation; no seed code reads them) and built by the first test that needs it, which
 * gets two extra minutes on its timeout for that.
 */
export const test = base.extend<
  { seeded: SeedSnapshot | null },
  { seedSnapshot: { has: (o: SeedSnapshot) => boolean; get: (o: SeedSnapshot) => Promise<State> } }
>({
  seeded: [null, { option: true }],
  seedSnapshot: [
    async ({ browser }, provide, workerInfo) => {
      const cache = new Map<string, Promise<State>>();
      const { baseURL, locale, serviceWorkers } = workerInfo.project.use;
      const keyOf = (o: SeedSnapshot) => JSON.stringify([o.scale, !!o.desktop, !!o.preview]);
      await provide({
        has: (o) => cache.has(keyOf(o)),
        get: (o) => {
          let state = cache.get(keyOf(o));
          if (!state) {
            state = (async () => {
              const context = await browser.newContext({ baseURL, locale, serviceWorkers });
              try {
                const page = await context.newPage();
                await page.addInitScript(
                  ({ desktop, preview }) => {
                    if (desktop) localStorage.setItem('__tmPlatformKind', 'desktop');
                    if (preview) localStorage.setItem('tm-show-preview', '1');
                  },
                  { desktop: !!o.desktop, preview: !!o.preview },
                );
                await bootDev(page);
                await seedApp(page, o.scale);
                return await context.storageState({ indexedDB: true });
              } finally {
                await context.close();
              }
            })();
            cache.set(keyOf(o), state);
          }
          return state;
        },
      });
    },
    { scope: 'worker' },
  ],
  context: async ({ context }, provide) => {
    const arrival = arrivalFromEnv();
    if (arrival)
      await context.addInitScript((value) => {
        try {
          localStorage.setItem('nemo-dev-arrival', value);
        } catch {
          // storage blocked: the default arrival
        }
      }, JSON.stringify(arrival));
    await provide(context);
  },
  storageState: async ({ seeded, seedSnapshot, storageState }, provide, testInfo) => {
    if (!seeded) return provide(storageState);
    // Building the snapshot runs inside this test's time budget: give it the time seedApp may take.
    if (testInfo.timeout && !seedSnapshot.has(seeded))
      testInfo.setTimeout(testInfo.timeout + 120_000);
    await provide(await seedSnapshot.get(seeded));
  },
});

/** What `main` looks like right now, cheaply: element count, scroll height and text length. */
const mainSignature = (page: Page) =>
  page.evaluate(() => {
    const main = document.querySelector('main')!;
    return `${main.querySelectorAll('*').length}/${main.scrollHeight}/${(main.textContent ?? '').length}`;
  });

/**
 * Waits until `main` has stopped changing: five equal reads 250 ms apart (a full second without a change, so a late
 * card or chart still counts towards the shift measured after it). A page that never settles (a ticking clock) is
 * measured as it is after 10 s, like before.
 */
export async function mainSettled(page: Page) {
  await settled(() => mainSignature(page), { times: 5, interval: 250, timeout: 10_000 }).catch(
    () => undefined,
  );
}

/**
 * Waits until the overview has finished its build-up (`home/masonry.ts` `useGridBuildUp`): no card of the grid is still
 * a placeholder (`data-placeholder`, replaced by a new node when the card mounts), waits (`data-wait`) or loads
 * (`data-loading`). Scrolling to, measuring or clicking a card before that can hit a node that is replaced meanwhile.
 * The grid first stands empty and held (`data-hold`) while the overview head already shows, so it waits for a card.
 */
export async function overviewBuilt(page: Page) {
  const grid = page.getByTestId('home-grid');
  await expect(grid).not.toHaveAttribute('data-hold', { timeout: 30_000 });
  await expect(grid.locator('> [data-testid^="widget-"]').first()).toBeAttached({
    timeout: 30_000,
  });
  await expect(grid.locator('> :is([data-placeholder], [data-wait], [data-loading])')).toHaveCount(
    0,
    { timeout: 30_000 },
  );
}

/** One layout shift as the shift recorder of a spec writes it (`window.__shifts`). */
export interface Shift {
  at: number;
  value: number;
  sources: string[];
}

/** Once `main` has settled: the layout shift recorded so far (`window.__cls`) and its entries (`window.__shifts`). */
export async function settledShift(page: Page): Promise<{ cls: number; shifts: Shift[] }> {
  await mainSettled(page);
  return page.evaluate(() => {
    const w = window as unknown as { __cls: number; __shifts?: Shift[] };
    return { cls: w.__cls, shifts: w.__shifts ?? [] };
  });
}

// The condition waits of the app suite, for the seed specs from one place.
export { animationsDone, frames, pageSettled, settled } from '../helpers';

/** Writes rows (default envelope fields filled in) into the IndexedDB `taschenmesser`, keyed by store name. */
export async function put(page: Page, rowsByStore: Record<string, Record<string, unknown>[]>) {
  const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
  await page.evaluate(
    ({ rowsByStore, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(rowsByStore), 'readwrite');
          for (const [store, rows] of Object.entries(rowsByStore))
            for (const r of rows) tx.objectStore(store).put({ ...base, ...r });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { rowsByStore, base },
  );
}

/** Reads all rows of one store of the IndexedDB `taschenmesser`. */
export async function rows<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (store) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as T[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    store,
  );
}
