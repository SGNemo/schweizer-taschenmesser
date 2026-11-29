import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * The finance page reordered (finance & saving package 6): the tab "Monat" opens with "Noch frei", then "So entsteht
 * die Zahl" (folded), "Was noch kommt", "Ausblick" (folded) and the look back; the one switch drives the head figure
 * and the card on the overview; on the wide layout the bookings beside it reach their last row. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

async function putFinance(page: Page, accounts: object[], txs: object[]) {
  await page.evaluate(
    ({ accounts, txs, envelope }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account', 'finance_transaction'], 'readwrite');
          for (const a of accounts) tx.objectStore('finance_account').put({ ...envelope, ...a });
          for (const t of txs) tx.objectStore('finance_transaction').put({ ...envelope, ...t });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { accounts, txs, envelope: ENVELOPE },
  );
}

const GIRO = {
  id: 'giro',
  name: 'Girokonto',
  openingBalanceMinor: 103430 - 240000,
  order: 0,
  kind: 'checking',
};
const SALARY = {
  id: 'rep-sal-2026-11-01',
  accountId: 'giro',
  kind: 'income',
  amountMinor: 240000,
  date: '2026-11-01',
  repeat: 'monthly',
  repeatOf: 'sal',
  payee: 'Arbeitgeber',
};
const RENT = {
  id: 'rent',
  accountId: 'giro',
  kind: 'expense',
  amountMinor: 0,
  date: '2026-10-20',
  repeat: 'monthly',
  payee: 'Garage Beispiel',
};

test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
});

test('tab "Monat": the blocks in order; the switch moves the head figure and the card', async ({
  page,
}) => {
  await ready(page, '/');
  await putFinance(page, [GIRO], [SALARY, { ...RENT, amountMinor: 3000 }]);
  await ready(page, '/finance');
  await expect(page.getByTestId('coming')).toBeVisible();
  const headings = await page.locator('main h2').allTextContents();
  const order = ['Noch frei', 'So entsteht die Zahl', 'Was noch kommt', 'Ausblick'].map((h) =>
    headings.findIndex((x) => x.trim() === h),
  );
  expect(
    order.every((i) => i >= 0),
    headings.join(' | '),
  ).toBe(true);
  expect([...order].sort((a, b) => a - b)).toEqual(order);
  expect(headings.findIndex((x) => x.includes('Wohin das Geld ging'))).toBeGreaterThan(order[3]!);
  // One switch on the page (A11Y §9).
  await expect(page.getByRole('group', { name: 'Zeitraum für Noch frei' })).toHaveCount(1);

  // "Was noch kommt": the garage rent on the 20th, linked to its booking.
  const coming = page.getByTestId('coming');
  await expect(coming.getByRole('link', { name: /Garage Beispiel/ })).toHaveAttribute(
    'href',
    '/finance?tab=transactions&open=rent',
  );

  // (1.034,30 − 30,00 booked − 30,00 due) ÷ 19 = 51,27 € today; the head says the same.
  const hero = page.getByTestId('hero');
  await expect(hero).toContainText(/51,27\s€/);
  await page.getByTestId('free-block').getByRole('button', { name: 'Woche' }).click();
  await expect(hero).not.toContainText(/51,27\s€/);
  const week = (
    await page
      .getByTestId('free-block')
      .getByTestId('free-figure')
      .locator('[aria-hidden="true"]')
      .innerText()
  ).trim();
  await expect(hero).toContainText(week);

  // The card on the overview follows the same choice (one device key).
  await ready(page, '/');
  await expect(
    page.getByTestId('widget-finance:free').getByRole('button', { name: 'Woche' }),
  ).toHaveAttribute('aria-pressed', 'true');

  // "So entsteht die Zahl" opens in place and stays open.
  await ready(page, '/finance');
  const toggle = page.getByTestId('formula-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(page.getByTestId('formula-sheet')).toBeVisible();
  await ready(page, '/finance');
  await expect(page.getByTestId('formula-toggle')).toHaveAttribute('aria-expanded', 'true');
});

test('wide layout: the bookings beside "Monat" reach their last row', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'the bookings stand beside the month on a wide page only');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await ready(page, '/');
  const many = Array.from({ length: 40 }, (_, i) => ({
    id: `b${i}`,
    accountId: 'giro',
    kind: 'expense',
    amountMinor: 100 + i,
    date: `2026-11-${String(1 + (i % 11)).padStart(2, '0')}`,
    payee: `Laden ${i + 1}`,
  }));
  await putFinance(page, [GIRO], [SALARY, ...many]);
  await ready(page, '/finance');
  const aside = page.locator('main section[aria-label="Buchungen"]');
  const rows = aside.locator('li');
  await expect(rows.first()).toBeVisible();
  const last = rows.last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  // No scroll box of its own: the list is as tall as its rows.
  const own = await aside.evaluate((el: HTMLElement) => {
    let p: HTMLElement | null = el;
    while (p && p.tagName !== 'MAIN') {
      const s = getComputedStyle(p);
      if (/(auto|scroll)/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 2) return true;
      p = p.parentElement;
    }
    return false;
  });
  expect(own).toBe(false);
});
