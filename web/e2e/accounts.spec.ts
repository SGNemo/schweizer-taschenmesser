import { openPageMenu } from './money-helpers';
import { expect, test, type Page } from '@playwright/test';
import { backSettled, moduleSwitch, pickTool } from './helpers';

const MASTER = 'Mein-Master-Passwort-1';
const SECRET_TITLE = 'Beispiel-Bank-Konto';
const SECRET_PASSWORD = 'geheimes-passwort-4711'; // gitleaks:allow (test fixture)

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

async function enableAccounts(page: Page) {
  await page.goto('/library');
  const card = page.getByTestId('module-accounts');
  await moduleSwitch(card).click();
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();
}

async function setUp(page: Page) {
  await enableAccounts(page);
  await page.goto('/accounts');
  await page.getByLabel('Master-Passwort', { exact: true }).fill(MASTER);
  await page.getByLabel('Master-Passwort wiederholen').fill(MASTER);
  await page.getByRole('button', { name: 'Tresor erstellen' }).click(); // Argon2id, 64 MiB
  await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible({
    timeout: 20_000,
  });
}

async function addEntry(page: Page, fields: Record<string, string> = {}) {
  await page.getByRole('button', { name: 'Zugang eintragen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Zugang eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill(fields.title ?? SECRET_TITLE);
  await dialog.getByLabel('Benutzername').fill(fields.username ?? 'alice');
  await dialog.getByLabel('Passwort', { exact: true }).fill(fields.password ?? SECRET_PASSWORD);
  if (fields.totp) await dialog.getByLabel('Einmalcode (TOTP)').fill(fields.totp);
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Zugang eintragen' })).toHaveCount(0);
}

/** Everything stored for the vault, read straight from IndexedDB. */
async function storedText(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const out: unknown[] = [];
          const tx = db.transaction(['accounts_vault', 'accounts_entry', '_outbox']);
          for (const name of ['accounts_vault', 'accounts_entry', '_outbox']) {
            tx.objectStore(name).getAll().onsuccess = (e) =>
              out.push((e.target as IDBRequest).result);
          }
          tx.oncomplete = () => {
            db.close();
            resolve(JSON.stringify(out));
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

test('accounts are off until enabled', async ({ page }) => {
  await page.goto('/library');
  await expect(moduleSwitch(page.getByTestId('module-accounts'))).not.toBeChecked();
});

test('set up the vault, add an entry, lock, wrong password, unlock', async ({ page }) => {
  await setUp(page);
  await expect(page.getByText('Noch keine Zugänge.')).toBeVisible();
  // QA 7 (HD3): the head holds no action and no figure, only the ⋯ beside the gear – „Sperren“ first.
  const titleRow = page.getByTestId('module-title-row');
  await expect(titleRow.locator('[data-page-action]')).toHaveCount(0);
  await expect(titleRow.getByRole('button', { name: 'Zugang eintragen' })).toHaveCount(0);
  await expect(page.getByTestId('module-headline')).toHaveCount(0);
  await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
  await expect(page.getByRole('menuitem').first()).toHaveText('Sperren');
  await page.keyboard.press('Escape');
  await addEntry(page, { totp: 'JBSWY3DPEHPK3PXP' });

  // the detail view opens after saving: password hidden until "Anzeigen", TOTP code visible
  // a dialog on phones, the side panel ("Details") from 1200 px
  const detail = page
    .getByRole('dialog', { name: SECRET_TITLE })
    .or(page.getByRole('complementary', { name: 'Details' }));
  await expect(detail.getByTestId('password-value')).not.toContainText(SECRET_PASSWORD);
  await detail.getByRole('button', { name: 'Anzeigen' }).click();
  await expect(detail.getByTestId('password-value')).toContainText(SECRET_PASSWORD);
  await expect(detail.getByTestId('totp-code')).toHaveText(/^\d{3} \d{3}$/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listitem').filter({ hasText: SECRET_TITLE })).toBeVisible();

  // what is stored is ciphertext only
  const stored = await storedText(page);
  expect(stored).toContain('v1.');
  for (const secret of [SECRET_TITLE, SECRET_PASSWORD, 'alice', 'JBSWY3DPEHPK3PXP', MASTER]) {
    expect(stored, secret).not.toContain(secret);
  }

  await page.getByRole('button', { name: 'Sperren' }).click();
  await expect(page.getByLabel('Master-Passwort')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(SECRET_TITLE);
  await expect(page.locator('body')).not.toContainText(SECRET_PASSWORD);

  await page.getByLabel('Master-Passwort').fill('falsches-passwort-1');
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByRole('alert')).toHaveText('Falsches Master-Passwort.');

  await page.getByLabel('Master-Passwort').fill(MASTER);
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: SECRET_TITLE })).toBeVisible({
    timeout: 20_000,
  });
});

test('the vault stays locked after a reload (keys live in memory only)', async ({ page }) => {
  await setUp(page);
  await addEntry(page);
  await page.reload();
  await expect(page.getByLabel('Master-Passwort')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(SECRET_TITLE);
});

test('the lock screen is ready to type into: the master password field has the focus', async ({
  page,
  isMobile,
}) => {
  await setUp(page);
  // First load of the page ...
  await page.reload();
  await expect(page.getByLabel('Master-Passwort')).toBeFocused();
  // ... and coming back to it inside the app (the shell moves the focus on a navigation first).
  // The phone's bottom bar keeps "Bibliothek" behind "Mehr".
  if (isMobile) await page.getByRole('button', { name: 'Mehr' }).click();
  await page.getByRole('link', { name: 'Bibliothek' }).first().click();
  await expect(page).toHaveURL(/\/library$/);
  await page.goBack();
  await expect(page.getByLabel('Master-Passwort')).toBeFocused();
  await page.keyboard.type(MASTER);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible({
    timeout: 20_000,
  });
});

test('the generator fills the password field and the strength meter reacts', async ({ page }) => {
  await setUp(page);
  await page.getByRole('button', { name: 'Zugang eintragen', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Zugang eintragen' });
  await dialog.getByLabel('Passwort', { exact: true }).fill('passwort');
  await expect(dialog.getByTestId('strength')).toHaveAttribute('data-score', /^[01]$/);

  await dialog.getByRole('button', { name: 'Generator' }).click();
  const generated = dialog.getByTestId('generated');
  await expect(generated).toHaveText(/^\S{20}$/);
  await dialog.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(dialog.getByLabel('Passwort', { exact: true })).toHaveValue(/^\S{20}$/);
  await expect(dialog.getByTestId('strength')).toHaveAttribute('data-score', /^[34]$/);
});

test('search finds entries only in the unlocked vault', async ({ page, isMobile }) => {
  // The detail view opens after saving, once the decrypted list holds the new entry (a moment after the form
  // closed). On the phone it is a dialog: wait for it, then close it; an Escape before it opened would leave it open.
  const closeDetail = async (title: string) => {
    if (!isMobile) return page.keyboard.press('Escape');
    const detail = page.getByRole('dialog', { name: title });
    await expect(detail).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
  };
  await setUp(page);
  await addEntry(page, { title: 'Alpha Shop' });
  await closeDetail('Alpha Shop');
  await addEntry(page, { title: 'Beta Bank' });
  await closeDetail('Beta Bank');
  // The detail view closes with an in-app Back; typing before it pops lets the pop reset the search.
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await backSettled(page);
  const search = page.getByLabel('Passwörter durchsuchen');
  await search.fill('beta');
  await expect(search).toHaveValue('beta');
  await expect(page.getByRole('listitem').filter({ hasText: 'Beta Bank' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Alpha Shop' })).toHaveCount(0);
});

test('Bitwarden CSV import adds entries; the export needs a confirmation', async ({ page }) => {
  await setUp(page);
  await (
    await openPageMenu(page)
  )
    .getByRole('menuitem', { name: 'Import, Export & Sicherheit' })
    .click();
  const tools = page.getByRole('dialog', { name: 'Import, Export & Sicherheit' });

  const csv = [
    'folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp',
    'Privat,,login,Importiertes Konto,,,0,https://example.org,bob,geheim-import-1,',
  ].join('\n');
  const chooser = page.waitForEvent('filechooser');
  await tools.getByRole('button', { name: 'CSV importieren' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'bitwarden.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText('1 importiert.')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listitem').filter({ hasText: 'Importiertes Konto' })).toBeVisible();

  await (
    await openPageMenu(page)
  )
    .getByRole('menuitem', { name: 'Import, Export & Sicherheit' })
    .click();
  const exportButton = page
    .getByRole('dialog', { name: 'Import, Export & Sicherheit' })
    .getByRole('button', { name: /Als Bitwarden-CSV exportieren/ });
  await expect(exportButton).toBeDisabled();
  await page.getByRole('switch', { name: /Ich verstehe/ }).click();
  await expect(exportButton).toBeEnabled();
});

test('the vault locks itself after the configured inactivity', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-09-29T10:00:00') });
  await setUp(page);
  await addEntry(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('listitem').filter({ hasText: SECRET_TITLE })).toBeVisible();

  await page.clock.fastForward(4 * 60_000); // default: 5 minutes
  await expect(page.getByRole('listitem').filter({ hasText: SECRET_TITLE })).toBeVisible();
  await page.clock.fastForward(2 * 60_000);
  await expect(page.getByLabel('Master-Passwort')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(SECRET_TITLE);
});

test('generate a password and save it as an account in one go', async ({ page }) => {
  await setUp(page);
  await (await openPageMenu(page)).getByRole('menuitem', { name: 'Neues Passwort' }).click();
  const generator = page.getByRole('dialog', { name: 'Neues Passwort' });
  const generated = (await generator.getByTestId('generated').textContent()) ?? '';
  expect(generated).toHaveLength(20);
  await generator.getByRole('button', { name: 'Als Account speichern' }).click();

  const form = page.getByRole('dialog', { name: 'Zugang eintragen' });
  await expect(form.getByLabel('Passwort', { exact: true })).toHaveValue(generated);
  await form.getByLabel('Name', { exact: true }).fill('Beispiel-Shop');
  await form.getByLabel('Benutzername').fill('alice@example.org');
  await form.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Zugang eintragen' })).toHaveCount(0);

  // Listed in the vault, and only ciphertext reached storage / the outbox.
  await expect(page.getByRole('button', { name: /Beispiel-Shop/ }).first()).toBeVisible();
  const stored = await storedText(page);
  expect(stored).not.toContain(generated);
  expect(stored).not.toContain('Beispiel-Shop');
});

test('the vault search key focuses the search, but only while unlocked', async ({ page }) => {
  await setUp(page);
  const search = page.getByLabel('Suchen', { exact: false }).first();
  await page.getByRole('button', { name: 'Zugang eintragen', exact: true }).focus(); // somewhere else
  await page.evaluate(() => window.dispatchEvent(new Event('tm-vault-search')));
  await expect(page).toHaveURL(/\/accounts\?find=\d+/);
  await expect(search).toBeFocused();

  await page.getByRole('button', { name: 'Sperren' }).click();
  await expect(page.getByRole('button', { name: 'Entsperren' })).toBeVisible();
  const before = page.url();
  await page.evaluate(() => window.dispatchEvent(new Event('tm-vault-search')));
  expect(page.url()).toBe(before);
  await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toHaveCount(0);
});

test('the anonymous persona is handed to the vault form: filled in, saved encrypted, nothing in the address', async ({
  page,
}) => {
  test.setTimeout(90_000); // the vault is created twice with Argon2id
  await setUp(page);

  // switch the tool on, invent a persona, hand it to the vault
  await page.goto('/tools');
  const card = page.getByTestId('tool-persona');
  await card.getByLabel('Anonyme Persona einschalten').click();
  await expect(card.getByLabel('Anonyme Persona einschalten')).toBeChecked();
  const sheet = await pickTool(page, 'Anonyme Persona');
  const fields = sheet.getByTestId('persona-fields');
  await expect(fields).toContainText('Passwort');
  await sheet.getByRole('button', { name: 'Im Tresor speichern' }).click();

  // The page load above locked the vault (the keys live in memory only): the entry waits behind the unlock.
  await page.getByLabel('Master-Passwort', { exact: true }).fill(MASTER);
  await page.getByRole('button', { name: 'Entsperren' }).click();

  // the vault page opens its normal form with the values filled in; only a flag was in the address
  const form = page.getByRole('dialog', { name: 'Zugang eintragen' });
  await expect(form).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/accounts$/);
  const title = await form.getByLabel('Name', { exact: true }).inputValue();
  const username = await form.getByLabel('Benutzername').inputValue();
  const password = await form.getByLabel('Passwort', { exact: true }).inputValue();
  expect(title).toMatch(/^Anonyme Persona: /);
  expect(username).toMatch(/^[a-z0-9._]{4,}$/);
  expect(password).toHaveLength(16);
  await expect(form.getByLabel('Notizen')).toContainText('Geburtsdatum: ');
  await form.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog', { name: 'Zugang eintragen' })).toHaveCount(0);
  await expect(page.getByText(title).first()).toBeVisible();

  // at rest: ciphertext only, and the hand-over is gone after a reload
  const stored = await storedText(page);
  expect(stored).not.toContain(password);
  expect(stored).not.toContain(username);
  expect(stored).not.toContain(title);
  await page.goto('/accounts?handoff=1');
  await page.getByLabel('Master-Passwort', { exact: true }).fill(MASTER);
  await page.getByRole('button', { name: 'Entsperren' }).click();
  await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('dialog', { name: 'Zugang eintragen' })).toHaveCount(0);
});

test('a forgotten master password: reset the vault with a double confirmation, then start a new one', async ({
  page,
  isMobile,
}) => {
  await setUp(page);
  await addEntry(page);
  // On the phone the detail opens as a dialog a moment after saving: an Escape before it opened would leave it open.
  if (isMobile) {
    const entryDialog = page.getByRole('dialog', { name: SECRET_TITLE });
    await expect(entryDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(entryDialog).toHaveCount(0);
  } else await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sperren' }).click();
  await expect(page.getByLabel('Master-Passwort')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(SECRET_TITLE);

  await page.getByRole('button', { name: 'Master-Passwort vergessen?' }).click();
  const dialog = page.getByRole('dialog', { name: 'Tresor zurücksetzen?' });
  await expect(dialog).toContainText('Dein Eintrag wird gelöscht');
  await dialog.getByRole('button', { name: 'Tresor löschen' }).click();
  await expect(dialog.getByTestId('confirm-again')).toBeVisible();
  // the second click is armed after a short pause: the button stays disabled until then (click waits for it)
  await dialog.getByRole('button', { name: 'Tresor löschen' }).click();

  // back at the setup: a new vault with a new password, the old entry is gone
  await expect(page.getByLabel('Master-Passwort wiederholen')).toBeVisible();
  const NEW_MASTER = 'Ganz-Anderes-Passwort-2';
  await page.getByLabel('Master-Passwort', { exact: true }).fill(NEW_MASTER);
  await page.getByLabel('Master-Passwort wiederholen').fill(NEW_MASTER);
  await page.getByRole('button', { name: 'Tresor erstellen' }).click();
  await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText('Noch keine Zugänge.')).toBeVisible();
  await expect(page.locator('body')).not.toContainText(SECRET_TITLE);
});
