import { expect, test, type Page } from '@playwright/test';
import { calendarEntry, moreFields, ready, showAllWidgets } from './helpers';
import { openEditor, togglePageMoreFields } from './money-helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** Opens a view of the page: on a narrow phone a view that does not fit the row is behind „Weitere ▾“ (QA 7 HD4). */
async function openView(page: Page, name: string) {
  const tab = page.getByRole('button', { name, exact: true });
  if (!(await tab.isVisible())) {
    await page.getByTestId('tabs-more').click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    return;
  }
  await tab.click();
}

/** Clicks "Speichern" and waits until the dialog is gone, i.e. the write has finished. */
async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** Live (not deleted) bookings, read straight from IndexedDB so tests can wait for async bus handlers. */
async function liveTransactionCount(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains('finance_transaction')) return resolve(0);
          const req = db
            .transaction('finance_transaction')
            .objectStore('finance_transaction')
            .getAll();
          req.onsuccess = () => {
            db.close();
            resolve(
              (req.result as { deletedAt: number | null }[]).filter((t) => t.deletedAt === null)
                .length,
            );
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

async function addInvoice(page: Page, payee: string, amount: string, due: string) {
  await ready(page, '/invoices?new=1');
  const dialog = page.getByRole('dialog', { name: 'Rechnung eintragen' });
  await dialog.getByLabel('Empfänger', { exact: true }).fill(payee);
  await dialog.getByLabel('Betrag').fill(amount);
  await dialog.getByLabel('Fällig am').fill(due);
  await save(page);
}

async function addTransaction(
  page: Page,
  o: { kind: 'Ausgabe' | 'Einnahme'; amount: string; category: string; payee?: string },
) {
  await ready(page, '/finance?new=1');
  const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
  await dialog.getByRole('button', { name: o.kind, exact: true }).click();
  await dialog.getByLabel('Betrag').fill(o.amount);
  await dialog.getByLabel('Kategorie').selectOption({ label: o.category });
  if (o.payee) await dialog.getByLabel('Empfänger / Titel').fill(o.payee);
  await save(page);
}

test.describe('Invoices', () => {
  test('creates an invoice, shows it on dashboard and calendar', async ({ page, isMobile }) => {
    await addInvoice(page, 'Stadtwerke', '89,90', '2026-10-05');
    await expect(page.getByTestId('open-total')).toHaveText(/89,90\s€/);
    // The phone's row has one meta line: the date without its label (design check G4).
    await expect(page.getByRole('button', { name: /^Stadtwerke/ })).toContainText(
      isMobile ? 'Mo., 5. Okt.' : 'Fällig am: Mo., 5. Okt.',
    );

    await ready(page, '/');
    await expect(page.getByTestId('widget-invoices:due')).toContainText('Stadtwerke');
    await expect(page.getByTestId('widget-invoices:due')).toContainText('89,90 € offen');

    await ready(page, '/calendar?view=week&date=2026-10-05');
    await expect(calendarEntry(page, /Rechnung.*Stadtwerke · 89,90\s€/)).toBeVisible();
  });

  test('rejects an invalid amount', async ({ page }) => {
    await ready(page, '/invoices?new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Empfänger', { exact: true }).fill('X');
    await dialog.getByLabel('Betrag').fill('zwölf');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(dialog.getByRole('alert')).toContainText('gültigen Betrag');
  });

  test('marking as paid books an expense in finance; undo removes it again', async ({ page }) => {
    await addInvoice(page, 'Stadtwerke', '89,90', '2026-10-05');
    await page.getByRole('button', { name: 'Als bezahlt markieren' }).click();
    await expect(page.getByText('Als bezahlt markiert.')).toBeVisible();
    await expect(page.getByTestId('open-total')).toHaveText(/0,00\s€/);
    // The expense is booked by an async bus handler in the finance module.
    await expect.poll(() => liveTransactionCount(page)).toBe(1);

    // Paid invoices move to the "Bezahlt" view
    await page.getByRole('button', { name: 'Bezahlt', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Stadtwerke(?!:)/ })).toContainText(
      'Bezahlt am: 29. Sep. 2026',
    );

    // Finance shows the booking and the reduced balance
    await ready(page, '/finance?tab=transactions');
    await togglePageMoreFields(page); // Konten/Kategorien live in Erweitert
    const row = page.getByRole('listitem').filter({ hasText: /^Stadtwerke/ });
    await expect(row).toContainText('Rechnungen');
    await expect(row).toContainText(/−89,90\s€/);
    await page.getByRole('button', { name: 'Konten', exact: true }).click();
    await expect(page.getByTestId('balance-Girokonto')).toHaveText(/\u221289,90\s€/);

    // Reopen → expense disappears
    await ready(page, '/invoices');
    await page.getByRole('button', { name: 'Bezahlt', exact: true }).click();
    // On the phone "Wieder öffnen" is in the row's menu (0b-8 follow-up 4: the payee keeps the row's width).
    if ((page.viewportSize()?.width ?? 0) < 768) {
      await page
        .locator('main li')
        .getByRole('button', { name: 'Weitere Aktionen' })
        .first()
        .click();
      await page.getByRole('menuitem', { name: 'Wieder öffnen' }).click();
    } else {
      await page.getByRole('button', { name: 'Wieder öffnen' }).click();
    }
    await expect(page.getByText('Noch keine bezahlten Rechnungen.')).toBeVisible();
    await expect.poll(() => liveTransactionCount(page)).toBe(0);
    await ready(page, '/finance?tab=transactions');
    await expect(
      page.getByText('Mit der ersten Buchung siehst du, wie viel dir noch frei bleibt.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Konten', exact: true }).click();
    await expect(page.getByTestId('balance-Girokonto')).toHaveText(/0,00\s€/);
  });

  test('the toast offers an undo right after paying', async ({ page }) => {
    await addInvoice(page, 'Vermieter', '750,00', '2026-10-01');
    await page.getByRole('button', { name: 'Als bezahlt markieren' }).click();
    await page.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(page.getByTestId('open-total')).toHaveText(/750,00\s€/);
    await expect.poll(() => liveTransactionCount(page)).toBe(0);
    await ready(page, '/finance?tab=transactions');
    await expect(
      page.getByText('Mit der ersten Buchung siehst du, wie viel dir noch frei bleibt.'),
    ).toBeVisible();
  });
});

