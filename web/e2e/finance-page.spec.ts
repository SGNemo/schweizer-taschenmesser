import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * The finance page reordered (finance & saving, package 6): the tab "Monat" opens with "Noch frei", "So entsteht die
 * Zahl", "Was noch kommt" and "Ausblick", the look back below; the head's switch is the card's switch; on the wide
 * layout the month's bookings scroll with the page and the last one is never cut. Invented data.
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
/** A monthly rent on the 20th: one row of "Was noch kommt". */
const RENT = {
  id: 'rent',
  accountId: 'giro',
  kind: 'expense',
  amountMinor: 85000,
  date: '2026-10-20',
  repeat: 'monthly',
  payee: 'Hausverwaltung Beispiel',
};

test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
});

test('"Monat" opens with the look ahead; the rows of "Was noch kommt" link to their source', async ({
  page,
}) => {
  await ready(page, '/');
  await putFinance(page, [GIRO], [SALARY, RENT]);
  await ready(page, '/finance');
  const main = page.locator('main');
  await expect(main.getByTestId('free-block')).toBeVisible();
  const headings = await main
    .locator('h2')
    .evaluateAll((hs) => hs.map((h) => h.textContent?.trim() ?? ''));
  const at = (name: string) => headings.findIndex((h) => h.startsWith(name));
  expect(at('Noch frei')).toBeGreaterThanOrEqual(0);
  expect(at('So entsteht die Zahl')).toBeGreaterThan(at('Noch frei'));
  expect(at('Was noch kommt')).toBeGreaterThan(at('So entsteht die Zahl'));
  expect(at('Ausblick')).toBeGreaterThan(at('Was noch kommt'));
  expect(at('Verlauf im Monat')).toBeGreaterThan(at('Ausblick'));
  // One switch for "Noch frei" on the page (A11Y §9).
  await expect(page.getByRole('group', { name: 'Zeitraum für Noch frei' })).toHaveCount(1);

  const row = main.getByTestId('coming-row').filter({ hasText: 'Hausverwaltung Beispiel' });
  await expect(row).toContainText('20. Nov.');
  await expect(row).toHaveAttribute('href', '/finance?tab=transactions&open=rent');
  await expect(main.getByTestId('coming-sum')).toContainText(/850,00\s€/);
});

test('the page switch is the card switch', async ({ page }) => {
  await ready(page, '/');
  await putFinance(page, [GIRO], [SALARY]);
  await ready(page, '/finance');
  const head = page.getByRole('group', { name: 'Zeitraum für Noch frei' });
  await head.getByRole('button', { name: 'Woche' }).click();
  await expect(head.getByRole('button', { name: 'Woche' })).toHaveAttribute('aria-pressed', 'true');
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await expect(card.getByRole('button', { name: 'Woche' })).toHaveAttribute('aria-pressed', 'true');
});

test('after "Ist da" in the block the focus goes to the head switch, not to the page body', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [SALARY]);
  await ready(page, '/finance');
  const block = page.getByTestId('free-block');
  await expect(block).toHaveAttribute('data-state', 'waiting');
  await block.getByRole('button', { name: 'Ist da' }).click();
  await expect(block).not.toHaveAttribute('data-state', 'waiting');
  const pressed = page
    .getByRole('group', { name: 'Zeitraum für Noch frei' })
    .locator('[aria-pressed="true"]');
  await expect(pressed).toBeFocused();
});

test.describe('wide layout', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('the month bookings beside "Monat" scroll with the page: the last one is not cut', async ({
    page,
  }) => {
    await ready(page, '/');
    const many = Array.from({ length: 30 }, (_, i) => ({
      id: `buy-${i}`,
      accountId: 'giro',
      kind: 'expense',
      amountMinor: 500 + i,
      date: `2026-11-${String(1 + (i % 12)).padStart(2, '0')}`,
      payee: `Laden ${i}`,
    }));
    await putFinance(page, [GIRO], [SALARY, ...many]);
    await ready(page, '/finance');
    const aside = page.locator('aside', { has: page.getByRole('heading', { name: 'Buchungen' }) });
    await expect(aside.getByText('Laden 0', { exact: true })).toBeVisible();
    // Nothing in the panel scrolls on its own: it is as tall as its list.
    const ownScroll = await aside.evaluate((el) =>
      [el, ...el.querySelectorAll('*')].some(
        (n) =>
          /(auto|scroll)/.test(getComputedStyle(n).overflowY) &&
          n.scrollHeight > n.clientHeight + 1,
      ),
    );
    expect(ownScroll).toBe(false);
    // The oldest booking of the month is the last row; scrolled to, it stands whole in the window.
    const last = aside.getByText('Laden 0', { exact: true });
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport({ ratio: 1 });
  });
});
