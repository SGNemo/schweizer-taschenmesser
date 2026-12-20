import { expect, test } from '@playwright/test';
import { moduleSwitch, openNavArea } from '../helpers';
import { openEditor } from '../money-helpers';
import {
  addTask,
  connect,
  newDevice,
  openSettings,
  outboxCount,
  resetServer,
  SERVER,
  serverDump,
  submitConnect,
  TOKEN,
  syncNow,
} from './helpers';

test.beforeEach(async ({ request }) => {
  await resetServer(request);
});

test.describe('two devices', () => {
  test('a task created on one device appears on the other; edits and deletes follow', async ({
    browser,
  }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);

    await addTask(a.page, 'Milch kaufen');
    await connect(a.page);
    await expect(a.page.getByTestId('sync-badge')).toHaveAttribute('data-phase', 'idle');

    await connect(b.page);
    await b.page.goto('/todos?list=inbox');
    const onB = b.page.getByRole('checkbox', { name: 'Milch kaufen' });
    await expect(onB).toBeVisible();
    await expect(onB).not.toBeChecked();

    // B completes it, A receives the change
    await onB.click();
    await expect(onB).toBeChecked();
    await syncNow(b.page);
    await syncNow(a.page);
    await a.page.goto('/todos?list=inbox');
    await expect(a.page.getByRole('checkbox', { name: 'Milch kaufen' })).toBeChecked();

    // A deletes it, B no longer shows it
    await openEditor(a.page, a.page.getByRole('button', { name: /Milch kaufen/ }));
    await a.page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();
    await expect(a.page.getByRole('dialog')).toHaveCount(0);
    await syncNow(a.page);
    await syncNow(b.page);
    await b.page.goto('/todos');
    await expect(b.page.getByText('Nichts zu tun – gut so.')).toBeVisible();

    await a.context.close();
    await b.context.close();
  });

  test('offline edits of different fields on both devices merge', async ({ browser }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'Brot');
    await connect(a.page);
    await connect(b.page);
    await b.page.goto('/todos?list=inbox');
    await expect(b.page.getByRole('checkbox', { name: 'Brot' })).toBeVisible();

    // B goes offline and ticks the task; A renames it meanwhile.
    await b.context.setOffline(true);
    await b.page.getByRole('checkbox', { name: 'Brot' }).click();
    await expect(b.page.getByRole('checkbox', { name: 'Brot' })).toBeChecked();

    await a.page.goto('/todos?list=inbox');
    await openEditor(a.page, a.page.getByRole('button', { name: /Brot/ }));
    await a.page.getByRole('dialog').getByLabel('Titel').fill('Vollkornbrot');
    await a.page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(a.page.getByRole('dialog')).toHaveCount(0);
    await syncNow(a.page);

    // B is still offline: the badge shows the problem and the change stays queued
    // (client-side navigation: a page load would fail while the browser is offline)
    await b.page.getByRole('link', { name: 'Einstellungen' }).click();
    await b.page
      .getByRole('navigation', { name: 'Einstellungs-Kategorien' })
      .getByRole('link', { name: 'Sync & Backup' })
      .click();
    await b.page.getByRole('button', { name: 'Jetzt synchronisieren' }).click();
    await expect(b.page.getByTestId('sync-status')).toContainText('Fehler');
    await expect(b.page.getByRole('alert')).toHaveText('Server nicht erreichbar.');
    await expect(b.page.getByTestId('sync-badge')).toHaveAttribute('data-phase', 'error');
    expect(await outboxCount(b.page)).toBeGreaterThan(0);

    await b.context.setOffline(false);
    await syncNow(b.page);
    await syncNow(a.page);

    for (const d of [a, b]) {
      await d.page.goto('/todos?list=inbox');
      await expect(d.page.getByRole('checkbox', { name: 'Vollkornbrot' })).toBeChecked();
    }
    await a.context.close();
    await b.context.close();
  });

  test('module activation is synced too', async ({ browser }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await connect(a.page);
    await connect(b.page);

    await a.page.goto('/library');
    const card = a.page.getByTestId('module-example');
    await moduleSwitch(card).click();
    await expect(card.getByRole('switch', { checked: true })).toBeVisible();
    await syncNow(a.page);
    await syncNow(b.page);

    await b.page.goto('/library');
    await expect(
      b.page.getByTestId('module-example').getByRole('switch', { checked: true }),
    ).toBeVisible();
    // F06: the sidebar folds every area but the current page's; open "Wissen" by hand.
    await openNavArea(b.page, 'Wissen');
    await expect(
      b.page
        .getByRole('navigation', { name: 'Hauptnavigation' })
        .getByRole('link', { name: 'Beispiel' }),
    ).toBeVisible();
    await a.context.close();
    await b.context.close();
  });

  test('a paid invoice books its expense on the other device as well', async ({ browser }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await connect(a.page);
    await connect(b.page);

    await a.page.goto('/invoices?new=1');
    const dialog = a.page.getByRole('dialog');
    await dialog.getByLabel('Empfänger', { exact: true }).fill('Stadtwerke');
    await dialog.getByLabel('Betrag').fill('89,90');
    await dialog.getByLabel('Fällig am').fill('2030-01-05');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(a.page.getByRole('dialog')).toHaveCount(0);
    await a.page.getByRole('button', { name: 'Als bezahlt markieren' }).click();
    await expect(a.page.getByText('Als bezahlt markiert.')).toBeVisible();
    // Finance's module service books the expense on A; invoice and booking then travel to B.
    await syncNow(a.page);
    await syncNow(b.page);

    await b.page.goto('/invoices');
    await b.page.getByRole('button', { name: 'Bezahlt', exact: true }).click();
    await expect(b.page.getByRole('button', { name: /Stadtwerke/ })).toBeVisible();
    await b.page.goto('/finance?tab=transactions');
    const booking = b.page.getByRole('listitem').filter({ hasText: /^Stadtwerke/ });
    await expect(booking).toContainText(/−89,90\s€/);
    // Only one booking, even though both devices ran the finance service for the event.
    await expect(booking).toHaveCount(1);
    await a.context.close();
    await b.context.close();
  });
});

