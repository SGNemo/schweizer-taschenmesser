import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, moduleRoutes, PHONE, startSeeded } from './guards';

/**
 * U41 (UI round 6): one height logic for every page head. A module head (`layout/AreaFrame`), a settings tab, a module's
 * settings, the tools and the library (`pages/settings/components/SettingsTitle`) start at the same edge, have the title
 * row of the same height, at most one row more (the tabs, or one line of description, which never wraps) and the same
 * room to the page's first block. So the title does not jump between pages and the content starts where it started on
 * the page before. The exact numbers per shape are the tokens of `ui/tokens.css` (`--head-row`, `--head-pad`,
 * `--head-line`, `--head-tabs`, `--head-gap`; the module row and the hairline of a module head), pinned here in px.
 * The heights of a stage head (weather, music) are guarded by `head-height.seed.spec.ts`; the phone has no module row
 * since QA 7 HD4.
 */
const SIZES = {
  desktop: { pad: 12, row: 56, line: 24, tabs: 48, moduleRow: 0, gap: 16 },
  // QA 7 HD4: the phone's module row is gone (the title is the switch): 0, so a row that came back fails here.
  phone: { pad: 4, row: 44, line: 20, tabs: 48, moduleRow: 0, gap: 8 },
} as const;

const SETTINGS = [
  'einrichtung',
  'allgemein',
  'darstellung',
  'barrierefreiheit',
  'module',
  'werkzeuge',
  'benachrichtigungen',
  'sicherheit',
  'sync',
  'ki',
  'verbindungen',
  'schnellerfassung',
  'updates',
  'entwickler',
  'ueber',
].map((c) => `/settings/${c}`);
const OTHER = [
  '/settings',
  '/settings/module/finance',
  '/settings/module/todos',
  '/library',
  '/library/finance',
  '/tools',
];

interface Head {
  kind: 'standard' | 'stage' | 'title' | 'other';
  top: number;
  height: number;
  hasLine: boolean;
  hasTabs: boolean;
  hasModuleRow: boolean;
  /** Room from the head's lower edge to the first block of the page under it (null: nothing under it). */
  gap: number | null;
  first: string;
  /** Blocks after the head that reach up into its box (a page-own negative margin under the head). */
  under: string[];
}

/** Runs in the page. */
function readHead(): Head | null {
  const h1 = document.querySelector<HTMLElement>('main h1');
  if (!h1) return null;
  const frame = h1.closest<HTMLElement>('[data-testid="module-frame"]');
  const head = frame ?? h1.closest<HTMLElement>('header');
  if (!head) return null;
  const box = head.getBoundingClientRect();
  const left = h1.getBoundingClientRect().left;
  const shown = (el: HTMLElement) => {
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  // The first block under the head in its column: HTML boxes only (a drawing may reach past its own box on purpose),
  // nothing hidden from assistive tech, nothing beside the head's column (the settings navigation on the desktop).
  let top = Infinity;
  let first = '';
  const under: string[] = [];
  for (const el of Array.from(document.querySelectorAll<HTMLElement>('main *'))) {
    if (head.contains(el) || el.contains(head) || !(el instanceof HTMLElement)) continue;
    if (el.closest('svg, [aria-hidden="true"]')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4 || r.right <= left || r.left >= box.right) continue;
    if (!shown(el)) continue;
    const after = head.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING;
    const position = getComputedStyle(el).position;
    if (
      after &&
      r.top < box.bottom - 1 &&
      r.bottom > box.top &&
      (position === 'static' || position === 'relative')
    )
      under.push(`${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)}`);
    if (r.top < box.bottom - 1) continue;
    if (r.top < top) {
      top = r.top;
      first = `${el.tagName.toLowerCase()}.${el.className.toString().slice(0, 40)}`;
    }
  }
  // The settings title line: the row, then the one line (description and/or a link) under it.
  const line = frame ? null : head.querySelector<HTMLElement>(':scope > div:nth-child(2)');
  return {
    kind: frame
      ? frame.getAttribute('data-head') === 'stage'
        ? 'stage'
        : 'standard'
      : head.getAttribute('data-size') === 'title'
        ? 'title'
        : 'other',
    top: Math.round(box.top),
    height: Math.round(box.height),
    hasLine: !!line && line.getBoundingClientRect().height > 0,
    hasTabs: (head.querySelector('[data-slot="tabs"]')?.getBoundingClientRect().height ?? 0) > 0,
    hasModuleRow:
      (head.querySelector('nav[data-module-row]')?.getBoundingClientRect().height ?? 0) > 0,
    gap: top === Infinity ? null : Math.round(top - box.bottom),
    first,
    under: under.slice(0, 5),
  };
}

async function check(page: Page, phone: boolean) {
  const size = SIZES[phone ? 'phone' : 'desktop'];
  await startSeeded(page, { phone });
  const paths = [...moduleRoutes(phone), ...SETTINGS, ...OTHER];
  let edge: number | undefined;
  const seen: Record<string, string> = {};
  for (const path of paths) {
    await page.goto(path);
    await expect(page.locator('main h1').first(), path).toBeVisible();
    // Settled: the module heads hold their room until the first read (U01); the settings states arrive together.
    await page.waitForTimeout(600);
    const head = await page.evaluate(readHead);
    expect(head, `${path}: the page has a head around its h1`).not.toBeNull();
    if (!head) continue;
    expect.soft(head.kind, `${path}: a module head or the settings title line`).not.toBe('other');
    edge ??= head.top;
    expect
      .soft(head.top, `${path}: the head starts at the edge every page head starts at`)
      .toBe(edge);
    if (head.kind !== 'stage') {
      const want =
        size.pad +
        size.row +
        (head.hasLine ? size.line : 0) +
        (head.hasModuleRow ? size.moduleRow : 0) +
        (head.hasTabs ? size.tabs : 0) +
        (head.kind === 'standard' ? 1 : 0);
      expect
        .soft(
          Math.abs(head.height - want),
          `${path}: head ${head.height} px, its shape is ${want} px (line ${head.hasLine}, tabs ${head.hasTabs})`,
        )
        .toBeLessThanOrEqual(1);
      expect
        .soft(head.hasLine && head.hasTabs, `${path}: one row under the title, not two`)
        .toBe(false);
    }
    expect.soft(head.under, `${path}: nothing after the head reaches up into it`).toEqual([]);
    if (head.gap !== null)
      expect.soft(head.gap, `${path}: room to the first block (${head.first})`).toBe(size.gap);
    seen[path] = `${head.top}+${head.height}/${head.gap}`;
  }
  // The numbers of this run, for the pull request text.
  console.log(`page heads ${phone ? 'phone' : 'desktop'}: ${JSON.stringify(seen)}`);
}

test.describe('page heads: one edge, one height per shape, one gap (U41)', () => {
  test.setTimeout(300_000);

  test.describe('desktop', () => {
    test.use({ viewport: DESKTOP, seeded: { scale: 'small', desktop: true, preview: true } });
    test('every page head', async ({ page }) => {
      await check(page, false);
    });
  });

  test.describe('phone', () => {
    test.use({
      viewport: PHONE,
      isMobile: true,
      hasTouch: true,
      seeded: { scale: 'small', preview: true },
    });
    test('every page head', async ({ page }) => {
      await check(page, true);
    });
  });
});
