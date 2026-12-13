import { expect } from '@playwright/test';
import { test } from './helpers';
import { openPage, PHONE, startSeeded } from './guards';

/**
 * QA 7 HD5 (finding T5, docs/design/qa7-heads/README.md points 5 and 6): the first screen of the phone (412 × 915, seed
 * small) shows the content early. ToDos: the first task at y ≤ 360 („Als Nächstes“ one line, filters and „Auswählen“
 * one row, the short head of HD4). Calendar month: one to three marks, from four on the number alone, never „+n“.
 * Finance, budgets, people and maps: their first row is measured and logged for the pull request text.
 */
const TODOS_FIRST_TASK = 360;

/** Runs in the page: the top of the first entry of the page (a list row, a table row, a card), null: none. */
function firstRow(): number | null {
  const head = document.querySelector('[data-testid="module-frame"]')?.getBoundingClientRect();
  const tops = [
    ...document.querySelectorAll<HTMLElement>(
      'main [data-testid="page"] :is(li, tbody tr, [role="row"], [role="listitem"], article)',
    ),
  ]
    .map((el) => el.getBoundingClientRect())
    .filter((r) => r.height > 20 && r.width > 100 && r.top >= (head?.bottom ?? 0))
    .map((r) => Math.round(r.top));
  return tops.length ? Math.min(...tops) : null;
}

test.describe('phone density (QA 7 HD5)', () => {
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'small', preview: true },
  });
  test.setTimeout(180_000);

  test(`ToDos: the first task at y ≤ ${TODOS_FIRST_TASK}; „Als Nächstes“ one line; filters and „Auswählen“ one row`, async ({
    page,
  }) => {
    await startSeeded(page, { phone: true });
    const measure = async () => {
      await openPage(page, '/todos');
      await expect(page.getByTestId('today-card')).toBeVisible();
      // „Als Nächstes“ stands before the tasks load (it keeps its room); the list and the swipe hint come with
      // the tasks. Measuring before them read no task row, and a hint never shown on the first visit.
      await expect(page.locator('main [data-list-surface] li').first()).toBeVisible();
      await page.waitForTimeout(400);
      return page.evaluate(() => {
        const r = (el: Element | null | undefined) => el?.getBoundingClientRect() ?? null;
        const mid = (b: DOMRect | null) => (b ? Math.round(b.top + b.height / 2) : null);
        const card = r(document.querySelector('[data-testid="today-card"]'));
        const filter = document.querySelector('[data-testid="plan-filter"]');
        const select = r(document.querySelector('[data-testid="todos-select"]'));
        const row = document.querySelector<HTMLElement>('main [data-list-surface] li');
        return {
          cardHeight: card ? Math.round(card.height) : null,
          laterButton: [...document.querySelectorAll('[data-testid="today-card"] button')].some(
            (b) => (b.textContent ?? '').trim() === 'Später',
          ),
          filterMid: mid(r(filter)),
          selectMid: mid(select),
          selectRight: select ? Math.round(select.right) : null,
          barHeight: Math.round(r(filter?.closest('[class*="planBar"]'))?.height ?? 0),
          hint: !!document.querySelector('[data-testid="todos-swipe-hint"]'),
          first: row ? Math.round(row.getBoundingClientRect().top) : null,
          picture: [
            ...document.querySelectorAll(
              'main [class*="_lakeStrip_"], main [class*="_lakeBeside"]',
            ),
          ].some((el) => el.getBoundingClientRect().height > 0),
        };
      });
    };
    // The first visit shows the swipe hint once (QA 7 T7) above the list; it is measured and logged, not pinned.
    const first = await measure();
    console.log(`todos at 412, first visit: ${JSON.stringify(first)}`);
    // Every later visit: the hint was seen, the list starts where it starts every day.
    const m = await measure();
    console.log(`todos at 412: ${JSON.stringify(m)}`);
    expect(m.hint, 'the swipe hint shows once').toBe(false);
    expect(m.picture, 'no picture beside the list (fix/qa7-pictures)').toBe(false);
    expect(m.cardHeight, '„Als Nächstes“ is one line (44 px)').toBeLessThanOrEqual(45);
    expect(m.laterButton, "„Später“ is in the row's ⋯ on the phone").toBe(false);
    expect(m.barHeight, 'the filters are one line').toBeLessThanOrEqual(45);
    if (m.filterMid !== null && m.selectMid !== null)
      expect(
        Math.abs(m.filterMid - m.selectMid),
        'filters and „Auswählen“ share a row',
      ).toBeLessThanOrEqual(2);
    if (m.selectRight !== null)
      expect(m.selectRight, '„Auswählen“ inside the page gutter').toBeLessThanOrEqual(396);
    expect(m.first, 'the page shows a task').not.toBeNull();
    expect(m.first!, `first task at y ≤ ${TODOS_FIRST_TASK}`).toBeLessThanOrEqual(TODOS_FIRST_TASK);
  });

  test('calendar month: one to three marks, from four the number alone, no „+n“', async ({
    page,
  }) => {
    await startSeeded(page, { phone: true });
    await openPage(page, '/calendar?view=month');
    await page.waitForTimeout(400);
    const cells = await page.getByTestId('month-dots').evaluateAll((els) =>
      els.map((el) => ({
        // the number is CSS content of `data-count` (no text inside the day's button)
        text:
          el.querySelector('[data-count]')?.getAttribute('data-count') ??
          (el.textContent ?? '').trim(),
        marks: el.children.length,
      })),
    );
    for (const c of cells) {
      expect(c.text, 'no „+n“').not.toMatch(/\+/);
      if (c.text) expect(c.marks, 'the number stands alone').toBe(1);
      else expect(c.marks).toBeLessThanOrEqual(3);
    }
    const grid = await page.evaluate(() =>
      Math.round(document.querySelector('main table')?.getBoundingClientRect().top ?? -1),
    );
    console.log(
      `calendar month at 412: grid y ${grid}, cells ${JSON.stringify(cells.slice(0, 8))}`,
    );
  });

  test('first row of finance, budgets, people and maps (measured for the PR)', async ({ page }) => {
    await startSeeded(page, { phone: true });
    const seen: Record<string, number | null> = {};
    for (const path of ['/todos', '/finance', '/budgets', '/people', '/maps']) {
      await openPage(page, path);
      await page.waitForTimeout(400);
      seen[path] = await page.evaluate(firstRow);
    }
    console.log(`first rows at 412: ${JSON.stringify(seen)}`);
  });
});