test.describe('connecting', () => {
  test('shows clear errors for a wrong token and an unreachable server', async ({ browser }) => {
    const { page, context } = await newDevice(browser);
    await submitConnect(page, { token: 'definitely-wrong-token' });
    await expect(page.getByTestId('sync-failure')).toHaveText('Das Token wurde abgelehnt.');
    await submitConnect(page, { url: 'http://127.0.0.1:9' });
    await expect(page.getByTestId('sync-failure')).toContainText('Server nicht erreichbar');
    await submitConnect(page, { url: 'ftp://server' });
    await expect(page.getByTestId('sync-failure')).toContainText('gültige Adresse');
    await expect(page.getByTestId('sync-badge')).toHaveCount(0);
    await context.close();
  });

  test('disconnecting keeps the local data and can be undone by connecting again', async ({
    browser,
  }) => {
    const { page, context } = await newDevice(browser);
    await addTask(page, 'bleibt lokal');
    await connect(page);
    await page.getByRole('button', { name: 'Trennen' }).click();
    await expect(page.getByLabel('Server-Adresse', { exact: true })).toBeVisible();
    await expect(page.getByTestId('sync-badge')).toHaveCount(0);
    await page.goto('/todos');
    await expect(page.getByRole('checkbox', { name: 'bleibt lokal' })).toBeVisible();
    await connect(page);
    expect((await serverDump(context.request)).ops.length).toBeGreaterThan(0);
    await context.close();
  });

  test('the connection survives a reload and syncs by itself after local changes', async ({
    browser,
    request,
  }) => {
    const { page, context } = await newDevice(browser);
    await connect(page);
    // The server token is never plain text in IndexedDB: the record keeps '', the encrypted secret
    // store holds it.
    const recordToken = await page.evaluate(
      () =>
        new Promise<unknown>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const db = open.result;
            const req = db.transaction('_secrets').objectStore('_secrets').get('syncConfig');
            req.onsuccess = () => {
              db.close();
              resolve((req.result as { value?: { token?: unknown } } | undefined)?.value?.token);
            };
            req.onerror = () => reject(req.error);
          };
        }),
    );
    expect(recordToken).toBe('');
    await page.reload();
    await expect(page.getByTestId('sync-status')).toContainText('Verbunden mit 127.0.0.1:8787');
    await addTask(page, 'automatisch');
    // No manual sync: the debounced auto-sync pushes it.
    await expect.poll(() => outboxCount(page), { timeout: 15_000 }).toBe(0);
    expect((await serverDump(request)).ops.length).toBeGreaterThan(0);
    await context.close();
  });
});

