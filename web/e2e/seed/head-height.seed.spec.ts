import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page } from '@playwright/test';
import { pageSettled, test } from './helpers';
import { DESKTOP, MODULE_IDS, moduleRoutes, openPage, PHONE, startSeeded } from './guards';

/**
 * The module head of Identity 4.0 (UI audit 2026-11, package 0b-2, rule 2): one title row with the page's tabs at its
 * lower edge. On every module page of the seeded app the head is at most 120 px high on the desktop (title row +
 * tabs) and at most 97 px on the phone (4 + 44 title row + 48 tabs + 1, QA 7 HD4: no module row); a stage head (the modules whose
 * manifest says `head: 'stage'`: weather, music) may be up to 320 px and stays above the fold. Nothing in the head
 * runs past its edge, nothing in it scrolls sideways (the tabs fold into „Weitere ▾“), and on the phone the title row holds
 * no control of its own but the title as the module switch (QA 7 HD4; the placeholder of „Werte ausblenden“ shows a
 * value, it adds nothing): the plus in the bottom bar is the entry.
 *
 * QA 7 (K1, K2, W6): on the desktop the places are fixed from the right – gear · ⋯ · action · figure: the gear is in every
 * module at one x per page width (at 1440 and at 1920; a `reading` page's head ends where a `wide` page's does, `full`
 * keeps its gutter), the ⋯ stands right left of it or its place is kept free. A stage's rows stand on plain ground,
 * never on its picture.
 *
 * The pages come from the manifests (`guards.ts`), so a new module is measured without an edit here. The height is
 * the head's own box (`[data-testid="module-frame"]`); the notice above it (a weather hint) is not part of the head.
 */
const STANDARD_DESKTOP = 120;
const STANDARD_PHONE = 97;
const STAGE = 320;
const LAPTOP = { width: 1440, height: 900 } as const;

const MODULES = join(dirname(fileURLToPath(import.meta.url)), '../../src/modules');
/** The modules whose manifest declares the stage head. */
const STAGE_IDS = MODULE_IDS.filter((id) =>
  /\bhead:\s*'stage'/.test(readFileSync(join(MODULES, id, 'manifest.ts'), 'utf8')),
);

/** Optional: a folder for a picture of every first screen (`HEAD_SHOTS=<dir>`, used for the pull request). */
const SHOTS = process.env.HEAD_SHOTS;

interface Head {
  variant: string | null;
  height: number;
  /** Elements inside the head that reach past its box (wrapped or pushed out). */
  outside: string[];
  /** Buttons in the title row but the module switch (the phone's has none; the tabs are navigation). */
  buttons: string[];
  /** The title's module switch (phone, QA 7 HD4): how many the title row holds. */
  switches: number;
  /** Elements in the head that scroll sideways or hide entries past their edge (QA 7 HD4: none). */
  scrollers: string[];
  scrollWidth: number;
  clientWidth: number;
  /** The head has its title row (without it the checks on the row would pass on nothing). */
  hasTitleRow: boolean;
  /** The h1 is cut off (its text is wider than its box). */
  titleCut: boolean;
  /** The figure's number is cut off or pushed out of the row. */
  valueCut: boolean;
  /** The figure's context line is shortened (it ends in an ellipsis). */
  detailCut: boolean;
  /** The page put its views into the row of the tabs. */
  hasTabs: boolean;
  /** The frame keeps that row from the first paint (`identity.tabs` in the manifest). */
  holdsTabs: boolean;
  /** Desktop places (QA 7 K1): left edge of the gear, of the page's ⋯ and of the kept-free ⋯ place (null: none). */
  gearX: number | null;
  moreX: number | null;
  morePlaceX: number | null;
  /** Layout of the page (`manifest.layout`, the head's `data-width`). */
  width: string | null;
  /** A row of the head (title row, module row, tabs) lies on the stage's picture. */
  rowOnPicture: boolean;
}

