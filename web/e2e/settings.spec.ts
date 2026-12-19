import { expect, test, type Page } from '@playwright/test';
import { enable, openFoldedGroup, ready, openAppearanceGroup } from './helpers';
import { settingsSearch } from './settingsSearch';

const isPhone = (info: { project: { name: string } }) => info.project.name === 'pixel-7';
const categoryNav = (page: Page) =>
  page.getByRole('navigation', { name: 'Einstellungs-Kategorien' });

// @desktop: master-detail layout is desktop only
test(
  'desktop: /settings is the overview; the list navigates and Back works',
  { tag: '@desktop' },
  async ({ page }) => {
    await ready(page, '/settings');
    await expect(page).toHaveURL(/\/settings$/);
    const nav = categoryNav(page);
    await expect(nav.getByRole('link', { name: 'Überblick' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    // Identity v3: six status tiles in the head, three cards below (the eight cards of before, plus Backup).
    await expect(page.getByTestId('settings-status').getByRole('link')).toHaveCount(6);
    await expect(page.getByTestId('settings-overview').getByRole('link')).toHaveCount(3);
    await nav.getByRole('link', { name: 'Allgemein' }).click();
    await expect(page).toHaveURL(/\/settings\/general$/);
    await expect(nav.getByRole('link', { name: 'Allgemein' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await nav.getByRole('link', { name: 'Sync & Backup' }).click();
    await expect(page).toHaveURL(/\/settings\/sync$/);
    await expect(page.getByRole('heading', { name: 'Synchronisation' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Sync & Backup' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await page.goBack();
    await expect(page).toHaveURL(/\/settings\/general$/);
    // The developer category does not exist in a stable build.
    await expect(nav.getByRole('link', { name: 'Entwickler' })).toHaveCount(0);
  },
);

test('an overview card jumps into its category; the category shows a breadcrumb and sub-groups', async ({
  page,
}, info) => {
  await ready(page, '/settings');
  await page.getByTestId('overview-sync').click();
  await expect(page).toHaveURL(/\/settings\/sync$/);
  if (isPhone(info)) return;
  await expect(
    page.getByTestId('settings-breadcrumb').getByRole('link', { name: 'Einstellungen' }),
  ).toBeVisible();
  // Two levels: the open category lists its groups under its link.
  await categoryNav(page).getByRole('link', { name: 'Allgemein' }).click();
  await expect(page.getByTestId('subnav-allgemein')).toBeVisible();
  await page.getByTestId('subnav-allgemein').getByRole('link', { name: 'Eingabe' }).click();
  await expect(page).toHaveURL(/\/settings\/general#shortcuts$/);
});

test('module settings are a page per module with the same blocks; the old anchor arrives there', async ({
  page,
}) => {
  await ready(page, '/settings/modules');
  const link = page.locator('[data-testid^="module-link-"]').first();
  await expect(link).toBeVisible();
  const testId = (await link.getAttribute('data-testid'))!;
  const id = testId.replace('module-link-', '');
  await link.click();
  await expect(page).toHaveURL(new RegExp(`/settings/modules/${id}(#module-${id})?$`));
  await expect(page.getByTestId('module-settings-head')).toHaveAttribute('data-hue', /.+/);
  await page.goto(`/settings/modules#module-${id}`);
  await expect(page).toHaveURL(new RegExp(`/settings/modules/${id}#module-${id}$`));
});

// @phone: category list is the phone layout
test(
  'phone: the categories are the first level, the back link returns to the list',
  { tag: '@phone' },
  async ({ page }) => {
    await ready(page, '/settings');
    await expect(page).toHaveURL(/\/settings$/);
    const list = categoryNav(page);
    await expect(list.getByRole('link', { name: /Darstellung/ })).toContainText('Farbschema');
    await list.getByRole('link', { name: /Darstellung/ }).click();
    await expect(page).toHaveURL(/\/settings\/appearance$/);
    await openAppearanceGroup(page, 'theme');
    await expect(page.getByRole('group', { name: 'Farbschema' })).toBeVisible();
    // The way back is the button beside the title (a chevron, named for where it leads).
    await page.getByRole('link', { name: 'Zurück: Einstellungen', exact: true }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/settings\/appearance$/);
  },
);

test('search finds a setting by its description, jumps there and highlights it', async ({
  page,
}) => {
  await ready(page, '/settings');
  await (await settingsSearch(page)).fill('Tastenkürzel');
  // "Tastenkürzel" is also a section of its own (Allgemein); the hit under Schnellerfassung is the hotkey.
  const hit = page
    .getByRole('link', { name: /Tastenkürzel/ })
    .filter({ hasText: 'Schnellerfassung' })
    .first();
  await expect(hit).toContainText('Schnellerfassung');
  await hit.click();
  await expect(page).toHaveURL(/\/settings\/quick-capture#quickcapture--hotkey$/);
  // The browser has no hotkey row (Windows app only): the link lands on the page's first group.
  await expect(page.getByRole('heading', { name: 'Ziel', level: 2 })).toBeVisible();
  await expect(page.locator('section[aria-labelledby="quickcapture"]')).toHaveAttribute(
    'data-highlight',
    'true',
  );
});

test('a deep link scrolls to its section; old #anchors still arrive', async ({ page }) => {
  await ready(page, '/settings/sync#backup');
  await expect(page.locator('section[aria-labelledby="backup"]')).toHaveAttribute(
    'data-highlight',
    'true',
  );
  await page.goto('/settings#ai');
  await expect(page).toHaveURL(/\/settings\/ai#ai$/);
  await expect(page.getByRole('heading', { name: 'KI-Assistent' })).toBeVisible();
  // Old German addresses (bookmarks) redirect and keep the section.
  await page.goto('/settings/benachrichtigungen#notifications');
  await expect(page).toHaveURL(/\/settings\/notifications#notifications$/);
  await expect(page.getByTestId('notification-status')).toBeVisible();
  await page.goto('/settings/module/finance');
  await expect(page).toHaveURL(/\/settings\/modules\/finance$/);
});

test('a link from another page lands in the right category', async ({ page }) => {
  await ready(page, '/calendar?tab=reminders');
  await page.getByRole('link', { name: 'Benachrichtigungen aktivieren' }).click();
  await expect(page).toHaveURL(/\/settings\/notifications#notifications$/);
  await expect(page.getByTestId('notification-status')).toBeVisible();
});

// @desktop: palette keyboard flow is a desktop feature
test('the command palette reaches a single setting', { tag: '@desktop' }, async ({ page }) => {
  await ready(page, '/');
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('Einstellung: Tastenkürzel');
  await page
    .getByRole('option', { name: /^Tastenkürzel.*Schnellerfassung/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/settings\/quick-capture#quickcapture--hotkey$/);
});

test('module settings are reachable; the vault settings sit under Sicherheit', async ({ page }) => {
  await ready(page, '/settings/modules');
  await page.getByTestId('module-link-todos').click();
  await expect(page).toHaveURL(/\/settings\/modules\/todos#module-todos$/);
  await expect(
    page
      .getByTestId('module-settings-todos')
      .getByRole('switch', { name: 'Erledigte Aufgaben anzeigen' }),
  ).toBeVisible();
  await enable(page, 'accounts');
  await ready(page, '/settings/security');
  await openFoldedGroup(page, 'module-accounts', 'fields');
  await expect(page.getByRole('group', { name: 'Tresor sperren nach Inaktivität' })).toBeVisible();
  await ready(page, '/settings/modules');
  await expect(page.getByTestId('module-link-accounts')).toHaveCount(0);
});

test('Über Nemo shows the version and the facts of this installation', async ({ page }) => {
  await ready(page, '/settings/about');
  await expect(page.getByTestId('about-version')).toHaveText(/\d+\.\d+\.\d+/);
  await expect(page.getByText('Plattform', { exact: true })).toBeVisible();
  await expect(page.getByText('MIT-Lizenz', { exact: true })).toBeVisible();
  await page.getByText(/Web-Bibliotheken/).click();
  await expect(page.getByText(/^react \d/)).toBeVisible();
});

test('the diagnostics file is shown in full before anything is saved', async ({ page }) => {
  await ready(page, '/settings/about');
  await page.getByRole('button', { name: 'Diagnose exportieren' }).click();
  const preview = page.getByTestId('diagnostics-preview');
  await expect(preview).toContainText('## Migrations');
  await expect(preview).toContainText('Record counts (numbers only, no contents)');
  await expect(preview).not.toContainText('http');
  await expect(page.getByRole('button', { name: 'Speichern' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Fehler melden' }).first()).toBeVisible();
});

test('the danger zone asks twice, then wipes this device', async ({ page }) => {
  await ready(page, '/todos?list=inbox');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  await page.getByRole('dialog').getByLabel('Titel').fill('Erfundene Aufgabe');
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
    .click();
  await expect(page.getByRole('checkbox', { name: 'Erfundene Aufgabe' })).toBeVisible();

  await ready(page, '/settings/about');
  await page.getByRole('button', { name: 'Alle Daten auf diesem Gerät löschen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Alle Daten auf diesem Gerät löschen?' });
  const confirm = dialog.getByRole('button', { name: 'Endgültig löschen' });
  // Nothing to type; the first click only asks once more.
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await confirm.click();
  await expect(dialog.getByTestId('confirm-again')).toContainText('Bist du sicher?');
  // "Zurück" changes nothing; the second "yes" is off for a moment (no double-click wipe).
  await dialog.getByRole('button', { name: 'Zurück' }).click();
  await expect(dialog.getByTestId('confirm-again')).toHaveCount(0);
  await confirm.click();
  await expect(confirm).toBeDisabled();
  await expect(confirm).toBeEnabled();
  // The page reloads once the database is gone.
  await Promise.all([page.waitForEvent('load'), confirm.click()]);
  await expect(page.locator('main h1')).toBeVisible();
  await ready(page, '/todos?list=inbox');
  await expect(page.getByRole('checkbox', { name: 'Erfundene Aufgabe' })).toHaveCount(0);
});

test('app lock: PIN, lock now, a wrong PIN, unlock, locked again after a reload, turn off', async ({
  page,
}) => {
  await ready(page, '/settings/security');
  const lockSwitch = page.getByRole('switch', { name: 'App-Sperre' });
  await lockSwitch.click();
  const setDialog = page.getByRole('dialog', { name: 'PIN festlegen' });
  await setDialog.getByLabel('Neue PIN', { exact: true }).fill('2468');
  await setDialog.getByLabel('Neue PIN wiederholen').fill('2468');
  await setDialog.getByRole('button', { name: 'Speichern' }).click();
  await expect(lockSwitch).toBeChecked();

  await page.getByTestId('app-lock-now').click();
  const lockScreen = page.getByTestId('app-lock');
  await expect(lockScreen.getByRole('heading', { name: 'Nemo ist gesperrt' })).toBeVisible();
  // The app's content is gone, not just covered.
  await expect(page.getByRole('switch', { name: 'App-Sperre' })).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);

  await lockScreen.getByLabel('PIN').fill('1111');
  await lockScreen.getByRole('button', { name: 'Entsperren' }).click();
  await expect(lockScreen.getByText('Die PIN passt nicht. Versuch es noch einmal.')).toBeVisible();
  await lockScreen.getByLabel('PIN').fill('2468');
  await lockScreen.getByRole('button', { name: 'Entsperren' }).click();
  await expect(lockSwitch).toBeChecked();

  await page.reload();
  await expect(lockScreen.getByRole('heading', { name: 'Nemo ist gesperrt' })).toBeVisible();
  await lockScreen.getByLabel('PIN').fill('2468');
  await lockScreen.getByRole('button', { name: 'Entsperren' }).click();
  await expect(lockSwitch).toBeChecked();

  await lockSwitch.click();
  const offDialog = page.getByRole('dialog', { name: 'App-Sperre ausschalten' });
  await offDialog.getByLabel('Jetzige PIN').fill('2468');
  await offDialog.getByRole('button', { name: 'Ausschalten' }).click();
  await expect(lockSwitch).not.toBeChecked();
  await ready(page, '/settings/security'); // waits for the dialog's history step, then loads anew
  await expect(page.getByTestId('app-lock')).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'App-Sperre' })).not.toBeChecked();
});

test('Sicherheit exists without the vault; "Nur verschlüsselte Backups" removes the readable download', async ({
  page,
}) => {
  await ready(page, '/settings/security');
  await expect(page.getByRole('heading', { name: 'Schutz auf diesem Gerät' })).toBeVisible();
  // "Zugriff auf dieses Gerät": read-only, the sync row leads to the sync tab.
  const access = page.getByTestId('security-access');
  await expect(access.getByText('Sync', { exact: true })).toBeVisible();
  await access.getByRole('link', { name: 'Sync verwalten' }).click();
  await expect(page).toHaveURL(/\/settings\/sync#sync$/);
  await expect(page.getByRole('button', { name: 'Backup herunterladen' })).toBeVisible();

  await ready(page, '/settings/security');
  await page.getByRole('switch', { name: 'Nur verschlüsselte Backups' }).click();
  await ready(page, '/settings/sync');
  await expect(page.getByRole('button', { name: 'Verschlüsselt exportieren' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Backup herunterladen' })).toHaveCount(0);
  // Device-local: it survives a reload.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Verschlüsselt exportieren' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Backup herunterladen' })).toHaveCount(0);
});

// @desktop: master-detail layout is desktop only
test(
  'desktop: at the end of a long settings page the category column stays inside the scroll area',
  { tag: '@desktop' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 600 });
    await ready(page, '/settings/about');
    await page.evaluate(async () => {
      const el = document.getElementById('main')!;
      el.scrollTop = el.scrollHeight;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    });
    const col = page.locator('main [class*="navCol"]');
    const mainBox = (await page.locator('#main').boundingBox())!;
    const colBox = (await col.boundingBox())!;
    expect(colBox.y).toBeGreaterThanOrEqual(mainBox.y - 1);
    expect(colBox.y + colBox.height).toBeLessThanOrEqual(mainBox.y + mainBox.height + 1);
    await expect(col.getByRole('searchbox').or(col.getByRole('combobox')).first()).toBeInViewport();
  },
);

// @desktop: master-detail layout is desktop only
test(
  'desktop: in a low window the open category stays fully visible in the category column',
  { tag: '@desktop' },
  async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.goto('/settings/about');
    await expect(page.locator('main h1')).toBeVisible();
    const nav = page.getByTestId('settings-nav');
    const active = nav.locator('a[aria-current="page"]', { hasText: /Über Nemo/ });
    await expect(active).toBeVisible();
    await expect
      .poll(async () => {
        const n = await nav.boundingBox();
        const a = await active.boundingBox();
        if (!n || !a) return false;
        return a.y >= n.y - 1 && a.y + a.height <= n.y + n.height + 1;
      })
      .toBe(true);
  },
);

test('Sync starts with three ways; typing only under the own server', async ({ page }) => {
  await ready(page, '/settings/sync');
  const radios = page.getByTestId('sync-path').getByRole('radio');
  await expect(radios).toHaveCount(3);
  for (let i = 0; i < 3; i++) await expect(radios.nth(i)).not.toBeChecked();
  await expect(page.getByLabel('Server-Adresse')).toHaveCount(0);

  await page.getByTestId('sync-path-server').click();
  await expect(page.getByLabel('Server-Adresse', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Zugangstoken', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Server-Adresse einfügen' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Zugangstoken einfügen' })).toBeVisible();

  await page.getByTestId('sync-path-later').click();
  await expect(page.getByTestId('sync-later')).toBeVisible();
  await expect(page.getByLabel('Server-Adresse')).toHaveCount(0);
});
