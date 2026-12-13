import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers';

/**
 * The file import line (finance & saving, package 4a): a bank file dropped on the finance page (desktop) or picked
 * with "Datei einlesen" (phone) shows one line; nothing is written before "Übernehmen"; two bookings typed by hand are
 * joined, not doubled; "Rückgängig" takes the whole import back. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

const HEADER =
  '"Auftragskonto";"Buchungstag";"Valutadatum";"Buchungstext";"Verwendungszweck";"Glaeubiger ID";"Mandatsreferenz";"Kundenreferenz (End-to-End)";"Sammlerreferenz";"Lastschrift Ursprungsbetrag";"Auslagenersatz Ruecklastschrift";"Beguenstigter/Zahlungspflichtiger";"Kontonummer/IBAN";"BIC (SWIFT-Code)";"Betrag";"Waehrung";"Info"';
const row = (date: string, text: string, purpose: string, payee: string, amount: string) =>
  `"DE00120300000000000042";"${date}";"${date}";"${text}";"${purpose}";"";"";"";"";"";"";"${payee}";"DE00999999990000000007";"TESTDEFFXXX";"${amount}";"EUR";"Umsatz gebucht"`;
const CSV = [
  HEADER,
  row('12.11.26', 'KARTENZAHLUNG', 'Karte 1234', 'Bäckerei Beispiel', '-12,90'),
  row('11.11.26', 'KARTENZAHLUNG', 'Einkauf', 'Buchladen Seitenweise', '-16,99'),
  row('10.11.26', 'KARTENZAHLUNG', 'Kaffee', 'Kiosk am Markt', '-3,20'),
  row('09.11.26', 'LASTSCHRIFT', 'Tanken', 'Tankstelle Süd', '-23,40'),
  row('06.11.26', 'KARTENZAHLUNG', 'Einkauf', 'Frischmarkt Nord', '-26,75'),
  row('05.11.26', 'LASTSCHRIFT', 'Strom Abschlag November', 'Stadtwerke Musterstadt', '-78,00'),
].join('\n');

async function put(page: Page) {
  await page.evaluate(
    (envelope) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account', 'finance_transaction'], 'readwrite');
          const acc = tx.objectStore('finance_account');
          acc.put({
            ...envelope,
            id: 'giro',
            name: 'Girokonto',
            openingBalanceMinor: 100000,
            order: 0,
          });
          acc.put({
            ...envelope,
            id: 'cash',
            name: 'Bargeld',
            openingBalanceMinor: 5000,
            order: 1,
            kind: 'cash',
          });
          const txs = tx.objectStore('finance_transaction');
          // Typed by hand: the bakery (a day before the bank's date) and the market.
          txs.put({
            ...envelope,
            id: 'own-1',
            accountId: 'giro',
            kind: 'expense',
            amountMinor: 1290,
            date: '2026-11-11',
            payee: 'Bäckerei',
            note: 'Brötchen',
          });
          txs.put({
            ...envelope,
            id: 'own-2',
            accountId: 'giro',
            kind: 'expense',
            amountMinor: 2675,
            date: '2026-11-06',
            payee: 'Frischmarkt',
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    ENVELOPE,
  );
}

async function live(page: Page): Promise<{ id: string; note?: string; bankRef?: string }[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result
            .transaction('finance_transaction')
            .objectStore('finance_transaction')
            .getAll();
          req.onsuccess = () => {
            open.result.close();
            resolve(
              (req.result as { deletedAt: number | null }[]).filter(
                (r) => r.deletedAt === null,
              ) as never,
            );
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

async function setUp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await put(page);
  await ready(page, '/finance?tab=transactions');
}

// @desktop: dropping a file is the desktop way
test(
  'desktop: drop a bank file → one line → "Übernehmen" joins the typed bookings → "Rückgängig" takes it back',
  { tag: '@desktop' },
  async ({ page }) => {
    await setUp(page);
    const transfer = await page.evaluateHandle((csv) => {
      const dt = new DataTransfer();
      dt.items.add(new File([csv], 'umsaetze.csv', { type: 'text/csv' }));
      return dt;
    }, CSV);
    await page.dispatchEvent('main', 'dragenter', { dataTransfer: transfer });
    await expect(page.getByTestId('finance-drop')).toContainText('Zum Einlesen loslassen');
    await page.dispatchEvent('main', 'dragover', { dataTransfer: transfer });
    await page.dispatchEvent('main', 'drop', { dataTransfer: transfer });
    await expect(page.getByTestId('finance-drop')).toHaveCount(0);

    const line = page.getByTestId('import-line');
    await expect(line).toContainText('Sparkasse-Export erkannt');
    // First file of this layout: which account; nothing is written yet.
    await line
      .getByRole('group', { name: 'Auf welches Konto?' })
      .getByRole('button', { name: 'Girokonto' })
      .click();
    await expect(line).toContainText('4 neue Buchungen');
    await expect(line).toContainText('2 mit eigenen Einträgen zusammengeführt');
    expect(await live(page)).toHaveLength(2);

    // "Ansehen": the joins are named and ticked.
    await line.getByRole('button', { name: 'Ansehen' }).click();
    const dialog = page.getByRole('dialog', { name: 'Sparkasse-Export erkannt' });
    await expect(
      dialog.getByRole('checkbox', { name: /mit Eintrag vom 11\. Nov\. zusammengeführt/ }),
    ).toBeChecked();
    await dialog.getByRole('button', { name: 'Schließen' }).last().click();

    await line.getByRole('button', { name: 'Übernehmen', exact: true }).click();
    await expect(line).toContainText('6 Buchungen übernommen.');
    await expect(line.getByRole('button', { name: 'Rückgängig' })).toBeFocused();
    const after = await live(page);
    expect(after).toHaveLength(6);
    // The typed bakery keeps its id and note and now carries the bank's reference.
    expect(after.find((x) => x.id === 'own-1')).toMatchObject({ note: 'Brötchen' });
    expect(after.find((x) => x.id === 'own-1')?.bankRef).toMatch(/^key:/);

    await line.getByRole('button', { name: 'Rückgängig' }).click();
    await expect(line).toContainText('Import zurückgenommen.');
    const back = await live(page);
    expect(back.map((x) => x.id).sort()).toEqual(['own-1', 'own-2']);
    expect(back.find((x) => x.id === 'own-1')?.bankRef).toBeUndefined();
  },
);

// @phone: the phone picks the file
test('phone: "Datei einlesen" → the file → "Übernehmen"', { tag: '@phone' }, async ({ page }) => {
  await setUp(page);
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Datei einlesen' }).tap();
  await (
    await chooser
  ).setFiles({ name: 'umsaetze.csv', mimeType: 'text/csv', buffer: Buffer.from(CSV) });
  const line = page.getByTestId('import-line');
  await line.getByRole('button', { name: 'Girokonto' }).tap();
  await expect(line).toContainText('4 neue Buchungen');
  await line.getByRole('button', { name: 'Übernehmen', exact: true }).tap();
  await expect(line).toContainText('6 Buchungen übernommen.');
  expect(await live(page)).toHaveLength(6);
  // A refused pick says why at the button, nothing else happens.
  const again = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Datei einlesen' }).tap();
  await (
    await again
  ).setFiles({ name: 'auszug.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF') });
  await expect(page.getByText(/Diese Datei kenne ich nicht als Bank-Export/)).toBeVisible();
});