test.describe('end-to-end encryption', () => {
  test('the server sees only ciphertext; other devices need the right passphrase', async ({
    browser,
    request,
  }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'Geheime Steuernummer 12345');
    await connect(a.page, { encrypt: true, passphrase: 'ein langer geheimer Satz' });
    await expect(a.page.getByTestId('sync-status')).toContainText('Verschlüsselt');

    const { text, ops } = await serverDump(request);
    expect(ops.length).toBeGreaterThan(3);
    expect(text).not.toMatch(/Geheime|Steuernummer|12345/);
    // New vaults are `v: 3` (the server knows enc-v2): every value is bound to its stamp.
    expect(ops.every((o) => typeof o.value === 'string' && o.value.startsWith('enc:v2:'))).toBe(
      true,
    );

    // Device B: no passphrase → asked for it; wrong → rejected; right → data arrives
    await submitConnect(b.page);
    await expect(b.page.getByTestId('sync-failure')).toContainText('verschlüsselt');
    await b.page.getByLabel('Passwortsatz').fill('falsche passphrase');
    await b.page.getByRole('button', { name: 'Verbinden', exact: true }).click();
    await expect(b.page.getByTestId('sync-failure')).toHaveText('Falscher Passwortsatz.');
    await b.page.getByLabel('Passwortsatz').fill('ein langer geheimer Satz');
    await b.page.getByRole('button', { name: 'Verbinden', exact: true }).click();
    await expect(b.page.getByTestId('sync-status')).toContainText('Synchronisiert');
    await b.page.goto('/todos');
    await expect(
      b.page.getByRole('checkbox', { name: 'Geheime Steuernummer 12345' }),
    ).toBeVisible();

    // The key survives a reload (stored as a non-extractable key, not as the passphrase)
    await b.page.reload();
    await addTask(b.page, 'Nach dem Reload');
    await syncNow(b.page);
    await syncNow(a.page);
    await a.page.goto('/todos');
    await expect(a.page.getByRole('checkbox', { name: 'Nach dem Reload' })).toBeVisible();
    expect((await serverDump(request)).text).not.toMatch(/Nach dem Reload/);
    await a.context.close();
    await b.context.close();
  });

  test('a device without the passphrase and with a clock far behind uploads no plain data', async ({
    browser,
    request,
  }) => {
    // Connected before the server was reset and encrypted; its clock stands weeks in the past, so
    // every op of the other devices lies beyond the drift bound for it.
    const old = await newDevice(browser);
    await old.page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
    await addTask(old.page, 'Altlast im Klartext');
    await connect(old.page);

    await resetServer(request);
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'Geheime Steuernummer 12345');
    await connect(a.page, { encrypt: true, passphrase: 'ein langer geheimer Satz' });
    await connect(b.page, { passphrase: 'ein langer geheimer Satz' });

    // The old device's next round (the same path as its one-minute interval)
    const pulled = old.page.waitForResponse((r) => r.url().includes('/v1/pull') && r.ok());
    await old.page.evaluate(() => window.dispatchEvent(new Event('online')));
    await pulled;
    await openSettings(old.page);
    await expect(old.page.getByRole('alert')).toContainText('verschlüsselt');
    const { text, ops } = await serverDump(request);
    expect(text).not.toMatch(/Altlast/);
    expect(ops.every((o) => typeof o.value === 'string' && o.value.startsWith('enc:v2:'))).toBe(
      true,
    );

    // … and the encrypted devices keep syncing.
    await addTask(b.page, 'Danach');
    await syncNow(b.page);
    await syncNow(a.page);
    await a.page.goto('/todos');
    await expect(a.page.getByRole('checkbox', { name: 'Danach' })).toBeVisible();
    await old.context.close();
    await a.context.close();
    await b.context.close();
  });

  test('a device without the passphrase syncing right after the vault was created uploads nothing', async ({
    browser,
    request,
  }) => {
    const old = await newDevice(browser);
    await connect(old.page);
    // Connecting already uploads the device's own version row (`_settings/device.<id>`): empty the
    // server again, or encryption is refused there as `server-has-plain-data`.
    await resetServer(request);

    // B turns encryption on; its first encrypted push is held back, so the server has a vault
    // and no data yet: the page the keyless device pulls is empty.
    const b = await newDevice(browser);
    await addTask(b.page, 'Geheime Steuernummer 12345');
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await b.page.route('**/v1/push', async (route) => {
      await held;
      await route.continue();
    });
    await submitConnect(b.page, { encrypt: true, passphrase: 'ein langer geheimer Satz' });
    await expect
      .poll(async () => {
        const res = await request.get(`${SERVER}/v1/vault`, {
          headers: { authorization: `Bearer ${TOKEN}` },
        });
        return ((await res.json()) as { vault: unknown }).vault !== null;
      })
      .toBe(true);

    await addTask(old.page, 'Klartext im Fenster');
    await openSettings(old.page);
    await old.page.getByRole('button', { name: 'Jetzt synchronisieren' }).click();
    await expect(old.page.getByTestId('sync-status')).toContainText('verschlüsselt');
    expect((await serverDump(request)).ops).toEqual([]);

    release();
    await expect.poll(async () => (await serverDump(request)).ops.length).toBeGreaterThan(0);
    await b.page.unroute('**/v1/push');
    const { text, ops } = await serverDump(request);
    expect(text).not.toContain('Klartext im Fenster');
    expect(ops.every((o) => typeof o.value === 'string' && o.value.startsWith('enc:v2:'))).toBe(
      true,
    );

    // With the passphrase the record of the old device reaches B (no plain value in its way).
    await old.page.getByRole('button', { name: 'Trennen' }).click();
    await connect(old.page, { passphrase: 'ein langer geheimer Satz' });
    await syncNow(old.page);
    await syncNow(b.page);
    await b.page.goto('/todos');
    await expect(b.page.getByRole('checkbox', { name: 'Klartext im Fenster' })).toBeVisible();
    await old.context.close();
    await b.context.close();
  });

  test('a server with only a plain device version row still takes encryption', async ({
    browser,
    request,
  }) => {
    // Connecting uploads the device's own version row (`_settings/device.<id>`) and nothing else.
    const plain = await newDevice(browser);
    await connect(plain.page);
    expect((await serverDump(request)).ops.length).toBeGreaterThan(0);

    const b = await newDevice(browser);
    await connect(b.page, { encrypt: true, passphrase: 'ein langer geheimer Satz' });
    await expect(b.page.getByTestId('sync-status')).toContainText('Verschlüsselt');
    await plain.context.close();
    await b.context.close();
  });

  test('a passphrase must be long enough', async ({ browser }) => {
    const { page, context } = await newDevice(browser);
    await submitConnect(page, { encrypt: true, passphrase: 'kurz' });
    await expect(page.getByTestId('sync-failure')).toContainText('mindestens 12 Zeichen');
    await context.close();
  });

  test('encryption on a server that already holds plain data needs an explicit reset', async ({
    browser,
    request,
  }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'lag unverschlüsselt');
    await connect(a.page);
    expect((await serverDump(request)).text).toContain('lag unverschlüsselt');

    await addTask(b.page, 'Neuer Start');
    await submitConnect(b.page, { encrypt: true, passphrase: 'ein langer geheimer Satz' });
    await expect(b.page.getByTestId('sync-failure')).toContainText(
      'bereits unverschlüsselte Daten',
    );
    await b.page
      .getByRole('button', { name: 'Server zurücksetzen und verschlüsselt neu aufbauen' })
      .click();
    await b.page.getByRole('dialog').getByRole('button', { name: 'Zurücksetzen' }).click();
    await expect(b.page.getByTestId('sync-status')).toContainText('Verschlüsselt');
    // "Verschlüsselt" shows as soon as the first round starts; go on only when it has pushed. Before
    // that the server is still empty: the dump below would prove nothing, and A's sync further down
    // would see no ciphertext and upload its plain data.
    await expect(b.page.getByTestId('sync-status')).toContainText('Synchronisiert');

    const { text, ops } = await serverDump(request);
    expect(ops.length).toBeGreaterThan(0);
    expect(text).not.toContain('lag unverschlüsselt');
    expect(text).not.toContain('Neuer Start');
    expect(ops.every((o) => typeof o.value === 'string' && o.value.startsWith('enc:v2:'))).toBe(
      true,
    );

    // Device A notices the new (encrypted) server and asks to be reconnected with the passphrase
    await openSettings(a.page);
    await a.page.getByRole('button', { name: 'Jetzt synchronisieren' }).click();
    await expect(a.page.getByTestId('sync-status')).toContainText('verschlüsselt');
    await a.page.getByRole('button', { name: 'Trennen' }).click();
    await connect(a.page, { passphrase: 'ein langer geheimer Satz' });
    await a.page.goto('/todos');
    await expect(a.page.getByRole('checkbox', { name: 'Neuer Start' })).toBeVisible();
    await expect(a.page.getByRole('checkbox', { name: 'lag unverschlüsselt' })).toBeVisible();
    // ...and B receives what A still had.
    await syncNow(a.page);
    await syncNow(b.page);
    await b.page.goto('/todos');
    await expect(b.page.getByRole('checkbox', { name: 'lag unverschlüsselt' })).toBeVisible();
    await a.context.close();
    await b.context.close();
  });
});

