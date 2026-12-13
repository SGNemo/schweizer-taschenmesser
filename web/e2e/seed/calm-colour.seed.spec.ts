import { expect, type Page } from '@playwright/test';
import { type ColourHit, measurePage } from '../../scripts/lib/stimulusBudget';
import { test } from './helpers';
import { DESKTOP, moduleRoutes, openPage, PHONE, startSeeded } from './guards';

/**
 * The calm colour mode keeps colour for overdue (red) and today (accent) only (UI audit 2026-11, package 0b-1;
 * tokens.css `data-color='calm'`). Per module page, desktop and 412 px: `colouredAboveFold` of the stimulus
 * measurement (`measurePage`: coloured text + coloured surfaces above the fold, inside `main`) is at most the number
 * of danger and today elements above the fold.
 *
 * A danger or today element is counted the way the measurement counts colour, per element and per channel (its
 * text, its background): a hit of the measurement whose colour lies on the hue of `--danger` or of `--accent`, the
 * two colours the mode keeps. So the guard says: every coloured thing above the fold is red or accent. What it cannot
 * say is whether that red or accent is deserved (an accent that is not "today" is the business of the one-primary
 * guard and of the area packages).
 *
 * One named exception, `INK_MARKS`: the calendar fills the 6-px marks of reminders and of external calendars with
 * the text greys (`--text-3`, `--text-muted`; `calendar.module.css` `.lineMark`), in every colour mode. Those greys
 * have a blue cast the measurement reads as colour, and a token cannot reach them (package 0b-1 touches no module).
 * On the listed routes a fill in exactly one of the two greys on an element of at most 12 × 12 px is not counted;
 * everywhere else it is. The entry goes with the package that owns the page (calendar: 0b-4).
 *
 * What the guard cannot see is what the measurement cannot see: gradients and patterns (`background-image`: the
 * module head band), borders, pseudo-elements and SVG (icons, charts). That those turn grey is pinned at the
 * token level (`ui/tokens.test.ts`: every hue and state token is `--calm-ink` in calm, the patterns are off).
 *
 * Light theme only (the theme of the stimulus measurement): the page and its tone steps (`--bg`, `--surface`,
 * `--surface-2`, `--surface-raised`, `--surface-sunken`) are plain in both themes (#796), but in dark the
 * measurement still reads the module tints mixed over the bluish surface as saturated, grey or not.
 */

/** Routes whose small marks in a text grey are not counted, with the package that removes the entry. */
const INK_MARKS: Record<string, string> = {
  '/calendar': '0b-4: `.lineMark` of reminders and external calendars (`--text-3`, `--text-muted`)',
};
/** Largest side (px) of an element that still is a mark. */
const MARK_MAX = 12;

/**
 * How far a colour may lie from the hue of `--danger` / `--accent` (degrees): mixes over a surface drift a little.
 * Narrow enough to keep amber out: the light `--warning` lies 19° from the accent.
 */
const HUE_BAND = 12;

interface Kept {
  /** Hits of the measurement on the danger or accent hue. */
  kept: number;
  /** Hits that are a small mark filled with `--text-3` or `--text-muted` (see `INK_MARKS`). */
  inkMarks: number;
  /** Every other hit: what the mode should have turned grey. */
  others: string[];
}

/** Runs in the page: the computed values of the tokens the guard sorts by. */
function tokenColours() {
  const rootStyle = getComputedStyle(document.documentElement);
  const probe = document.createElement('span');
  document.body.appendChild(probe);
  const rgb = (name: string) => {
    probe.style.color = '';
    probe.style.color = rootStyle.getPropertyValue(name).trim();
    return getComputedStyle(probe).color;
  };
  const out = {
    inkFills: [rgb('--text-3'), rgb('--text-muted')],
    keptTokens: [rgb('--danger'), rgb('--accent')],
  };
  probe.remove();
  return out;
}

