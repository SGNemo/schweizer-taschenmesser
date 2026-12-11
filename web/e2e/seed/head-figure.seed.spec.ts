import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { MODULE_IDS, moduleRoutes, openPage, PHONE, startSeeded } from './guards';

/**
 * QA 7 K3 (package HD2): one figure shape in every module head. The figure (`[data-testid="module-figure"]`) is a value –
 * a number, an amount or a time with its unit, at most 12 characters – and exactly one context line under it: at most
 * two visible lines, nothing above the value (no label line), no sentence and no name as the value, and no control in
 * it except the placeholder of "Werte ausblenden" (`sensitive-value`, `sensitive-rehide`). On the phone the unit beside
 * the number is at least 12 px.
 *
 * QA 7 K1, M8 (package HD3): on the desktop the modules named in the plan carry their main action or their ⋯ in the
 * head (`docs/design/qa7-heads/README.md` points 1, 4, 7).
 *
 * The pages come from the manifests (`guards.ts`), so a new module is measured without an edit here. The run logs a
 * row per module for the pull request text.
 */
const LAPTOP = { width: 1440, height: 900 } as const;
const VALUE_MAX = 12;

interface Figure {
  /** Visible text lines of the figure, top to bottom (screen-reader-only text left out). */
  lines: string[];
  value: string | null;
  /** The value is masked ("Werte ausblenden"). */
  masked: boolean;
  /** Controls in the figure other than the placeholder of "Werte ausblenden". */
  controls: string[];
  /** Font size of the unit beside the number (px), null without a unit. */
  unitPx: number | null;
  /** Desktop: the filled action of the head, the ⋯ beside the gear. */
  action: string | null;
  more: boolean;
}

/** Runs in the page. */
function readFigure(): Figure | null {
  const row = document.querySelector<HTMLElement>('[data-testid="module-title-row"]');
  if (!row) return null;
  const figure = row.querySelector<HTMLElement>('[data-testid="module-figure"]');
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.clipPath !== 'inset(50%)' && !el.closest('.sr-only');
  };
  // A line is a run of visible text at one height: text nodes grouped by their box's top.
  const tops = new Map<number, string>();
  if (figure) {
    const walk = document.createTreeWalker(figure, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent?.trim();
      const parent = n.parentElement;
      if (
        !text ||
        !parent ||
        !visible(parent) ||
        parent.closest('[aria-hidden="true"][data-testid="module-figure-pending"]')
      )
        continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      const key = [...tops.keys()].find((t) => Math.abs(t - r.bottom) < 8) ?? r.bottom;
      tops.set(key, `${tops.get(key) ?? ''}${tops.has(key) ? ' ' : ''}${text}`);
    }
  }
  const lines = [...tops.entries()].sort((a, b) => a[0] - b[0]).map(([, t]) => t);
  // The value without its unit (`HeroFigure` marks both); a page's own block in the slot counts as its first line.
  const valueEl = figure?.querySelector<HTMLElement>('[data-part="value"]');
  const unitText = valueEl?.querySelector('[data-part="unit"]')?.textContent ?? '';
  const value = valueEl
    ? (valueEl.querySelector('[aria-hidden="true"]') ?? valueEl)
        .textContent!.replace(unitText, '')
        .trim()
    : (lines[0] ?? null);
  const masked = !!figure?.querySelector('[data-testid="sensitive-value"]');
  const unit = figure?.querySelector('small');
  const actions = row.querySelector('[data-testid="module-actions"]');
  const action = actions?.querySelector<HTMLElement>('[data-page-action]');
  return {
    lines,
    value,
    masked,
    controls: Array.from(
      figure?.querySelectorAll<HTMLElement>('button, a[href], input, select, [role="button"]') ??
        [],
    )
      .filter((b) => visible(b) && !/^sensitive-/.test(b.dataset.testid ?? ''))
      .map((b) => b.getAttribute('aria-label') ?? b.textContent?.trim() ?? b.tagName),
    unitPx: unit && visible(unit) ? parseFloat(getComputedStyle(unit).fontSize) : null,
    action: action && visible(action) ? (action.textContent?.trim() ?? '') : null,
    more: Array.from(actions?.querySelectorAll('[aria-haspopup="menu"]') ?? []).some(visible),
  };
}