test.describe('password vault', () => {
  const MASTER = 'Mein-Master-Passwort-1';
  const TITLE = 'Sync-Konto-Geheim';
  const PASSWORD = 'sync-passwort-geheim-99';

  test('a second device unlocks the same vault with the master password; the server only sees ciphertext', async ({
    browser,
    request,
  }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);

    // A: enable, set up, add an entry
    await a.page.goto('/library');
    const card = a.page.getByTestId('module-accounts');
    await moduleSwitch(card).click();
    await expect(card.getByRole('switch', { checked: true })).toBeVisible();
    await a.page.goto('/accounts');
    await a.page.getByLabel('Master-Passwort', { exact: true }).fill(MASTER);
    await a.page.getByLabel('Master-Passwort wiederholen').fill(MASTER);
    await a.page.getByRole('button', { name: 'Tresor erstellen' }).click();
    await expect(a.page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible(
      {
        timeout: 20_000,
      },
    );
    await a.page.getByRole('button', { name: 'Zugang eintragen', exact: true }).click();
    const form = a.page.getByRole('dialog', { name: 'Zugang eintragen' });
    await form.getByLabel('Name', { exact: true }).fill(TITLE);
    await form.getByLabel('Passwort', { exact: true }).fill(PASSWORD);
    await form.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(a.page.getByRole('dialog', { name: 'Zugang eintragen' })).toHaveCount(0);
    await expect.poll(() => outboxCount(a.page)).toBeGreaterThan(0);

    await connect(a.page);
    await syncNow(a.page);

    // The server holds ciphertext (and the vault header), never a title, password or the master password.
    const { text } = await serverDump(request);
    expect(text).toContain('accounts_entry');
    for (const secret of [TITLE, PASSWORD, MASTER]) expect(text, secret).not.toContain(secret);

    // B: sync, then unlock the very same vault – no second setup is offered
    await connect(b.page);
    await b.page.goto('/accounts');
    await expect(b.page.getByRole('button', { name: 'Tresor erstellen' })).toHaveCount(0);
    await b.page.getByLabel('Master-Passwort').fill(MASTER);
    await b.page.getByRole('button', { name: 'Entsperren' }).click();
    await expect(b.page.getByRole('listitem').filter({ hasText: TITLE })).toBeVisible({
      timeout: 20_000,
    });

    await a.context.close();
    await b.context.close();
  });
});

