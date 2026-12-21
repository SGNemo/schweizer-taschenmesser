import { expect, type Page, test } from '@playwright/test';
import { moduleSwitch, openMoreFocus, ready, showAllWidgets } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time (the head's "Noch frei" depends on the days left). */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  await showAllWidgets(page);
});

test.describe('Werte ausblenden', () => {
  test('hides the balance card figure, reveals on tap, hides again, survives a reload', async ({
    page,
  }) => {
    await ready(page, '/finance?tab=accounts');
    await page.getByRole('button', { name: 'Konto eintragen' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Kontoname').fill('Girokonto');
    await dialog.getByLabel('Anfangssaldo').fill('1234,56');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await ready(page, '/');
    await expect(page.getByTestId('widget-finance:balance')).toContainText(/1\.234,56\s€/);
    await expect(page.getByTestId('sensitive-value')).toHaveCount(0);

    await ready(page, '/settings/accessibility');
    await openMoreFocus(page);
    const toggle = page.getByRole('switch', { name: 'Werte ausblenden' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await ready(page, '/');
    const card = page.getByTestId('widget-finance:balance');
    await expect(card.getByTestId('sensitive-value')).toBeVisible();
    // Not only invisible: the amount is not in the DOM text at all.
    await expect(card).not.toContainText(/1\.234,56\s€/);
    // Nor in the accessibility tree.
    expect(await card.ariaSnapshot()).not.toMatch(/1\.234,56/);
    await expect(card.getByRole('button', { name: /Ausgeblendet/ })).toBeVisible();

    await page.reload();
    await expect(
      page.getByTestId('widget-finance:balance').getByTestId('sensitive-value'),
    ).toBeVisible();

    await page.getByTestId('widget-finance:balance').getByTestId('sensitive-value').click();
    await expect(page.getByTestId('widget-finance:balance')).toContainText(/1\.234,56\s€/);
    await page.getByTestId('sensitive-rehide').click();
    await expect(
      page.getByTestId('widget-finance:balance').getByTestId('sensitive-value'),
    ).toBeVisible();
  });

  // Identity 4.0 (package 0b-2): the head's title row carries the module's one figure; a money figure is hidden there
  // like in the widgets.
  test('the figure in the head of Finanzen is hidden too, in the text and in the accessibility tree', async ({
    page,
  }) => {
    // the day the expected figure is for (two days left in September): without it the test followed the real date
    await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
    await ready(page, '/finance?tab=accounts');
    await page.getByRole('button', { name: 'Konto eintragen' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Kontoname').fill('Girokonto');
    await dialog.getByLabel('Anfangssaldo').fill('1234,56');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);

    await ready(page, '/finance');
    // The head is "Noch frei" today: 1.234,56 € for two days (29 and 30 Sep.).
    const row = page.getByTestId('module-title-row');
    await expect(row).toContainText(/617,28\s€/);
    await expect(row.getByTestId('sensitive-value')).toHaveCount(0);

    await ready(page, '/settings/accessibility');
    await openMoreFocus(page);
    const toggle = page.getByRole('switch', { name: 'Werte ausblenden' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await ready(page, '/finance');
    await expect(row.getByTestId('sensitive-value')).toBeVisible();
    await expect(row).not.toContainText(/617,28/);
    expect(await page.getByTestId('module-frame').ariaSnapshot()).not.toMatch(/617,28/);
    // The context line stays and names no amount.
    await expect(row).toContainText('Noch frei');
    // One tap shows it, until the view is left.
    await row.getByTestId('sensitive-value').click();
    await expect(row).toContainText(/617,28\s€/);
    await ready(page, '/todos');
    await ready(page, '/finance');
    await expect(row.getByTestId('sensitive-value')).toBeVisible();
  });

  test('the figure in the head of Rechnungen (the open sum) is hidden too', async ({ page }) => {
    await ready(page, '/');
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('invoices_invoice', 'readwrite');
            tx.objectStore('invoices_invoice').put({
              id: 'inv1',
              payee: 'Stadtwerke',
              amountMinor: 4200,
              dueDate: '2099-10-05',
              status: 'open',
              createdAt: 1,
              updatedAt: 1,
              deviceId: 'e2e',
              deletedAt: null,
              _f: {},
            });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
    await ready(page, '/invoices');
    const row = page.getByTestId('module-title-row');
    await expect(row).toContainText(/42,00\s€/);

    await ready(page, '/settings/accessibility');
    await openMoreFocus(page);
    const toggle = page.getByRole('switch', { name: 'Werte ausblenden' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');

    await ready(page, '/invoices');
    await expect(row.getByTestId('sensitive-value')).toBeVisible();
    await expect(row).not.toContainText(/42,00/);
    expect(await page.getByTestId('module-frame').ariaSnapshot()).not.toMatch(/42,00/);
  });
});

// Package G-b (UI audit 2026-11): the net worth on the tab "Verlauf" of Finanzen is a money figure like the others.
test('the net worth on the tab "Verlauf" is hidden: head, rows by kind and the amounts around the curve', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  // From the overview: Finanzen has not created its own first account yet.
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account', 'finance_transaction'], 'readwrite');
          const row = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const accounts = tx.objectStore('finance_account');
          accounts.put({ ...row, id: 'g', name: 'Giro', openingBalanceMinor: 123456, order: 0 });
          accounts.put({
            ...row,
            id: 's',
            name: 'Tagesgeld',
            openingBalanceMinor: 500000,
            order: 1,
            kind: 'savings',
          });
          accounts.put({
            ...row,
            id: 'u',
            name: 'Dollar',
            openingBalanceMinor: 77700,
            order: 2,
            currency: 'USD',
          });
          tx.objectStore('finance_transaction').put({
            ...row,
            id: 't',
            accountId: 'g',
            kind: 'expense',
            amountMinor: 3456,
            date: '2026-08-10',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.goto('/finance?tab=trend');
  const main = page.locator('main');
  await expect(page.getByTestId('hero')).toHaveText(/6\.200,00\s€/);
  await expect(page.getByTestId('net-worth-savings')).toHaveText(/5\.000,00\s€/);
  await expect(page.getByTestId('net-worth-USD')).toHaveText(/777,00\s\$/);
  await expect(page.getByTestId('net-worth-chart')).toBeVisible();
  await expect(main.getByTestId('sensitive-value')).toHaveCount(0);

  await page.goto('/settings/accessibility');
  await expect(page.locator('main h1')).toBeVisible();
  await openMoreFocus(page);
  const toggle = page.getByRole('switch', { name: 'Werte ausblenden' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  await page.goto('/finance?tab=trend');
  // Head figure, two rows by kind, the row of the other currency, the foot of the curve.
  await expect(main.getByTestId('sensitive-value')).toHaveCount(5);
  await expect(page.getByTestId('net-worth-chart')).toBeVisible();
  // No amount in the text, none in the accessibility tree (the curve's label, the table for screen readers).
  await expect(main).not.toContainText(/\d,\d\d\s[€$]/);
  expect(await main.ariaSnapshot()).not.toMatch(/\d,\d\d\s[€$]/);
  // The context lines stay: they name no amount.
  await expect(page.getByTestId('module-title-row')).toContainText('Vermögen · 2 Konten');
  await expect(page.getByTestId('net-worth-context')).toBeVisible();
  // One tap shows a row's amount again.
  await page.getByTestId('net-worth-savings').getByTestId('sensitive-value').click();
  await expect(page.getByTestId('net-worth-savings')).toContainText(/5\.000,00\s€/);
});

// Package "hide values on every money card" (decision 11): with the switch on, no page of the money modules and no
// calendar row shows an amount, in the text or in the accessibility tree; the switch survives a reload, and one tap on
// the head shows the page's amounts until the page is left.
// One claim per test, each from the same data (`seedMoney`): eleven full page loads plus setup, reload and reveal in a
// single test used up most of the 30 s budget and ran over it under load.
test.describe('every money page and the calendar while "Werte ausblenden" is on', () => {
  const AMOUNT = /\d[\d.]*,\d\d\s?[€$]/;

  /** Switches the money modules on (one visit to the library) and writes one row of each kind. */
  async function seedMoney(page: Page) {
    await page.goto('/library');
    for (const id of ['invoices', 'subscriptions', 'budgets']) {
      const card = page.getByTestId(`module-${id}`);
      const toggle = moduleSwitch(card);
      await expect(toggle).toBeEnabled(); // disabled until the module states have loaded
      if (!(await toggle.isChecked())) await toggle.click();
      await expect(card.getByRole('switch', { checked: true })).toBeVisible();
    }
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(
      () =>
        new Promise<void>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const stores = [
              'finance_account',
              'finance_category',
              'finance_transaction',
              'invoices_invoice',
              'subscriptions_subscription',
              'budgets_budget',
              'budgets_goal',
              'budgets_deposit',
            ];
            const tx = db.transaction(stores, 'readwrite');
            const row = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
            tx.objectStore('finance_account').put({
              ...row,
              id: 'g',
              name: 'Giro',
              openingBalanceMinor: 123456,
              order: 0,
            });
            tx.objectStore('finance_category').put({
              ...row,
              id: 'food',
              name: 'Essen',
              kind: 'expense',
            });
            tx.objectStore('finance_transaction').put({
              ...row,
              id: 't1',
              accountId: 'g',
              categoryId: 'food',
              kind: 'expense',
              amountMinor: 3456,
              date: '2026-09-10',
              note: 'Markt',
            });
            tx.objectStore('finance_transaction').put({
              ...row,
              id: 't2',
              accountId: 'g',
              categoryId: 'food',
              kind: 'expense',
              amountMinor: 2190,
              date: '2026-08-12',
              note: 'Markt',
            });
            tx.objectStore('invoices_invoice').put({
              ...row,
              id: 'inv1',
              payee: 'Stadtwerke',
              amountMinor: 8740,
              dueDate: '2026-10-05',
              status: 'open',
            });
            tx.objectStore('subscriptions_subscription').put({
              ...row,
              id: 'sub1',
              name: 'Musikdienst',
              amountMinor: 1099,
              recurrence: { freq: 'monthly', interval: 1 },
              startDate: '2026-09-03',
            });
            tx.objectStore('budgets_budget').put({
              ...row,
              id: 'b1',
              categoryId: 'food',
              monthlyLimitMinor: 40000,
            });
            tx.objectStore('budgets_goal').put({
              ...row,
              id: 'goal1',
              name: 'Fahrrad',
              targetMinor: 90000,
            });
            tx.objectStore('budgets_deposit').put({
              ...row,
              id: 'd1',
              goalId: 'goal1',
              amountMinor: 15000,
              date: '2026-09-01',
            });
            tx.oncomplete = () => {
              db.close();
              resolve();
            };
            tx.onerror = () => reject(tx.error);
          };
        }),
    );
  }

  /** Turns "Werte ausblenden" on in Einstellungen → Fokus & Aufmerksamkeit. */
  async function switchOn(page: Page) {
    await page.goto('/settings/accessibility');
    await expect(page.locator('main h1')).toBeVisible();
    await openMoreFocus(page);
    const toggle = page.getByRole('switch', { name: 'Werte ausblenden' });
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
  }

  /** Loads `url` and checks that no amount stands in its text, its accessibility tree or a `title`/`aria-label`. */
  async function expectNoAmount(page: Page, url: string) {
    const main = page.locator('main');
    await page.goto(url);
    await expect(page.locator('main h1')).toBeVisible();
    // Wait for the page's data: the head's mask or a row's dots stand once it is read.
    // The calendar: the invoice's name is there once read; the phone's month cell holds marks only, no title (QA 8 K1).
    if (url.startsWith('/calendar'))
      await expect(
        main.getByText('Stadtwerke').or(main.getByTestId('month-dots')).first(),
      ).toBeAttached();
    else await expect(main.getByTestId(/^(sensitive-value|amount-hidden)$/).first()).toBeAttached();
    await expect(main, url).not.toContainText(AMOUNT);
    expect(await main.ariaSnapshot(), url).not.toMatch(AMOUNT);
    const attrs = await main.evaluate((el) =>
      [...el.querySelectorAll('[title],[aria-label]')]
        .map((n) => `${n.getAttribute('title') ?? ''} ${n.getAttribute('aria-label') ?? ''}`)
        .join('\n'),
    );
    expect(attrs, url).not.toMatch(AMOUNT);
  }

  test('the amounts are there while it is off, and the switch survives a reload', async ({
    page,
  }) => {
    await seedMoney(page);
    // Off: the amounts are there (the guards of the tests below would pass on empty pages otherwise).
    await page.goto('/finance?tab=transactions');
    await expect(page.locator('main')).toContainText(/34,56\s€/);
    await page.goto('/subscriptions');
    await expect(page.locator('main')).toContainText(/10,99\s€/);

    await switchOn(page);
    // The setting is stored: a reload keeps it.
    await page.reload();
    await openMoreFocus(page);
    await expect(page.getByRole('switch', { name: 'Werte ausblenden' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  test('no page of Finanzen shows an amount', async ({ page }) => {
    await seedMoney(page);
    await switchOn(page);
    for (const url of [
      '/finance',
      '/finance?tab=transactions',
      '/finance?tab=trend',
      '/finance?tab=accounts',
      '/finance?tab=categories',
    ])
      await expectNoAmount(page, url);
  });

  test('no page of Rechnungen, Abos and Budgets shows an amount', async ({ page }) => {
    await seedMoney(page);
    await switchOn(page);
    for (const url of ['/invoices', '/subscriptions', '/budgets', '/budgets?tab=goals'])
      await expectNoAmount(page, url);
  });

  test('no calendar row shows an amount', async ({ page }) => {
    await seedMoney(page);
    await switchOn(page);
    for (const url of [
      '/calendar?view=month&date=2026-10-01',
      '/calendar?view=agenda&date=2026-09-29',
    ])
      await expectNoAmount(page, url);
  });

  test('one tap on the head shows every amount of the page, until it is left', async ({ page }) => {
    await seedMoney(page);
    await switchOn(page);
    const main = page.locator('main');
    // The page holds its figure's place while it reads: the frame's default figure ("Kontostand") never paints first. A tap
    // on that one was lost once "Noch frei" took its place (the reveal belongs to the control that was tapped).
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.querySelector('[data-testid="module-headline"]'))
          (window as Window & { frameFigure?: boolean }).frameFigure = true;
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/finance?tab=transactions');
    // Under load the head stands before the tab does: a click then lands on the first tab's ("Monat") head, and its reveal is
    // gone once "Buchungen" opens. Wait for the active tab and its row first.
    await expect(
      main
        .getByRole('navigation', { name: 'Bereich' })
        .getByRole('button', { name: 'Buchungen', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(main.getByRole('button', { name: /^Markt/ }).first()).toBeVisible();
    await page.getByTestId('module-title-row').getByTestId('sensitive-value').click();
    await expect(main).toContainText(/34,56\s€/);
    expect(
      await page.evaluate(
        () => (window as Window & { frameFigure?: boolean }).frameFigure ?? false,
      ),
      "the frame's default figure painted before the page's own",
    ).toBe(false);
    await page.goto('/invoices');
    await expect(page.locator('main h1')).toBeVisible();
    await page.goto('/finance?tab=transactions');
    await expect(main.getByTestId(/^(sensitive-value|amount-hidden)$/).first()).toBeVisible();
    await expect(main).not.toContainText(AMOUNT);
  });
});
