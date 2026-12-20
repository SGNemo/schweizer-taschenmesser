import { expect, type Page } from '@playwright/test';
import { bootDev, test } from './helpers';

/**
 * UI round 6, overview + settings + libraries (docs/qa/round-6, ids U19, U49, U03, U31, U54, U55, U32), measured on
 * the seeded Dev-Preview: the overview grid has no holes, "Jetzt wichtig" ends flush with the day cards, the settings
 * cards never break inside a word and line up with the status tiles, the navigation state stays on its line, the
 * current settings group is marked, the phone's status tiles keep their context line, and library cards of one row
 * have the same head and foot.
 */
async function start(page: Page, path: string) {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    localStorage.setItem('tm-show-preview', '1');
    if (innerWidth >= 900) localStorage.setItem('__tmPlatformKind', 'desktop');
  });
  await bootDev(page);
  await page.goto(path);
  await expect(page.locator('main h1').first()).toBeVisible();
}

/** Words whose glyphs sit on two lines inside `root` (the round-6 tour's `wordBreaks` detector, trimmed). */
function wordBreaks(page: Page, root: string) {
  return page.evaluate((sel) => {
    const scope = document.querySelector(sel);
    if (!scope) return ['no scope'];
    const out: string[] = [];
    for (const el of Array.from(scope.querySelectorAll<HTMLElement>('*'))) {
      if (el.children.length > 0 || (el.textContent ?? '').trim().length < 6) continue;
      const node = el.firstChild;
      if (!node || node.nodeType !== Node.TEXT_NODE) continue;
      const s = getComputedStyle(el);
      const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.3;
      const text = node.textContent ?? '';
      const re = /[A-Za-zÄÖÜäöüß0-9€.,%]{5,}/g;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text))) {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0);
        if (rects.length > 1 && Math.abs(rects[0]!.top - rects[rects.length - 1]!.top) > lh * 0.5)
          out.push(m[0]);
      }
    }
    return out;
  }, root);
}