test.describe('web push API of the real server', () => {
  const headers = { authorization: `Bearer ${TOKEN}` };
  // A public address literal: the server checks push endpoints against its block list and would
  // refuse a name that does not resolve (`.test` never does). Nothing is ever sent to it here.
  const endpoint = 'https://93.184.216.34/send/e2e';

  test('key, subscription and schedule endpoints work and are protected', async ({ request }) => {
    expect((await request.get(`${SERVER}/v1/push/key`)).status()).toBe(401);
    const { publicKey } = (await (
      await request.get(`${SERVER}/v1/push/key`, { headers })
    ).json()) as {
      publicKey: string;
    };
    expect(publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/);

    const sub = await request.put(`${SERVER}/v1/push/subscription`, {
      headers,
      data: { endpoint, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } },
    });
    expect(sub.ok()).toBe(true);
    const schedule = await request.put(`${SERVER}/v1/push/schedule`, {
      headers,
      data: {
        endpoint,
        items: [{ key: 'k', at: Date.now() + 3600_000, payload: '{"title":"x"}' }],
      },
    });
    expect(await schedule.json()).toEqual({ stored: 1 });
    expect(
      (await request.post(`${SERVER}/v1/push/unsubscribe`, { headers, data: { endpoint } })).ok(),
    ).toBe(true);
  });
});