/** Runs in the page. */
function readHead(): Head | null {
  const head = document.querySelector<HTMLElement>('[data-testid="module-frame"]');
  if (!head) return null;
  const box = head.getBoundingClientRect();
  const outside: string[] = [];
  for (const el of Array.from(head.querySelectorAll<HTMLElement>('*'))) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
    // A row that scrolls sideways (tabs, module row) holds entries beyond the edge on purpose.
    if (el.closest('nav') || el.parentElement?.closest('[data-slot="tabs"]')) continue;
    if (el.closest('[data-slot="backdrop"], [aria-hidden="true"]')) continue;
    if (r.bottom > box.bottom + 1 || r.right > box.right + 1 || r.left < box.left - 1)
      outside.push(`${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 30)}`);
  }
  const titleRow = head.querySelector('[data-testid="module-title-row"]');
  const controls = Array.from(
    titleRow?.querySelectorAll<HTMLElement>('button, a[href]') ?? [],
  ).filter((b) => b.getBoundingClientRect().width > 0);
  const buttons = controls
    .filter((b) => b.dataset.testid !== 'module-switch')
    .map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
  const scrollers = [head, ...Array.from(head.querySelectorAll<HTMLElement>('*'))]
    .filter((el) => {
      if (el.closest('[aria-hidden="true"]')) return false;
      const x = getComputedStyle(el).overflowX;
      // A text that ends in an ellipsis is cut on purpose (title, context line); a row of entries never is.
      if (getComputedStyle(el).textOverflow === 'ellipsis') return false;
      const row = el.tagName === 'NAV' || el.getAttribute('role') === 'group';
      return (
        (['auto', 'scroll'].includes(x) || (row && x !== 'visible')) &&
        el.scrollWidth > el.clientWidth + 1
      );
    })
    .map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 30)}`);
  return {
    variant: head.getAttribute('data-head'),
    height: Math.round(box.height),
    outside,
    buttons,
    switches: controls.length - buttons.length,
    scrollers,
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    hasTitleRow: !!titleRow,
    titleCut: (() => {
      const h1 = head.querySelector('h1');
      return !!h1 && h1.scrollWidth > h1.clientWidth;
    })(),
    valueCut: (() => {
      const figure = titleRow?.querySelector<HTMLElement>('[data-testid="module-figure"]');
      if (!figure || !figure.getBoundingClientRect().width) return false;
      const row = titleRow!.getBoundingClientRect();
      const f = figure.getBoundingClientRect();
      return (
        figure.scrollWidth > figure.clientWidth + 1 ||
        f.right > row.right + 1 ||
        f.left < row.left - 1
      );
    })(),
    detailCut: Array.from(
      titleRow?.querySelectorAll<HTMLElement>('[data-testid="module-figure"] span') ?? [],
    )
      // The context line is the one that hides its overflow behind an ellipsis (the number never does).
      .filter((el) => getComputedStyle(el).textOverflow === 'ellipsis')
      .some((el) => el.scrollWidth > el.clientWidth + 1),
    hasTabs: (head.querySelector('[data-slot="tabs"]')?.childElementCount ?? 0) > 0,
    holdsTabs: head.querySelector('[data-slot="tabs"]')?.getAttribute('data-hold') === 'true',
    ...(() => {
      const actions = titleRow?.querySelector('[data-testid="module-actions"]');
      const x = (el: Element | null | undefined) => {
        const r = el?.getBoundingClientRect();
        return r && r.width > 0 ? Math.round(r.left) : null;
      };
      const more = Array.from(actions?.querySelectorAll('[aria-haspopup="menu"]') ?? []).at(-1);
      return {
        gearX: x(actions?.querySelector('[data-testid="settings-link"]')),
        moreX: x(more),
        morePlaceX: x(actions?.querySelector('[data-testid="module-more-place"]')),
      };
    })(),
    width: head.querySelector('[data-width]')?.getAttribute('data-width') ?? null,
    rowOnPicture: (() => {
      const picture = head.querySelector('[data-testid="module-stage"]')?.getBoundingClientRect();
      if (!picture) return false;
      return Array.from(
        head.querySelectorAll('[data-testid="module-title-row"], [data-slot="tabs"]'),
      )
        .map((el) => el.getBoundingClientRect())
        .some((r) => r.height > 0 && r.bottom > picture.top + 1 && r.top < picture.bottom - 1);
    })(),
  };
}

async function check(page: Page, phone: boolean, theme: string) {
  await startSeeded(page, { phone });
  const routes = moduleRoutes(phone);
  // Every module of this window is measured: the list comes from the manifests, never from a number in here.
  expect(routes.length).toBeGreaterThan(STAGE_IDS.length);
  const seen: Record<string, number> = {};
  /** Desktop: the gear's x per page width (QA 7 K1, K2). */
  const gears: Record<string, Record<string, number | null>> = {};
  for (const path of routes) {
    await openPage(page, path);
    const id = path.slice(1);
    const head = await page.evaluate(readHead);
    expect(head, `${path}: the page has a module head`).not.toBeNull();
    if (!head) continue;
    const stage = STAGE_IDS.includes(id);
    expect.soft(head.variant, `${path}: head variant`).toBe(stage ? 'stage' : 'standard');
    const limit = stage ? STAGE : phone ? STANDARD_PHONE : STANDARD_DESKTOP;
    expect.soft(head.height, `${path}: head height (limit ${limit} px)`).toBeLessThanOrEqual(limit);
    expect.soft(head.outside, `${path}: nothing in the head leaves its box`).toEqual([]);
    expect
      .soft(head.scrollWidth, `${path}: no sideways overflow`)
      .toBeLessThanOrEqual(head.clientWidth);
    expect.soft(head.scrollers, `${path}: nothing in the head scrolls sideways`).toEqual([]);
    if (phone) {
      expect
        .soft(head.buttons, `${path}: the phone's title row holds no control but the switch`)
        .toEqual([]);
      expect.soft(head.switches, `${path}: at most one module switch`).toBeLessThanOrEqual(1);
    } else expect.soft(head.switches, `${path}: no module switch on the desktop`).toBe(0);
    // QA 7 W6: the stage's picture carries no row (title row, module row, tabs stand on plain ground).
    expect.soft(head.rowOnPicture, `${path}: a row of the head lies on the picture`).toBe(false);
    if (!phone) {
      // QA 7 K1: fixed places from the right – the gear in every module, the ⋯ right beside it or its place kept free.
      expect.soft(head.gearX, `${path}: the head has its gear`).not.toBeNull();
      const more = head.moreX ?? head.morePlaceX;
      expect.soft(more, `${path}: the ⋯ or its free place`).not.toBeNull();
      if (head.gearX !== null && more !== null)
        expect.soft(head.gearX - more, `${path}: the ⋯ place is right left of the gear`).toBe(48);
      expect
        .soft(
          head.moreX !== null && head.morePlaceX !== null,
          `${path}: the free ⋯ place stays hidden beside a ⋯`,
        )
        .toBe(false);
      // Every layout but `full` (which keeps its gutter, like its page) shares the wide head's edge.
      const group = head.width === 'full' ? 'full' : 'module';
      (gears[group] ??= {})[path] = head.gearX;
    }
    expect.soft(head.hasTitleRow, `${path}: the head has a title row`).toBe(true);
    // The title is the head's orientation: the figure beside it gives way first, the h1 is never cut.
    expect.soft(head.titleCut, `${path}: the h1 is cut off`).toBe(false);
    expect.soft(head.valueCut, `${path}: the figure's number is cut or leaves the row`).toBe(false);
    // The context line gives way only under pressure: on the wide desktop there is room, so it is whole there.
    if (!phone)
      expect
        .soft(head.detailCut, `${path}: the figure's context line is cut although there is room`)
        .toBe(false);
    // U01: the manifest says whether the entry page has views, so the row is there before the page's code is.
    expect
      .soft(head.holdsTabs, `${path}: \`identity.tabs\` in the manifest matches the page's views`)
      .toBe(head.hasTabs);
    seen[path] = head.height;
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({
        path: join(SHOTS, `${phone ? 'phone' : 'desktop'}-${theme}-${id}.png`),
        clip: phone
          ? { x: 0, y: 0, width: PHONE.width, height: 400 }
          : { x: 0, y: 0, width: DESKTOP.width, height: 420 },
      });
    }
  }
  // QA 7 K1, K2: one x of the gear in every module of a page width (reading pages included).
  for (const [group, xs] of Object.entries(gears))
    expect
      .soft(new Set(Object.values(xs)).size, `gear x of every ${group} page: ${JSON.stringify(xs)}`)
      .toBe(1);
  // The numbers of this run, for the pull request text.
  console.log(`head heights ${phone ? 'phone' : 'desktop'}: ${JSON.stringify(seen)}`);
  if (!phone) console.log(`gear x at ${page.viewportSize()?.width}: ${JSON.stringify(gears)}`);
}

