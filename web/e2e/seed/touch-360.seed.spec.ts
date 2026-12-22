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
 *
 * Rest of package 11 in the module files (QA 8 M7): the search placeholder of Rechnungen and the head lines of Vorräte and
 * Rechnungen are whole (no „…“), the zone word of a Uhr place does not break in the middle, the rhythm select of
 * Routinen shows its whole choice, and the OpenStreetMap credit and the place rows' ⋯ of Karten answer a tap over 44 px.
 */
const WIDTHS = [412, 360] as const;
const SETTINGS = ['/settings/ai', '/settings/appearance', '/settings/accessibility'];
const PAGES = [...PHONE_MODULE_IDS.map((id) => `/${id}`), ...SETTINGS];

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
        'main [class*="_segment_"] button, main button[class*="_icon_"], main button[class*="_sm_"], main button[class*="_chip_"]',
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
      // The same for a list that scrolls inside the page (the sheet of Karten): a row cut by its edge is only half scrolled in.
      let cutByList = false;
      for (let p = el.parentElement; p && p.tagName !== 'MAIN'; p = p.parentElement) {
        if (!/auto|scroll/.test(getComputedStyle(p).overflowY) || p.scrollHeight <= p.clientHeight)
          continue;
        const box = p.getBoundingClientRect();
        if (cy - 22 < box.top || cy + 22 > box.bottom) cutByList = true;
      }
      if (cutByList) continue;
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

/** Width and height of the area that answers a tap at the centre of `el` (quarter-pixel hit-tests, see `hitAreas`). */
async function reach(page: Page, selector: string): Promise<string[]> {
  const loc = page.locator(selector);
  const out: string[] = [];
  for (let i = 0; i < (await loc.count()); i++) {
    // Centred, so neither the sheet's lower edge nor a bar of the shell cuts the strip.
    await loc.nth(i).evaluate((e) => e.scrollIntoView({ block: 'center' }));
    out.push(
      await loc.nth(i).evaluate((el) => {
        const r = el.getBoundingClientRect();
        // A link that wraps has several boxes: its first line is the one a thumb meets.
        const box = el.getClientRects()[0] ?? r;
        const cx = box.left + box.width / 2;
        const cy = box.top + box.height / 2;
        const hits = (x: number, y: number) => {
          const at = document.elementFromPoint(x, y);
          return !!at && (at === el || el.contains(at));
        };
        if (!hits(cx, cy)) return 'covered';
        const run = (dx: number, dy: number) => {
          let n = 0;
          while (n < 160 && hits(cx + dx * (n + 1) * 0.25, cy + dy * (n + 1) * 0.25)) n++;
          return n * 0.25;
        };
        const w = run(-1, 0) + run(1, 0);
        const h = run(0, -1) + run(0, 1);
        const label = (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30);
        return w < 43.5 || h < 43.5 ? `"${label}" ${w.toFixed(1)}×${h.toFixed(1)}` : '';
      }),
    );
  }
  return out.filter(Boolean);
}

/** Visible text fields whose placeholder does not fit the room the input leaves it. */
async function placeholderCut(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const ctx = document.createElement('canvas').getContext('2d')!;
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLInputElement>('main input[placeholder]')) {
      if (!el.checkVisibility() || el.getBoundingClientRect().width === 0) continue;
      const cs = getComputedStyle(el);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const need = ctx.measureText(el.placeholder).width;
      if (need > room + 0.5)
        out.push(
          `placeholder "${el.placeholder}" needs ${need.toFixed(0)} of ${room.toFixed(0)} px`,
        );
    }
    return out;
  });
}

/** Text of the head figure's context line that ends in „…“ (the line is one row of the head and never wraps). */
async function headLineCut(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('[data-testid="module-frame"] [class*="_detail_"]')]
      .filter((e) => e.checkVisibility() && e.scrollWidth > e.clientWidth + 1)
      .map((e) => `head line cut: "${e.textContent!.trim()}" ${e.scrollWidth}/${e.clientWidth}`),
  );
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
        expect(b.height).toBeGreaterThanOrEqual(43.5); // a fractional position costs a hair
      }
    });

    test('Rechnungen and Vorräte: search placeholder and head line are whole', async ({ page }) => {
      await startSeeded(page, { phone: true });
      const cut: string[] = [];
      for (const path of ['/invoices', '/pantry']) {
        await openPage(page, path);
        for (const c of [...(await placeholderCut(page)), ...(await headLineCut(page))])
          cut.push(`${path} ${c}`);
      }
      expect(cut).toEqual([]);
    });

    test('Uhr: a zone word breaks at its "/" or "_", never inside a word', async ({ page }) => {
      await startSeeded(page, { phone: true });
      await openPage(page, '/clock');
      const zone = page.locator('[class*="_zone_"]').filter({ hasText: 'America/New_York' });
      await expect(zone).toBeVisible();
      const broken = await page.locator('[class*="_zone_"]').evaluateAll((els) => {
        const out: string[] = [];
        for (const el of els) {
          // The id is one text node or several (soft breaks between them): every character is looked at in turn.
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          let prevTop: number | undefined;
          let prevChar = '';
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent ?? '';
            for (let i = 0; i < text.length; i++) {
              range.setStart(node, i);
              range.setEnd(node, i + 1);
              const top = Math.round(range.getBoundingClientRect().top);
              if (prevTop !== undefined && top > prevTop + 2 && !'/_ '.includes(prevChar))
                out.push(`"${el.textContent}" breaks inside a word before "${text.slice(i)}"`);
              prevTop = top;
              prevChar = text[i]!;
            }
          }
        }
        return out;
      });
      expect(broken).toEqual([]);
    });

    test('Routinen: the rhythm select shows its whole choice', async ({ page }) => {
      await startSeeded(page, { phone: true });
      // The Quick-Add address opens the editor (the phone's "Neu" button does the same).
      await openPage(page, '/routines?new=1');
      const select = page.getByLabel('Wie oft');
      await expect(select).toBeVisible();
      const cut: string[] = [];
      for (const value of ['weekly', 'weekdays', 'biweekly', 'monthly']) {
        await select.selectOption(value);
        cut.push(
          ...(await select.evaluate((el: HTMLSelectElement) => {
            const cs = getComputedStyle(el);
            const ctx = document.createElement('canvas').getContext('2d')!;
            ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
            const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
            const text = el.selectedOptions[0]!.text;
            const need = ctx.measureText(text).width;
            return need > room + 0.5
              ? [`"${text}" needs ${need.toFixed(0)} of ${room.toFixed(0)} px`]
              : [];
          })),
        );
      }
      expect(cut).toEqual([]);
    });

    test("Karten: the credit link and the place rows' ⋯ answer a tap over 44 px", async ({
      page,
    }) => {
      await startSeeded(page, { phone: true });
      await openPage(page, '/maps');
      const link = 'a[href*="openstreetmap.org/copyright"]';
      const rowMenu = 'main button[aria-label="Karten & Orte"]';
      // A selector that matches nothing would pass without measuring: both must be on the page.
      for (const sel of [link, rowMenu])
        expect(await page.locator(sel).count(), sel).toBeGreaterThan(0);
      const small = [...(await reach(page, link)), ...(await reach(page, rowMenu))];
      expect(small).toEqual([]);
    });
  });
}