test.describe('devices and conflicts', () => {
  test('a device can be locked from another one and is then refused', async ({ browser }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await connect(a.page, { deviceName: 'Laptop' });
    await connect(b.page, { deviceName: 'Handy' });

    await syncNow(a.page); // the list is refreshed after every sync
    const devices = a.page.getByTestId('sync-devices');
    await expect(devices).toContainText('Laptop');
    await expect(devices).toContainText('Handy');
    await expect(devices).toContainText('dieses Gerät');

    const phone = devices.locator('[data-testid^="device-"]', { hasText: 'Handy' });
    await phone.getByRole('button', { name: 'Sperren' }).click();
    await a.page
      .getByRole('dialog', { name: /„Handy“ sperren\?/ })
      .getByRole('button', { name: 'Sperren' })
      .click();
    await expect(phone).toContainText('Gesperrt am');

    await openSettings(b.page);
    await b.page.getByRole('button', { name: 'Jetzt synchronisieren' }).click();
    await expect(b.page.getByTestId('sync-status')).toContainText('Fehler');
    await expect(b.page.getByRole('alert')).toContainText('gesperrt');

    // The lock can be undone with the server token; the phone then syncs again as before.
    await phone.getByRole('button', { name: 'Wieder zulassen' }).click();
    const restore = a.page.getByRole('dialog', { name: /„Handy“ wieder zulassen\?/ });
    await restore.getByLabel('Server-Token').fill('not-the-server-token');
    await restore.getByRole('button', { name: 'Wieder zulassen' }).click();
    await expect(restore.getByRole('alert')).toContainText('nicht das Server-Token');
    await restore.getByLabel('Server-Token').fill(TOKEN);
    await restore.getByRole('button', { name: 'Wieder zulassen' }).click();
    await expect(restore).toBeHidden();
    await expect(phone).not.toContainText('Gesperrt am');
    await b.page.getByRole('button', { name: 'Jetzt synchronisieren' }).click();
    await expect(b.page.getByTestId('sync-status')).not.toContainText('Fehler');

    await a.context.close();
    await b.context.close();
  });

  test('a conflict shows the overwritten value and can restore it', async ({ browser }) => {
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'Konfliktaufgabe');
    await connect(a.page);
    await connect(b.page);
    await b.page.goto('/todos?list=inbox');
    await expect(b.page.getByRole('checkbox', { name: 'Konfliktaufgabe' })).toBeVisible();

    // B renames it while offline, A renames it later and syncs first
    await b.context.setOffline(true);
    await openEditor(b.page, b.page.getByRole('button', { name: /Konfliktaufgabe/ }));
    await b.page.getByRole('dialog').getByLabel('Titel').fill('Titel von B');
    await b.page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(b.page.getByRole('dialog')).toHaveCount(0);

    await a.page.goto('/todos?list=inbox');
    await openEditor(a.page, a.page.getByRole('button', { name: /Konfliktaufgabe/ }));
    await a.page.getByRole('dialog').getByLabel('Titel').fill('Titel von A');
    await a.page
      .getByRole('dialog')
      .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
      .click();
    await expect(a.page.getByRole('dialog')).toHaveCount(0);
    await syncNow(a.page);

    await b.context.setOffline(false);
    await syncNow(b.page);
    await b.page.goto('/todos?list=inbox');
    await expect(b.page.getByRole('checkbox', { name: 'Titel von A' })).toBeVisible();

    await openSettings(b.page);
    const row = b.page.getByTestId('conflict-row');
    await expect(row).toHaveCount(1);
    await expect(row).toContainText('Überschrieben: Titel von B');
    await expect(row).toContainText('Jetzt gilt: Titel von A');
    await row.getByRole('button', { name: 'Wiederherstellen' }).click();
    await expect(b.page.getByTestId('conflict-row')).toHaveCount(0);

    await b.page.goto('/todos?list=inbox');
    await expect(b.page.getByRole('checkbox', { name: 'Titel von B' })).toBeVisible();
    await syncNow(b.page);
    await syncNow(a.page);
    await a.page.goto('/todos?list=inbox');
    await expect(a.page.getByRole('checkbox', { name: 'Titel von B' })).toBeVisible();

    await a.context.close();
    await b.context.close();
  });
});