const rgbOf = (c: string) => {
  const m = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(c);
  if (m) return [+m[1]!, +m[2]!, +m[3]!] as const;
  const k = /color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(c);
  return k ? ([+k[1]! * 255, +k[2]! * 255, +k[3]! * 255] as const) : null;
};
const hue = (c: string): number | null => {
  const p = rgbOf(c);
  if (!p) return null;
  const [r, g, b] = p;
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return null;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

/** Sorts the hits of the measurement: on the danger or accent hue, a small mark in a text grey, or other. */
function sortHits(hits: ColourHit[], tokens: ReturnType<typeof tokenColours>): Kept {
  const keptHues = tokens.keptTokens.map(hue).filter((h): h is number => h !== null);
  const isKept = (c: string) => {
    const h = hue(c);
    return (
      h !== null &&
      keptHues.some((k) => Math.min(Math.abs(h - k), 360 - Math.abs(h - k)) <= HUE_BAND)
    );
  };
  let kept = 0;
  let inkMarks = 0;
  const others: string[] = [];
  for (const h of hits) {
    if (isKept(h.colour)) kept++;
    else if (
      h.kind === 'surface' &&
      tokens.inkFills.includes(h.colour) &&
      h.width <= MARK_MAX &&
      h.height <= MARK_MAX
    )
      inkMarks++;
    else others.push(`${h.kind} ${h.el} ${h.colour}`);
  }
  return { kept, inkMarks, others };
}

/**
 * The measured value and the count of danger and today elements of the page that is open. Rows and widgets arrive
 * at their own pace, so the page is read until two readings in a row agree (the measurement before and after the
 * count, and the count itself): a page that is still filling would look like a formula that drifted.
 */
async function count(page: Page) {
  const read = async () => {
    const before = await page.evaluate(measurePage);
    const after = await page.evaluate(measurePage);
    const coloured = (m: typeof before) => m.colouredText + m.colouredSurfaces;
    return {
      settled: coloured(before) === coloured(after),
      colouredAboveFold: coloured(after),
      ...sortHits(after.colourHits, await page.evaluate(tokenColours)),
    };
  };
  const key = (r: Awaited<ReturnType<typeof read>>) =>
    [r.colouredAboveFold, r.kept, r.inkMarks, r.others.length].join('/');
  let last = await read();
  // A page that never came to rest is a failure of its own, not a number to judge.
  await expect
    .poll(
      async () => {
        const now = await read();
        const stable = now.settled && last.settled && key(now) === key(last);
        last = now;
        return stable;
      },
      {
        intervals: [300],
        timeout: 6_000,
        message: `${page.url()}: the page did not stop changing, nothing to compare`,
      },
    )
    .toBe(true);
  return last;
}

const calm = (page: Page, on: boolean) =>
  page.evaluate((value) => {
    if (value) localStorage.setItem('tm-color', 'calm');
    else localStorage.removeItem('tm-color');
  }, on);

async function check(page: Page, phone: boolean) {
  await startSeeded(page, { phone });
  await calm(page, true);
  for (const path of moduleRoutes(phone)) {
    await openPage(page, path);
    expect(await page.evaluate(() => document.documentElement.dataset.color), path).toBe('calm');
    const now = await count(page);
    const excused = path in INK_MARKS ? now.inkMarks : 0;
    const left = [
      ...now.others,
      ...(path in INK_MARKS || !now.inkMarks ? [] : [`${now.inkMarks} mark(s) in a text grey`]),
    ];
    expect
      .soft(
        now.colouredAboveFold - excused,
        `${path}: colour above the fold that is neither red nor accent: ${left.join(' | ')}`,
      )
      .toBeLessThanOrEqual(now.kept);
  }
}

test.describe('desktop', () => {
  test.use({ viewport: DESKTOP, seeded: { scale: 'small', desktop: true, preview: true } });

  test('calm: above the fold only overdue and today keep colour, on every module page', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await check(page, false);
  });

  test('the guard sees colour: with all colours on, pages known for theirs are over the limit', async ({
    page,
  }) => {
    // Without this a changed formula or a renamed token would let every page pass with nothing counted.
    await startSeeded(page);
    await calm(page, false);
    for (const path of ['/calendar', '/budgets', '/pantry']) {
      await openPage(page, path);
      const now = await count(page);
      expect(now.others.length, path).toBeGreaterThan(0);
      expect(now.colouredAboveFold - now.inkMarks, path).toBeGreaterThan(now.kept);
    }
  });

  test('the guard counts red and accent as kept: a page with an overdue row and a main action has both', async ({
    page,
  }) => {
    await startSeeded(page);
    await calm(page, true);
    await openPage(page, '/invoices');
    const now = await count(page);
    expect(now.kept).toBeGreaterThan(1);
  });
});

test.describe('phone', () => {
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'small', preview: true },
  });

  test('calm: above the fold only overdue and today keep colour, on every module page', async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await check(page, true);
  });
});