/** Desktop main action (null: deliberately none) and ⋯ of the modules the plan names (HD3). */
/** `action` undefined: the module keeps the action it has; `more` undefined: the ⋯ is not checked here. */
const HEAD_ACTIONS: Record<string, { action?: string | null; more?: boolean }> = {
  planner: { action: 'Einplanen', more: true },
  // The seeded vault is locked: no ⋯ then (nothing to lock); the open vault's ⋯ is checked in `e2e/accounts.spec.ts`.
  accounts: { action: null },
  // The seed has no AI: „Neuer Chat“ is not shown until one is set up (QA 8 T4-O21); the page's empty state leads there.
  chat: { action: null, more: true },
  maps: { more: true },
  downloads: { more: true },
  mail: { more: true },
  notes: { more: true },
  weather: { action: null, more: false },
  music: { action: null, more: false },
  device: { action: null, more: false },
  disk: { action: null, more: false },
  browser: { action: null, more: false },
  exchange: { action: null, more: false },
};

async function check(page: Page, phone: boolean) {
  await startSeeded(page, { phone });
  const rows: Record<string, string> = {};
  for (const path of moduleRoutes(phone)) {
    await openPage(page, path);
    // The headline loads after the page: wait until the place holder is gone.
    await page
      .getByTestId('module-figure-pending')
      .waitFor({ state: 'detached', timeout: 3000 })
      .catch(() => undefined);
    const id = path.slice(1);
    const f = await page.evaluate(readFigure);
    expect(f, `${path}: title row`).not.toBeNull();
    if (!f) continue;
    rows[id] =
      `${f.lines.join(' / ') || '–'}${f.controls.length ? ` [${f.controls.join(', ')}]` : ''}${
        phone
          ? f.unitPx
            ? ` unit ${f.unitPx}px`
            : ''
          : ` | action ${f.action ?? '–'} | ⋯ ${f.more ? 'yes' : 'no'}`
      }`;
    expect
      .soft(f.lines.length, `${path}: at most two lines (${f.lines.join(' / ')})`)
      .toBeLessThanOrEqual(2);
    if (f.value && !f.masked)
      expect
        .soft(f.value.length, `${path}: the value "${f.value}" has at most ${VALUE_MAX} characters`)
        .toBeLessThanOrEqual(VALUE_MAX);
    expect.soft(f.controls, `${path}: no control in the figure`).toEqual([]);
    if (phone && f.unitPx !== null)
      expect.soft(f.unitPx, `${path}: unit on the phone ≥ 12 px`).toBeGreaterThanOrEqual(12);
    const want = HEAD_ACTIONS[id];
    if (!phone && want) {
      if (want.action !== undefined)
        expect.soft(f.action, `${path}: main action in the head`).toBe(want.action);
      if (want.more !== undefined) expect.soft(f.more, `${path}: ⋯ in the head`).toBe(want.more);
    }
  }
  console.log(
    `head figures ${phone ? 'phone' : 'desktop'}:\n${Object.entries(rows)
      .map(([id, r]) => `| ${id} | ${r} |`)
      .join('\n')}`,
  );
}

test.describe('module head: one figure shape, main action and ⋯ (QA 7 K3, K1, M8)', () => {
  test.setTimeout(240_000);
  // Every module of the desktop window; the plan's list names only modules that exist.
  test('the modules of the plan exist', () => {
    for (const id of Object.keys(HEAD_ACTIONS)) expect(MODULE_IDS, id).toContain(id);
  });

  test.describe('desktop 1440', () => {
    test.use({ viewport: LAPTOP, seeded: { scale: 'small', desktop: true, preview: true } });
    test('one figure shape, actions at their places', async ({ page }) => {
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
    test('one figure shape, the unit ≥ 12 px', async ({ page }) => {
      await check(page, true);
    });
  });
});