test.describe('Subscriptions', () => {
  test('totals per month and year, next charge, cancellation deadline, pausing', async ({
    page,
    isMobile,
  }) => {
    await ready(page, '/subscriptions?new=1');
    let dialog = page.getByRole('dialog', { name: 'Abo eintragen' });
    await dialog.getByLabel('Name').fill('Streaming');
    await dialog.getByLabel('Betrag').fill('12,99');
    await dialog.getByLabel('Abbuchung am').fill('2026-10-15');
    await moreFields(page);
    await dialog.getByRole('spinbutton', { name: 'Kündigungsfrist' }).fill('30');
    await expect(dialog.getByText('≙ 12,99')).toBeVisible();
    await save(page);

    await ready(page, '/subscriptions?new=1');
    dialog = page.getByRole('dialog', { name: 'Abo eintragen' });
    await dialog.getByLabel('Name').fill('Cloud');
    await dialog.getByLabel('Betrag').fill('99');
    await dialog.getByLabel('Abbuchung am').fill('2026-12-01');
    await dialog.getByLabel('Wiederholung').selectOption('yearly');
    await save(page);

    await expect(page.getByTestId('total-month')).toHaveText(/21,24\s€/);
    await expect(page.getByTestId('total-year')).toHaveText(/254,88\s€/);
    const streaming = page.getByRole('button', { name: /Streaming/ });
    // One chip (A1): the next charge as a day; the deadline (16 Oct) is not near yet, so it waits in the
    // overview's card and the dialog.
    await expect(streaming).toContainText(/Nächste Abbuchung: 15\. Okt\./);
    await expect(streaming).not.toContainText('Kündigen bis');
    // The rule stands under the price (A1), beside the row's button.
    await expect(page.getByRole('listitem').filter({ hasText: 'Cloud' })).toContainText('Jährlich');

    // Pausing removes it from the totals. Desktop: "Pausieren" in the row's "⋯" (A1: no switch per row). Phone:
    // no "⋯" per row (0b-8 G4): "Aktiv" is in the dialog.
    await expect(page.getByRole('switch', { name: /Streaming/ })).toHaveCount(0);
    if (!isMobile) {
      await page
        .getByRole('listitem')
        .filter({ hasText: 'Streaming' })
        .getByRole('button', { name: 'Weitere Aktionen' })
        .click();
      await page.getByRole('menuitem', { name: 'Pausieren' }).click();
    } else {
      await page.getByRole('button', { name: /Streaming/ }).click();
      await page.getByRole('dialog').getByRole('switch', { name: 'Aktiv' }).click();
      await page
        .getByRole('dialog')
        .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
        .click();
    }
    await expect(page.getByTestId('total-month')).toHaveText(/8,25\s€/);

    await ready(page, '/');
    await expect(page.getByTestId('widget-subscriptions:next')).toContainText('Cloud');
    await expect(page.getByTestId('widget-subscriptions:next')).not.toContainText('Streaming');
  });

  test('charges and cancellation deadlines appear on the calendar', async ({ page }) => {
    await ready(page, '/subscriptions?new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Fitnessstudio');
    await dialog.getByLabel('Betrag').fill('29,90');
    await dialog.getByLabel('Abbuchung am').fill('2026-10-15');
    await moreFields(page);
    await dialog.getByRole('spinbutton', { name: 'Kündigungsfrist' }).fill('10');
    await save(page);

    // Charge on 15 Oct, cancellation deadline 10 days earlier (5 Oct)
    await ready(page, '/calendar?view=week&date=2026-10-15');
    await expect(calendarEntry(page, /Abo.*Fitnessstudio · 29,90\s€/)).toBeVisible();
    await ready(page, '/calendar?view=week&date=2026-10-05');
    await expect(calendarEntry(page, /Kündigung.*Kündigungsfrist: Fitnessstudio/)).toBeVisible();
  });
});

