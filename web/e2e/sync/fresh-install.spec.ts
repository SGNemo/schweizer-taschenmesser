import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { addTask, connect, newDevice, resetServer, serverDump, syncNow } from './helpers';
import { backSettled, moduleSwitch } from '../helpers';
import { openEditor } from '../money-helpers';

/**
 * "Fresh install" run for the launch: empty database, setup assistant to the end, sync against the
 * mock server, one entry per core module, backup and restore, language switch, diagnostics preview.
 * It runs with the sync suite (`npm run e2e:sync`, CI job `e2e-sync`) because it needs the server.
 */
test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

const wizard = (page: Page) => page.getByRole('dialog', { name: 'Einrichtung' });

async function ready(page: Page, url: string) {
  await backSettled(page);
  await backSettled(page);
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible();
}

async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

async function finishSetup(page: Page) {
  await ready(page, '/settings/setup');
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  const dialog = wizard(page);
  // A fresh installation opens the three questions; this run wants the full list.
  await dialog.getByRole('button', { name: 'Alle Schritte ansehen' }).click();
  const summary = dialog.getByTestId('setup-summary');
  const title = dialog.locator('h3').first();
  for (let i = 0; i < 40; i++) {
    await expect(title).toBeVisible();
    if (await summary.isVisible()) break;
    const label = await title.textContent();
    await dialog.getByRole('button', { name: 'Später', exact: true }).click();
    await expect(title).not.toHaveText(label ?? '');
  }
  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(wizard(page)).toHaveCount(0);
  await backSettled(page);
}

async function addInvoice(page: Page) {
  await ready(page, '/invoices?new=1');
  const dialog = page.getByRole('dialog', { name: 'Rechnung eintragen' });
  await dialog.getByLabel('Empfänger', { exact: true }).fill('Stadtwerke Beispiel');
  await dialog.getByLabel('Betrag').fill('89,90');
  await dialog.getByLabel('Fällig am').fill('2026-10-05');
  await save(page);
}

async function addTransaction(page: Page) {
  await ready(page, '/finance?new=1');
  const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
  await dialog.getByRole('button', { name: 'Ausgabe', exact: true }).click();
  await dialog.getByLabel('Betrag').fill('12,50');
  await dialog.getByLabel('Kategorie').selectOption({ label: 'Lebensmittel' });
  await save(page);
}

async function addNote(page: Page) {
  await backSettled(page);
  await page.goto('/library');
  const card = page.getByTestId('module-notes');
  await moduleSwitch(card).click();
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();
  await ready(page, '/notes?new=1');
  await expect(page.getByRole('textbox', { name: 'Text der Seite' })).toBeVisible(); // lazy editor
  await page.getByLabel('Titel der Seite').fill('Erste Notiz');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Erfundener Text');
  // Autosave: the page list shows the text once it is stored.
  await expect(
    page.getByRole('navigation', { name: 'Seiten' }).getByText('Erfundener Text'),
  ).toBeVisible();
}

test('fresh install: setup, sync, one entry per core module, backup/restore, language, diagnostics', async ({
  browser,
  request,
}, info) => {
  test.setTimeout(180_000);
  const { page, context } = await newDevice(browser);
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));

  // 1. a really empty app, setup assistant to the end
  await ready(page, '/');
  await expect(page.getByTestId('setup-welcome')).toBeVisible();
  await finishSetup(page);

  // 2. sync against the mock server
  await connect(page);

  // 3. one entry per core module
  await addTask(page, 'Brot kaufen');
  await addTransaction(page);
  await addInvoice(page);
  await addNote(page);
  await syncNow(page);
  expect((await serverDump(request)).ops.length).toBeGreaterThan(0);

  // 4. backup, lose a task, restore (replace) → the task is back
  await backSettled(page);
  await page.goto('/settings/sync');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Backup herunterladen' }).click();
  const path = info.outputPath('fresh-backup.json');
  await (await download).saveAs(path);
  const backup = JSON.parse(readFileSync(path, 'utf8')) as { tables: Record<string, unknown[]> };
  for (const table of ['todos_task', 'finance_transaction', 'invoices_invoice', 'notes_note']) {
    expect(backup.tables[table]?.length, table).toBeGreaterThan(0);
  }
  await backSettled(page);
  await page.goto('/todos?list=inbox');
  await openEditor(page, page.getByRole('button', { name: /Brot kaufen/ }));
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await backSettled(page);
  await page.goto('/settings/sync');
  await page.locator('#backup-file').setInputFiles(path);
  await page.getByRole('radio', { name: /Ersetzen/ }).check();
  await page.getByRole('button', { name: 'Importieren' }).click();
  await page
    .getByRole('dialog', { name: 'Backup ersetzen?' })
    .getByRole('button', { name: 'Ersetzen', exact: true })
    .click();
  // The whole phrase: the texts of "Zuletzt gelöscht" on the same page also say "entfernt".
  await expect(page.getByText(/(Eintrag|Einträge) wiederhergestellt/).first()).toBeVisible();
  await backSettled(page);
  await page.goto('/todos?list=inbox');
  await expect(page.getByRole('checkbox', { name: 'Brot kaufen' })).toBeVisible();

  // 5. the diagnostics file shows the sync state and counts, but no entry contents
  await backSettled(page);
  await page.goto('/settings/about');
  await page.getByRole('button', { name: 'Diagnose exportieren' }).click();
  const preview = page.getByTestId('diagnostics-preview');
  await expect(preview).toContainText('Connected: true');
  await expect(preview).toContainText(/todos: [1-9]/);
  await expect(preview).not.toContainText('Brot kaufen');
  await expect(preview).not.toContainText('Stadtwerke');
  await expect(preview).not.toContainText('127.0.0.1');
  await page.getByRole('button', { name: 'Schließen' }).first().click();

  // 6. language switch (Settings → Allgemein): new texts follow, the choice survives a reload, and back
  const language = (name: string) =>
    page.getByRole('main').getByRole('combobox', { name, exact: true });
  await backSettled(page);
  await page.goto('/settings/general');
  await language('Sprache').selectOption('en');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await backSettled(page);
  await page.goto('/settings/about');
  await expect(page.getByRole('heading', { name: 'Diagnostics and bug reports' })).toBeVisible();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await backSettled(page);
  await page.goto('/settings/general');
  await language('Language').selectOption('de');
  await backSettled(page);
  await page.goto('/settings/about');
  await expect(page.getByRole('heading', { name: 'Diagnose und Fehler melden' })).toBeVisible();
  // A context left open keeps syncing (every minute) into the servers of the tests that follow.
  await context.close();
});