for (const theme of SHOTS ? (['light', 'dark'] as const) : (['light'] as const)) {
  test.describe(`module head: one title row with tabs (Identity 4.0), ${theme}`, () => {
    test.use({ colorScheme: theme });
    test.setTimeout(240_000);

    // 1920 (the guards' desktop) and 1440 (the common laptop of QA 7): the gear at one x in each.
    for (const viewport of [DESKTOP, LAPTOP])
      test.describe(`desktop ${viewport.width}`, () => {
        test.use({ viewport, seeded: { scale: 'small', desktop: true, preview: true } });

        test(`every module head ≤ ${STANDARD_DESKTOP} px, a stage ≤ ${STAGE} px, the gear at one x`, async ({
          page,
        }) => {
          await check(page, false, theme);
        });
      });

    test.describe('phone', () => {
      test.use({
        viewport: PHONE,
        isMobile: true,
        hasTouch: true,
        seeded: { scale: 'small', preview: true },
      });

      test(`every module head ≤ ${STANDARD_PHONE} px, a stage ≤ ${STAGE} px, no control in it`, async ({
        page,
      }) => {
        await check(page, true, theme);
      });
    });
  });
}

// Design check of packages 0b-1 to 0b-3, finding K3 (package 0b-4b, part 2): the loop above measures the weather
// stage without a place, the empty stage. With weather data the stage carried 394 px on the phone. Measured here
// with a place and an invented forecast: the stage keeps its limit, and no row of the head lies on the picture.
test.describe('weather stage with weather data (K3)', () => {
  test.setTimeout(120_000);
  for (const phone of [false, true]) {
    test.describe(phone ? 'phone' : 'desktop', () => {
      test.use(
        phone
          ? {
              viewport: PHONE,
              isMobile: true,
              hasTouch: true,
              seeded: { scale: 'small', preview: true },
            }
          : { viewport: DESKTOP, seeded: { scale: 'small', desktop: true, preview: true } },
      );
      test(`the stage with a forecast is ≤ ${STAGE} px`, async ({ page }) => {
        const { mockWeather, pickWeatherPlace } = await import('../weather-mock');
        await mockWeather(page);
        await startSeeded(page, { phone });
        expect(await pickWeatherPlace(page), 'a place was picked').toBe(true);
        await openPage(page, '/weather');
        await expect(page.getByTestId('weather-temp')).toBeVisible();
        await pageSettled(page);
        const head = await page.evaluate(readHead);
        expect(head?.variant).toBe('stage');
        expect(head?.height, `stage height with data (limit ${STAGE} px)`).toBeLessThanOrEqual(
          STAGE,
        );
        expect(head?.outside, 'nothing in the stage leaves its box').toEqual([]);
        expect(head?.rowOnPicture, 'no row of the head lies on the picture (QA 7 W6)').toBe(false);
        if (SHOTS) {
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({
            path: join(SHOTS, `${phone ? 'phone' : 'desktop'}-weather-data.png`),
          });
        }
        // QA 7 HD4: the phone's head has no module row any more, so nothing of the head can lie across the sun.
        await expect(page.locator('nav[data-module-row]')).toHaveCount(0);
        console.log(`weather stage with data ${phone ? 'phone' : 'desktop'}: ${head?.height}`);
      });
    });
  }
});