test.describe('UI round 6 – desktop 1920', () => {
  test.use({
    viewport: { width: 1920, height: 1080 },
    seeded: { scale: 'small', desktop: true, preview: true },
  });

  test('U19 + 2026-12-17: a card is stretched only down to the card under it or to its band end', async ({
    page,
  }) => {
    await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
    await start(page, '/');
    const grid = page.getByTestId('home-grid');
    await expect(grid).not.toHaveAttribute('data-settling');
    // Ü2 (QA round 7) had half-empty cards pulled past their band. Since 2026-12-17 (maintainer: no gaps, "zur Not
    // Module mit leerem Platz"; docs/decisions/ui-shell-identity-40-overview.md) a card may grow by more than a few
    // rows only to close its band: its bottom then is the band's lowest bottom. Where the cards sit is pinned by
    // overview-pack.seed.spec.ts; here: the grid aligns at the start and a card that is far taller than its content
    // ends exactly at its band's end.
    // Lazy widgets load late: poll until the grid has settled.
    const pulled = () =>
      grid.evaluate((g) => {
        const kids = Array.from(g.children) as HTMLElement[];
        const frame = kids.map((k) => k.getBoundingClientRect().height);
        // The content height: the same cards without the stretch (taken off and put back in one task, never painted).
        const off = document.createElement('style');
        off.textContent =
          '[data-testid="home-grid"] > * { min-height: 0 !important } [data-testid="home-grid"] > * > section { flex-grow: 0 !important }';
        document.head.append(off);
        const content = kids.map((k) => {
          const card = k.querySelector(':scope > section');
          return (card ?? k).getBoundingClientRect().height;
        });
        off.remove();
        // the band of each child: the area headings (`home-area-…`) split the grid
        let band = 0;
        const bandOf = kids.map((k) =>
          (k.getAttribute('data-testid') ?? '').startsWith('home-area-') ? ++band : band,
        );
        const bottom = kids.map((k) => k.getBoundingClientRect().bottom);
        const bandEnd = (b: number) =>
          Math.max(
            ...kids
              .filter(
                (k, j) =>
                  bandOf[j] === b &&
                  !(k.getAttribute('data-testid') ?? '').startsWith('home-area-'),
              )
              .map((k) => k.getBoundingClientRect().bottom),
          );
        return {
          alignItems: getComputedStyle(g).alignItems,
          pulled: kids
            .map((k, i) => ({
              id: k.getAttribute('data-testid'),
              by: Math.round(frame[i]! - content[i]!),
              short: Math.round(bandEnd(bandOf[i]!) - bottom[i]!),
            }))
            .filter((x) => x.by > 64 && Math.abs(x.short) > 1)
            .map((x) => `${x.id} +${x.by}, ${x.short} px above its band end`),
        };
      });
    await expect.poll(pulled, { timeout: 15_000 }).toEqual({ alignItems: 'start', pulled: [] });
  });

  test('U19: editing shows the same grid in the saved order; Fertig keeps it', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
    await start(page, '/');
    const grid = page.getByTestId('home-grid');
    await expect(grid).not.toHaveAttribute('data-settling');
    const order = () =>
      grid.evaluate((g) => Array.from(g.children).map((c) => c.getAttribute('data-testid')));
    // The grid builds up in two steps (the rest of the cards in a transition, QA 8 Z1): between them it is not
    // settling either, so read the order once it holds still over two reads.
    let last: (string | null)[] = [];
    await expect
      .poll(
        async () => {
          const now = await order();
          const still = now.length > 0 && JSON.stringify(now) === JSON.stringify(last);
          last = now;
          return still;
        },
        { timeout: 15_000, intervals: [500] },
      )
      .toBe(true);
    await expect(grid).not.toHaveAttribute('data-settling');
    const before = await order();
    await page.getByRole('button', { name: 'Anpassen' }).click();
    // Editing reorders by position: the cards keep the saved order (hidden ones join in between), nothing repacks them.
    expect((await order()).filter((id) => before.includes(id))).toEqual(before);
    await page.getByRole('button', { name: 'Fertig' }).click();
    await expect.poll(order).toEqual(before);
  });

  test('U49: the calm overview ends flush with the "Heute" card', async ({ page }) => {
    await start(page, '/');
    // The seeded calm view shows the "Heute" card alone: it holds "Heute dran" and "Gewohnheiten" (QA round 7 H3; no
    // pins); wait for it before measuring. Since package 0b-7 "Kurz" has no agenda: the strip ends where the cards end.
    const widgets = page.locator('[data-testid="home-grid"] > [data-testid^="widget-"]');
    await expect(widgets).toHaveCount(1);
    await expect(page.getByTestId('agenda')).toHaveCount(0);
    const strip = page.locator('section[aria-label="Jetzt wichtig"] > ul').first();
    await expect(strip).toBeVisible();
    const list = await strip.boundingBox();
    const cards = await strip
      .locator(':scope > li')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().right));
    const grid = await page.getByTestId('home-grid').boundingBox();
    expect(list && grid).toBeTruthy();
    // P5 B: at 1920 the strip stands in the aside right of the cards, its cards one per row, and ends where the frame
    // ends; the "Heute" card alone fills the main zone (`.single`).
    expect(cards.length).toBeGreaterThan(0);
    expect(list!.x).toBeGreaterThan(grid!.x + grid!.width);
    const frameRight = await page
      .getByTestId('home-grid')
      .evaluate((g) => g.closest('[data-view]')!.getBoundingClientRect().right);
    expect(Math.abs(Math.max(...cards) - frameRight)).toBeLessThan(2);
    const card = await widgets.first().boundingBox();
    expect(Math.abs(card!.width - grid!.width)).toBeLessThan(2);
    // The "Heute" card comes first.
    await expect(widgets.first()).toHaveAttribute('data-testid', 'widget-todos:next');
  });

  test('U03 + U31: settings cards never break inside a word and line up; the nav state keeps its line', async ({
    page,
  }) => {
    await start(page, '/settings');
    await expect(page.getByTestId('settings-overview')).toBeVisible();
    // The status lines come once the module states and their first reads are known (0b-8, C4).
    await expect(page.getByTestId('settings-status')).toHaveAttribute('aria-busy', 'false');
    expect(await wordBreaks(page, '#main')).toEqual([]);
    const tiles = await page
      .getByTestId('settings-status')
      .locator(':scope > li')
      .evaluateAll((els) => els.slice(0, 3).map((e) => Math.round(e.getBoundingClientRect().left)));
    const cards = await page
      .getByTestId('settings-overview')
      .locator('li')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
    expect(cards).toEqual(tiles);
    // "Benachrichtigungen" with its state is one line, as tall as a link without a state.
    const nav = page.locator('nav').filter({ has: page.locator('a[href="/settings/security"]') });
    const withState = await nav.locator('a[href="/settings/notifications"]').boundingBox();
    const plain = await nav.locator('a[href="/settings/security"]').boundingBox();
    expect(withState!.height).toBeLessThanOrEqual(plain!.height + 1);
  });

  test('U54: the current settings group is marked and the text line names its values', async ({
    page,
  }) => {
    await start(page, '/settings/appearance');
    const subnav = page.getByTestId('subnav-darstellung');
    await expect(subnav.locator('a[aria-current]')).toHaveCount(1);
    await expect(subnav.locator('a').first()).toHaveAttribute('aria-current', 'location');
    await expect(page.locator('main')).toContainText('Textgröße normal · Zeilenabstand normal');
    await subnav.locator('a').nth(1).click();
    await expect(subnav.locator('a').nth(1)).toHaveAttribute('aria-current', 'location');
  });

  test('U32: tool rows share head height, library rows keep Details and switch on one line', async ({
    page,
  }) => {
    await start(page, '/tools');
    // The cards arrive with the tool list: wait for them before measuring.
    await expect(page.locator('[data-testid^="tool-"]').nth(3)).toBeVisible();
    const heads = await page
      .locator('[data-testid^="tool-"] > div:first-child')
      .evaluateAll((els) =>
        els.map((e) => {
          const r = e.getBoundingClientRect();
          return {
            top: Math.round(e.closest('li')!.getBoundingClientRect().top),
            h: Math.round(r.height),
          };
        }),
      );
    expect(heads.length).toBeGreaterThan(3);
    const byRow = new Map<number, Set<number>>();
    for (const h of heads) byRow.set(h.top, (byRow.get(h.top) ?? new Set()).add(h.h));
    for (const [top, set] of byRow) expect([...set], `tool row at ${top}`).toHaveLength(1);

    await page.goto('/library');
    await expect(page.locator('[data-testid^="module-"] [role="switch"]').nth(3)).toBeVisible();
    // Every module row (the shared row of /tools and Einstellungen → Module): "Details" and the switch share one
    // actions line, the switch right of the link and a 44 px target, the same in every row.
    const rows = await page.locator('[data-testid^="module-"]').evaluateAll((els) =>
      els
        .map((row) => {
          const details = row.querySelector('a[href^="/library/"]')?.getBoundingClientRect();
          const sw = row.querySelector('[role="switch"]')?.getBoundingClientRect();
          return details && sw
            ? {
                centre: Math.abs(details.top + details.height / 2 - (sw.top + sw.height / 2)),
                after: sw.left - details.right,
                h: sw.height,
              }
            : null;
        })
        .filter((x): x is { centre: number; after: number; h: number } => x !== null),
    );
    expect(rows.length).toBeGreaterThan(3);
    for (const r of rows) {
      expect(r.centre, 'Details and switch on one line').toBeLessThanOrEqual(2);
      expect(r.after, 'switch right of Details').toBeGreaterThanOrEqual(0);
      expect(r.h, 'switch 44 px').toBeGreaterThanOrEqual(44);
    }
  });
});