test.describe('Finance', () => {
  test('books income and expenses, month overview, chart and table twin', async ({ page }) => {
    await addTransaction(page, {
      kind: 'Einnahme',
      amount: '2.500,00',
      category: 'Gehalt',
      payee: 'Arbeitgeber',
    });
    await addTransaction(page, {
      kind: 'Ausgabe',
      amount: '45,50',
      category: 'Lebensmittel',
      payee: 'Supermarkt',
    });
    await addTransaction(page, {
      kind: 'Ausgabe',
      amount: '20',
      category: 'Freizeit',
      payee: 'Kino',
    });

    await ready(page, '/finance');
    await expect(page.getByTestId('month-label')).toHaveText('September 2026');
    await expect(page.getByTestId('kpi-income')).toHaveText(/2\.500,00\s€/);
    await expect(page.getByTestId('kpi-expense')).toHaveText(/65,50\s€/);
    await expect(page.getByTestId('kpi-net')).toHaveText(/2\.434,50\s€/);
    // The head is "Noch frei" today: (2.434,50 + 65,50 spent today) ÷ 2 days − 65,50 (one formula, free.ts).
    await expect(page.getByTestId('hero')).toHaveText(/1\.184,50\s€/);

    // One donut for the categories: its legend names every category with its amount, largest first.
    const donut = page.getByTestId('chart-categories');
    await expect(donut).toBeVisible();
    await expect(page.getByTestId('chart-trend')).toBeVisible();
    const legend = donut.locator('ol li');
    await expect(legend).toHaveCount(2);
    await expect(legend.nth(0)).toContainText('Lebensmittel');
    await expect(legend.nth(0)).toContainText(/45,50\s€/);
    await expect(legend.nth(1)).toContainText('Freizeit');
    // The six months switch to a table of every value.
    await page.getByRole('button', { name: 'Als Tabelle anzeigen' }).click();
    await expect(page.getByTestId('table-trend').getByRole('row').last()).toContainText(
      /2\.434,50\s€/,
    );

    // Previous month is empty; the filter scopes the whole page
    await page.getByRole('button', { name: 'Vorheriger Monat' }).click();
    await expect(page.getByTestId('month-label')).toHaveText('August 2026');
    await expect(page.getByTestId('kpi-expense')).toHaveText(/0,00\s€/);
    await expect(page.getByText('Keine Ausgaben in diesem Monat.')).toBeVisible();
    await page.getByRole('button', { name: 'Aktueller Monat' }).click();
    await expect(page.getByTestId('month-label')).toHaveText('September 2026');
  });

  test('every category amount is readable without hovering (the legend is the content)', async ({
    page,
  }) => {
    await addTransaction(page, { kind: 'Ausgabe', amount: '45,50', category: 'Lebensmittel' });
    await ready(page, '/finance');
    const chart = page.getByTestId('chart-categories');
    // The former bar chart showed a value only in a hover tooltip; the donut's legend shows it at once.
    await expect(chart.locator('ol li').first()).toContainText('Lebensmittel');
    await expect(chart.locator('ol li').first()).toContainText(/45,50\s€/);
    await expect(chart.locator('ol li').first()).toContainText('100 %');
  });

  test('lists, edits and deletes a booking', async ({ page }) => {
    await addTransaction(page, {
      kind: 'Ausgabe',
      amount: '12,00',
      category: 'Mobilität',
      payee: 'Bahn',
    });
    await ready(page, '/finance?tab=transactions');
    const row = page.getByRole('listitem').filter({ hasText: /^Bahn/ });
    await expect(row).toContainText(/−12,00\s€/);
    await expect(row).toContainText('Mobilität');

    await openEditor(page, row.getByRole('button', { name: /^Bahn(?!:)/ }));
    const dialog = page.getByRole('dialog', { name: 'Buchung bearbeiten' });
    await dialog.getByLabel('Betrag').fill('15,50');
    await save(page);
    await expect(page.getByRole('listitem').filter({ hasText: /^Bahn/ })).toContainText(
      /−15,50\s€/,
    );

    await openEditor(page, page.getByRole('button', { name: /^Bahn(?!:)/ }));
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(
      page.getByText('Mit der ersten Buchung siehst du, wie viel dir noch frei bleibt.'),
    ).toBeVisible();
  });

  test('a deleted booking comes back with "Rückgängig" (comfort: delete = row, Löschen, undo)', async ({
    page,
  }) => {
    await addTransaction(page, {
      kind: 'Ausgabe',
      amount: '9,00',
      category: 'Mobilität',
      payee: 'Tram',
    });
    await ready(page, '/finance?tab=transactions');
    await openEditor(page, page.getByRole('button', { name: /^Tram(?!:)/ }));
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(
      page.getByText('Mit der ersten Buchung siehst du, wie viel dir noch frei bleibt.'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
    await expect(page.getByRole('button', { name: /^Tram(?!:)/ })).toBeVisible();
  });

  test('accounts and categories can be managed; the balance sums all accounts', async ({
    page,
  }) => {
    await addTransaction(page, { kind: 'Einnahme', amount: '100,00', category: 'Gehalt' });
    await ready(page, '/finance?tab=accounts');
    await togglePageMoreFields(page); // Konten/Kategorien live in Erweitert
    await page.getByRole('button', { name: 'Konto eintragen' }).click();
    await page.getByLabel('Kontoname').fill('Sparkonto');
    await page.getByLabel('Anfangssaldo').fill('1.000,00');
    await save(page);
    await expect(page.getByTestId('balance-Sparkonto')).toHaveText(/1\.000,00\s€/);
    await expect(page.getByTestId('balance-Girokonto')).toHaveText(/100,00\s€/);

    await page.getByRole('button', { name: 'Monat', exact: true }).click();
    // "Noch frei" today: both accounts count (no kind set), 1.100,00 € for two days.
    await expect(page.getByTestId('hero')).toHaveText(/550,00\s€/);

    await openView(page, 'Kategorien');
    await page
      .getByRole('region', { name: 'Ausgabenkategorien' })
      .getByRole('button', { name: 'Kategorie eintragen' })
      .click();
    await page.getByLabel('Name').fill('Haustier');
    await save(page);
    await expect(page.getByRole('region', { name: 'Ausgabenkategorien' })).toContainText(
      'Haustier',
    );

    // Deleting an account removes it and its bookings
    await openView(page, 'Konten');
    await page.getByRole('button', { name: /Girokonto/ }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('balance-Girokonto')).toHaveCount(0);
    await expect(page.getByTestId('balance-Sparkonto')).toBeVisible();
  });

  test('"Noch frei" deducts subscription charges and invoices due by the horizon, always', async ({
    page,
  }) => {
    await addTransaction(page, { kind: 'Einnahme', amount: '2.500,00', category: 'Gehalt' });
    await addInvoice(page, 'Zahnarzt', '320,00', '2026-09-30');
    await ready(page, '/subscriptions?new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Handyvertrag');
    await dialog.getByLabel('Betrag').fill('45,99');
    await dialog.getByLabel('Abbuchung am').fill('2026-09-30'); // charged tomorrow, still this month
    await save(page);

    // 2.500,00 − 320,00 − 45,99 = 2.134,01 € until 30 Sep., two days: 1.067,00 € today.
    await ready(page, '/finance');
    await expect(page.getByTestId('hero')).toHaveText(/1\.067,00\s€/);
    await expect(page.getByTestId('module-title-row')).toContainText('Noch frei');

    // The card "Geld" shows the same number; the balance card shows only the net worth.
    await ready(page, '/');
    const card = page.getByTestId('widget-finance:free');
    await expect(card.getByTestId('free-figure')).toContainText(/1\.067,00\s€/);
    await expect(card.getByTestId('free-line')).toContainText(/2\.134,01\s€ für 2 Tage/);
    await expect(page.getByTestId('widget-finance:balance')).toContainText(/2\.500,00\s€/);
    await expect(page.getByTestId('widget-finance:balance')).not.toContainText('verfügbar');
    // The old switches are gone: the number always counts both.
    await ready(page, '/settings/modules/finance');
    await expect(
      page.getByRole('switch', { name: 'Offene Rechnungen vom verfügbaren Betrag abziehen' }),
    ).toHaveCount(0);
  });
});

/** Accounts and bookings written straight into IndexedDB: kinds, a card and a second currency without ten dialogs. */
async function putFinance(
  page: Page,
  accounts: Record<string, unknown>[],
  txs: Record<string, unknown>[],
) {
  await page.evaluate(
    ({ accounts, txs }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account', 'finance_transaction'], 'readwrite');
          const envelope = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          for (const a of accounts) tx.objectStore('finance_account').put({ ...envelope, ...a });
          for (const t of txs) tx.objectStore('finance_transaction').put({ ...envelope, ...t });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { accounts, txs },
  );
}

// Package G-b (UI audit 2026-11): net worth = the signed sum of all balances, on the tab "Verlauf".
test.describe('Finance: net worth on the tab "Verlauf"', () => {
  test('one figure in the head, rows by kind with the card below zero, another currency on its own row', async ({
    page,
  }) => {
    // From the overview: Finanzen has not been opened, so it has not created its own first account yet.
    await ready(page, '/');
    await putFinance(
      page,
      [
        { id: 'giro', name: 'Giro', openingBalanceMinor: 100000, order: 0, kind: 'checking' },
        // Saved before accounts had a kind: reads as a checking account.
        { id: 'alt', name: 'Altes Konto', openingBalanceMinor: 10000, order: 1 },
        { id: 'tages', name: 'Tagesgeld', openingBalanceMinor: 500000, order: 2, kind: 'savings' },
        { id: 'karte', name: 'Kreditkarte', openingBalanceMinor: 0, order: 3, kind: 'card' },
        {
          id: 'usd',
          name: 'Dollar',
          openingBalanceMinor: 50000,
          order: 4,
          kind: 'savings',
          currency: 'USD',
        },
      ],
      [
        {
          id: 't1',
          accountId: 'karte',
          kind: 'expense',
          amountMinor: 25000,
          date: '2026-08-15',
          payee: 'Hotel',
        },
      ],
    );
    await ready(page, '/finance?tab=trend');
    // 1.000 + 100 + 5.000 − 250: the card counts with the sign its booking gave it; the dollars are not in it.
    await expect(page.getByTestId('hero')).toHaveText(/5\.850,00\s€/);
    await expect(page.getByTestId('module-title-row')).toContainText('Vermögen · 4 Konten');
    const parts = page.getByTestId('net-worth-parts');
    await expect(parts.getByRole('listitem')).toHaveCount(4);
    await expect(page.getByTestId('net-worth-checking')).toHaveText(/^1\.100,00\s€$/);
    await expect(parts.getByRole('listitem').first()).toContainText('2 Konten');
    await expect(page.getByTestId('net-worth-savings')).toHaveText(/^5\.000,00\s€$/);
    await expect(page.getByTestId('net-worth-card')).toHaveText(/^[-−]250,00\s€$/);
    await expect(page.getByTestId('net-worth-USD')).toHaveText(/500,00\s\$/);
    await expect(parts.getByRole('listitem').last()).toContainText('nicht umgerechnet');
    // The curve is there, and its foot does not repeat the head's figure (B2: no number twice).
    await expect(page.getByTestId('net-worth-chart')).toBeVisible();
    await expect(page.getByTestId('net-worth-chart-change')).toContainText(/seit \w+ 20\d\d/);
    await expect(page.getByTestId('net-worth-chart-change')).not.toContainText(/5\.850,00/);
    // Nothing open: the context line says so, without an amount.
    await expect(page.getByTestId('net-worth-context')).toHaveText(
      'Keine Rechnung offen, kein Abo mehr bis Monatsende.',
    );
    // Showing the tab wrote nothing: the old account still has no kind (no migration, nothing for LWW to carry).
    const alt = await page.evaluate(
      () =>
        new Promise<Record<string, unknown>>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const req = db.transaction('finance_account').objectStore('finance_account').get('alt');
            req.onsuccess = () => {
              db.close();
              resolve(req.result as Record<string, unknown>);
            };
            req.onerror = () => reject(req.error);
          };
        }),
    );
    expect(alt.kind).toBeUndefined();
    expect(alt.updatedAt).toBe(1);

    await addInvoice(page, 'Zahnarzt', '320,00', '2026-10-10');
    await ready(page, '/subscriptions?new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Name').fill('Handyvertrag');
    await dialog.getByLabel('Betrag').fill('45,99');
    await dialog.getByLabel('Abbuchung am').fill('2026-09-30');
    await save(page);
    await ready(page, '/finance?tab=trend');
    // Counts, the invoices first (every open one, as in "Verfügbar"); the figure is what the accounts hold and
    // deducts nothing.
    await expect(page.getByTestId('net-worth-context')).toHaveText(
      'Noch nicht abgezogen: 1 offene Rechnung · 1 Abo bis Monatsende',
    );
    await expect(page.getByTestId('hero')).toHaveText(/5\.850,00\s€/);
    // The overview's head is "Noch frei" (the card's number, free.ts).
    await ready(page, '/finance');
    await expect(page.getByTestId('module-title-row')).toContainText('Noch frei');

    // The widget names its figure as the net worth in the context line: no second large number.
    await ready(page, '/');
    const widget = page.getByTestId('widget-finance:balance');
    await expect(widget).toContainText('Vermögen');
    await expect(widget).not.toContainText('verfügbar');
    // One sentence names the figure: no mid-month comparison of a part month with a whole one (polish p1).
    await expect(widget).not.toContainText('zum Vormonat');
    await expect(widget.getByText(/5\.850,00\s€/)).toHaveCount(1);
  });

  test('one account: no row repeats the figure, and the empty state of the curve stays', async ({
    page,
  }) => {
    // From the overview: Finanzen has not been opened, so it has not created its own first account yet.
    await ready(page, '/');
    await putFinance(
      page,
      [
        {
          id: 'giro',
          name: 'Giro',
          openingBalanceMinor: 123456,
          order: 0,
          kind: 'checking',
          // Opened this month: one point is no curve yet.
          createdAt: new Date('2026-09-20T10:00:00').getTime(),
        },
      ],
      [],
    );
    await ready(page, '/finance?tab=trend');
    await expect(page.getByTestId('hero')).toHaveText(/1\.234,56\s€/);
    await expect(page.getByTestId('module-title-row')).toContainText('Vermögen · 1 Konto');
    await expect(page.getByTestId('net-worth-parts')).toHaveCount(0);
    await expect(page.getByTestId('net-worth-empty')).toContainText('Noch zu wenig Verlauf');
  });
});
