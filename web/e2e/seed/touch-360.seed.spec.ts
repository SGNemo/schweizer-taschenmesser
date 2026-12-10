import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { openPage, PHONE_MODULE_IDS, startSeeded } from './guards';

/**
 * QA 8 package 11 (M1, M7) at 412 and 360 px.
 *
 * M1: the controls of the module head, its tabs, every segment button and the shared icon and small buttons (`ui/Button`
 * `icon`, `sm`) answer a tap over 44 px (`--touch`) in both directions. Measured by hit-testing (`elementFromPoint`
 * along the lines through the centre, in quarter pixels), not by the drawn box: a control may look smaller, its target
 * may not (QA 8 measured 42 px: the strip counted from the inside of the 1 px border).
 *
 * M7: nothing in the head, its tabs or a segment strip is cut off: text that does not fit ends in an ellipsis or wraps,
 * and no option lies past the window or behind the edge of a strip that scrolls (settings › KI, T7-14). The toast keeps
 * its buttons in the window (T9-17).
 */
const WIDTHS = [412, 360] as const;
const SETTINGS = ['/settings/ai', '/settings/appearance', '/settings/accessibility'];
const PAGES = process.env.TOUCH_PAGES?.split(',').map((p) => (p.startsWith('/') ? p : `/${p}`)) ?? [
  ...PHONE_MODULE_IDS.map((id) => `/${id}`),
  ...SETTINGS,
];

/** Hit area (width × height) of every control in scope that is on the screen, between the shell's bars. */
async function hitAreas(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const top = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
    const bottom = Math.min(
      innerHeight,
      ...[...document.querySelectorAll('nav[aria-label="Hauptnavigation"]')]
        .map((n) => n.getBoundingClientRect())
        .filter((b) => b.height > 0)
        .map((b) => b.top),
    );
    const els = new Set<Element>();
    document
      .querySelector('[data-testid="module-frame"]')
      ?.querySelectorAll('button, a[href]')
      .forEach((e) => els.add(e));
    document
      .querySelectorAll(
        'main [class*="_segment_"] button, main button[class*="_icon_"], main button[class*="_sm_"]',
      )
      .forEach((e) => els.add(e));
    const small: string[] = [];
    for (const el of els) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || !el.checkVisibility({ visibilityProperty: true }))
        continue;
      // Room for the whole 44 px around it on the screen; what lies under a bar is measured at another scroll position.
      if (r.left < 0 || r.right > vw || r.top - 22 < top || r.bottom + 22 > bottom) continue;
      // The module switch's target is its whole title block (its `::after`); its drawn chevron sits at the right edge.
      const area = el.matches('[data-testid="module-switch"]') ? (el.parentElement ?? el) : el;
      const a = area.getBoundingClientRect();
      const cx = a.left + a.width / 2;
      const cy = a.top + a.height / 2;
      const hits = (x: number, y: number) => {
        const at = document.elementFromPoint(x, y);
        return !!at && (at === el || el.contains(at));
      };
      if (!hits(cx, cy)) continue; // covered (a sheet over the page): not this control's place
      const reach = (dx: number, dy: number) => {
        let n = 0;
        while (n < 160 && hits(cx + dx * (n + 1) * 0.25, cy + dy * (n + 1) * 0.25)) n++;
        return n * 0.25;
      };
      const w = reach(-1, 0) + reach(1, 0);
      const h = reach(0, -1) + reach(0, 1);
      // 43.5: the quarter-pixel steps and a fractional position cost at most half a pixel.
      if (w < 43.5 || h < 43.5) {
        const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30);
        small.push(`${el.tagName.toLowerCase()} "${label}" ${w.toFixed(1)}×${h.toFixed(1)}`);
      }
    }
    return small;
  });
}

/** Text in the head, its tabs and the segment strips that is cut: past the window, or clipped without an ellipsis. */
async function cutOff(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const roots = [
      document.querySelector('[data-testid="module-frame"]'),
      ...document.querySelectorAll('main [class*="_segment_"]'),
    ].filter((e): e is Element => !!e);
    const out: string[] = [];
    const seen = new Set<Element>();
    for (const root of roots)
      for (const el of [root, ...root.querySelectorAll('*')]) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        // Not drawn, or a label for screen readers only (a 1 px clip box).
        if (r.width <= 1 || !el.checkVisibility({ visibilityProperty: true })) continue;
        const text = el.textContent!.trim().slice(0, 40);
        if (r.right > vw + 0.5 || r.left < -0.5) {
          out.push(`past the window: "${text}" ${Math.round(r.left)}..${Math.round(r.right)}`);
          continue;
        }
        if (el.scrollWidth > el.clientWidth + 1 && cs.textOverflow !== 'ellipsis')
          out.push(`clipped: "${text}" ${el.scrollWidth}/${el.clientWidth}`);
        // Behind the edge of an ancestor that scrolls or clips (a segment strip, the head's tab row).
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (getComputedStyle(p).overflowX === 'visible') continue;
          const pr = p.getBoundingClientRect();
          if (r.right > pr.right + 1 || r.left < pr.left - 1) {
            out.push(`behind the edge of its strip: "${text}"`);
            break;
          }
        }
      }
    return out;
  });
}

for (const width of WIDTHS) {
  test.describe(`phone ${width} px`, () => {
    test.use({
      viewport: { width, height: 800 },
      isMobile: true,
      hasTouch: true,
      seeded: { scale: 'small', preview: true },
    });

    test('head, tabs, segments and buttons: 44 px hit areas, nothing cut off', async ({ page }) => {
      test.setTimeout(300_000);
      await startSeeded(page, { phone: true });
      const small: string[] = [];
      const cut: string[] = [];
      for (const path of PAGES) {
        await openPage(page, path);
        for (const s of await hitAreas(page)) small.push(`${path} ${s}`);
        for (const c of await cutOff(page)) cut.push(`${path} ${c}`);
      }
      expect.soft(small, 'hit areas under 44 px').toEqual([]);
      expect.soft(cut, 'cut off').toEqual([]);
    });

    test('a staying toast keeps "Rückgängig" and "Schließen" in the window', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('tm-toast-stay', '1'));
      await startSeeded(page, { phone: true });
      await openPage(page, '/todos');
      await page.locator('[data-row-tick]').first().click();
      await expect(page.getByRole('button', { name: 'Schließen' }).last()).toBeVisible();
      // The worst case of T9-17: a long word in the message (a compound, a file name) beside two buttons.
      await page
        .locator('[class*="_toastText_"]')
        .last()
        .evaluate(
          (el) => (el.textContent = 'Steuererklärungsunterlagen-Zusammenstellung erledigt'),
        );
      const boxes = await page
        .locator('[class*="_toast_"] button')
        .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
      expect(boxes.length).toBeGreaterThanOrEqual(2);
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.right).toBeLessThanOrEqual(width);
        expect(b.height).toBeGreaterThanOrEqual(44);
      }
    });
  });
}