for (const width of [1280, 1024]) {
  test.describe(`UI round 6 – settings at ${width}`, () => {
    test.use({
      viewport: { width, height: 800 },
      seeded: { scale: 'small', desktop: true, preview: true },
    });

    test('U03: the overview cards keep their titles whole and inside the card', async ({
      page,
    }) => {
      await start(page, '/settings');
      await expect(page.getByTestId('settings-overview')).toBeVisible();
      expect(await wordBreaks(page, '[data-testid="settings-overview"]')).toEqual([]);
      const spill = await page
        .getByTestId('settings-overview')
        .locator('a')
        .evaluateAll((cards) =>
          cards.flatMap((card) => {
            const box = card.getBoundingClientRect();
            return Array.from(card.querySelectorAll<HTMLElement>('span'))
              .filter((e) => e.getBoundingClientRect().right > box.right - 1)
              .map((e) => e.textContent ?? '');
          }),
        );
      expect(spill).toEqual([]);
    });
  });
}

test.describe('UI round 6 – empty app 1920', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('U39: an empty widget is as tall as its one line, not its size class', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
    await start(page, '/');
    const empty = page.locator('[data-testid="home-grid"] > [data-empty]');
    await expect(empty.first()).toBeVisible();
    // The widgets load one by one after the page: until a card has swapped its skeleton for the empty state it keeps
    // its size class's height, and the grid marks it `data-empty` one frame after the swap. Measure the settled grid.
    await expect(page.locator('[data-testid="home-grid"] [class*="skeleton"]')).toHaveCount(0);
    const tall = async () => {
      const heights = await empty.evaluateAll((els) =>
        els.map((e) => [
          e.getAttribute('data-testid'),
          Math.round(e.getBoundingClientRect().height),
        ]),
      );
      // as tall as its content: one line and its step – two lines where a narrow card wraps its sentence
      return { many: heights.length > 3, tall: heights.filter(([, h]) => Number(h) > 210) };
    };
    await expect.poll(tall).toEqual({ many: true, tall: [] });
  });
});

test.describe('UI round 6 – phone 412', () => {
  test.use({
    viewport: { width: 412, height: 915 },
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'small', preview: true },
  });

  test('U55: the status tiles show no cut text and stay a strip', async ({ page }) => {
    await start(page, '/settings');
    // A line that only explains the state or the category stays off the phone, so the head stays a strip (focus
    // rule): the tiles are no taller than with the old one-line clamp (288 px on develop, 247 px here).
    const tiles = await page.getByTestId('settings-status').boundingBox();
    expect(tiles!.height).toBeLessThanOrEqual(290);
    const clipped = await page
      .getByTestId('settings-status')
      .locator('span')
      .evaluateAll((els) =>
        els
          .filter((e) => e.children.length === 0 && e.scrollHeight > e.clientHeight + 1)
          .map((e) => e.textContent ?? ''),
      );
    expect(clipped).toEqual([]);
  });
});