test.describe('renewing the encryption', () => {
  test('a v: 2 vault becomes v: 3 with the same passphrase; the other device follows', async ({
    browser,
    request,
  }) => {
    const auth = { authorization: `Bearer ${TOKEN}` };
    const passphrase = 'ein langer geheimer Satz';
    const a = await newDevice(browser);
    const b = await newDevice(browser);
    await addTask(a.page, 'Vor dem Erneuern');
    await connect(a.page, { encrypt: true, passphrase });
    // Stand in for a vault made before enc:v2: the same vault again, as `v: 2`, on an empty server.
    const { vault } = (await (
      await request.get(`${SERVER}/v1/vault`, { headers: auth })
    ).json()) as {
      vault: Record<string, unknown>;
    };
    const old = await request.post(`${SERVER}/v1/reset`, {
      headers: auth,
      data: { confirm: 'RESET', vault: { ...vault, v: 2 } },
    });
    expect(old.ok()).toBe(true);
    await a.page.getByRole('button', { name: 'Trennen', exact: true }).click();
    await connect(a.page, { encrypt: true, passphrase });
    await connect(b.page, { encrypt: true, passphrase });
    await addTask(b.page, 'Von B');
    await syncNow(b.page);
    let ops = (await serverDump(request)).ops;
    expect(ops.every((o) => String(o.value).startsWith('enc:v1:'))).toBe(true);

    await openSettings(a.page);
    const renew = a.page.getByTestId('sync-renew');
    await renew.getByRole('button', { name: 'Verschlüsselung erneuern' }).click();
    const dialog = a.page.getByRole('dialog', { name: 'Verschlüsselung erneuern?' });
    await dialog.getByLabel('Server-Token').fill(TOKEN);
    await dialog.getByRole('button', { name: 'Erneuern', exact: true }).click();
    await expect(a.page.getByText('Verschlüsselung erneuert.')).toBeVisible();
    await expect(renew).toBeHidden();
    await expect(a.page.getByTestId('sync-status')).toContainText('Synchronisiert');

    const now = (await (await request.get(`${SERVER}/v1/vault`, { headers: auth })).json()) as {
      vault: Record<string, unknown>;
    };
    expect(now.vault).toEqual({ ...vault, v: 3 });
    ops = (await serverDump(request)).ops;
    expect(ops.length).toBeGreaterThan(3);
    expect(ops.every((o) => String(o.value).startsWith('enc:v2:'))).toBe(true);
    // a had pulled b's task before the server was emptied
    await a.page.goto('/todos');
    await expect(a.page.getByRole('checkbox', { name: 'Von B' })).toBeVisible();

    // b keeps its connection: no passphrase, no reconnect
    await addTask(b.page, 'Danach von B');
    await syncNow(b.page);
    await b.page.goto('/todos');
    await expect(b.page.getByRole('checkbox', { name: 'Vor dem Erneuern' })).toBeVisible();
    expect(
      (await serverDump(request)).ops.every((o) => String(o.value).startsWith('enc:v2:')),
    ).toBe(true);
    await syncNow(a.page);
    await a.page.goto('/todos');
    await expect(a.page.getByRole('checkbox', { name: 'Danach von B' })).toBeVisible();
    await a.context.close();
    await b.context.close();
  });
});
