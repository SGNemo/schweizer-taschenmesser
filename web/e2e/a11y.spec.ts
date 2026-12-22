import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  addAiPreset,
  backSettled,
  openConnector,
  openToolbox,
  pickTool,
  showPreview,
} from './helpers';
import { pickTab } from './tabs-helper';

// Preview modules, tools, connectors and sections are listed only with "In Arbeit anzeigen" (maturity).
test.beforeEach(({ page }) => showPreview(page));

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

const MODULES = [
  'calendar',
  'todos',
  'finance',
  'invoices',
  'subscriptions',
  'bookmarks',
  'feeds',
  'notes',
  'chat',
  'budgets',
  'vault',
  'accounts',
  'pantry',
  'routines',
  'device',
  'people',
  'lists',
  'maps',
  'habits',
  'timetrack',
  'fitness',
  'planner',
  'weather',
  'music',
  'clock',
  'browser',
  'disk',
  'downloads',
  'exchange',
  'mail',
  'remote',
];

/** Enables every module (raw write into the module table, like the library would do). */
async function enableAll(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    (ids) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          for (const id of ids) {
            tx.objectStore('_modules').put({
              id,
              enabled: true,
              dataPolicy: null,
              createdAt: 1,
              updatedAt: 1,
              deviceId: 'e2e',
              deletedAt: null,
              _f: {},
            });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    MODULES,
  );
}

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes
        .slice(0, 3)
        .map((n) => `   ${n.target.join(' ')}\n   ${n.failureSummary?.split('\n')[1] ?? ''}`)
        .join('\n')}`,
  );
  expect(summary, `${label}\n${summary.join('\n')}`).toEqual([]);
}

const PAGES = [
  ['dashboard', '/'],
  ['library', '/library'],
  ['library-detail', '/library/todos'],
  ['tools', '/tools'],
  ['settings', '/settings'],
  ['settings-allgemein', '/settings/general'],
  ['settings-darstellung', '/settings/appearance'],
  ['settings-barrierefreiheit', '/settings/accessibility'],
  ['settings-einrichtung', '/settings/setup'],
  ['settings-module', '/settings/modules'],
  ['settings-module-todos', '/settings/modules/todos'],
  ['settings-werkzeuge', '/settings/tools'],
  ['settings-benachrichtigungen', '/settings/notifications'],
  ['settings-sicherheit', '/settings/security'],
  ['settings-sync', '/settings/sync'],
  ['settings-ki', '/settings/ai'],
  ['settings-verbindungen', '/settings/connections'],
  ['settings-schnellerfassung', '/settings/quick-capture'],
  ['settings-updates', '/settings/updates'],
  ['settings-ueber', '/settings/about'],
  ['calendar', '/calendar'],
  ['todos', '/todos'],
  ['planner', '/planner'],
  ['planner open', '/planner?tab=open'],
  ['habits', '/habits'],
  ['clock', '/clock'],
  ['fitness', '/fitness'],
  ['fitness food', '/fitness?view=food'],
  ['fitness week', '/fitness?view=week'],
  ['timetrack', '/timetrack'],
  ['calendar reminders', '/calendar?tab=reminders'],
  ['finance', '/finance'],
  ['finance transactions', '/finance?tab=transactions'],
  ['invoices', '/invoices'],
  ['subscriptions', '/subscriptions'],
  ['bookmarks', '/bookmarks'],
  ['feeds', '/feeds'],
  ['notes', '/notes'],
  ['chat', '/chat'],
  ['models', '/models'],
  ['chat models', '/chat/models'],
  ['chat profiles (browser note)', '/chat/playground'],
  ['budgets', '/budgets'],
  ['budgets goals', '/budgets?tab=goals'],
  ['vault', '/vault'],
  ['accounts (set up)', '/accounts'],
  ['pantry', '/pantry'],
  ['routines', '/routines'],
  ['device', '/device'],
  ['people', '/people'],
  ['lists', '/lists'],
  ['maps', '/maps'],
  ['maps routes', '/maps?view=routes'],
  ['weather (no place)', '/weather'],
  ['music (not connected)', '/music'],
  ['bookmarks links', '/bookmarks?view=links'],
  ['components sheet', '/dev/components'],
  ['share', '/share?title=Beispiel&text=Schau%20mal%20https%3A%2F%2Fbeispiel.example%2Fx'],
] as const;

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`accessibility (${scheme})`, () => {
    test.beforeEach(async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
      await enableAll(page);
    });

    for (const [name, url] of PAGES) {
      test(`page: ${name}`, async ({ page }) => {
        await page.goto(url);
        await expect(page.locator('main h1')).toBeVisible();
        await audit(page, `${name} (${scheme})`);
      });
    }

    // The browser module exists on the desktop and Android shells only: pose as the desktop (fake tabs, E2E builds).
    test('page: browser (desktop, start view)', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
      await page.goto('/browser');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByLabel('Adresse oder Suchbegriff')).toBeVisible();
      await audit(page, `browser (${scheme})`);
    });

    // Platform-only modules: pose as the shell they live in (E2E builds read `__tmPlatformKind`; the fakes of
    // `core/platform/fake*.ts` stand in for the native side, so nothing here touches the real machine).
    const DESKTOP_PAGES = [
      ['disk (drives)', '/disk', 'Dieser PC'],
      ['downloads', '/downloads', 'Downloads'],
      ['exchange', '/exchange', 'Austausch'],
      ['mail (no mailbox connected)', '/mail', 'E-Mail'],
    ] as const;
    for (const [name, url, title] of DESKTOP_PAGES) {
      test(`page: ${name} (desktop)`, async ({ page }) => {
        await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
        await page.goto(url);
        await expect(page.locator('main h1')).toHaveText(title);
        await audit(page, `${name} (${scheme})`);
      });
    }

    test('page: remote control (phone)', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('__tmPlatformKind', 'android');
        localStorage.setItem('tm-e2e-remote', '1');
      });
      await page.goto('/remote');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByTestId('remote-state')).toBeVisible();
      await audit(page, `remote (${scheme})`);
    });

    // Profiles run in the PC app: pose as the desktop with the fake shell (E2E builds), the editor of a new profile.
    test('page: chat profile editor (desktop)', async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem('__tmPlatformKind', 'desktop');
        localStorage.setItem('__tmLocalModel', 'ready');
      });
      await page.goto('/chat/playground?profile=new');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByTestId('profile-name')).toBeVisible();
      await audit(page, `chat profile editor (${scheme})`);
    });

    test('tools: toolbar sheet and every tool', async ({ page }) => {
      test.setTimeout(120_000); // audits 12 tools one after the other
      await page.goto('/tools');
      await expect(page.getByTestId('tool-calc')).toBeVisible();
      const names: string[] = [];
      for (const card of await page.locator('[data-testid^="tool-"]').all()) {
        const name = (await card.locator('[data-card-name]').innerText()).trim();
        const toggle = card.getByLabel(`${name} einschalten`);
        if (!(await toggle.isChecked())) await toggle.click();
        await expect(toggle).toBeChecked();
        names.push(name);
      }
      expect(names.length).toBeGreaterThanOrEqual(12);
      await openToolbox(page);
      await expect(page.getByRole('dialog')).toBeVisible();
      await audit(page, `toolbox panel (${scheme})`);
      for (const name of names) {
        await pickTool(page, name);
        await audit(page, `tool ${name} (${scheme})`);
      }
    });

    test('tools: every tab of the calculator, including the plotter', async ({ page }) => {
      test.setTimeout(90_000);
      await page.goto('/');
      await expect(page.locator('main h1')).toBeVisible();
      const sheet = await pickTool(page, 'Rechner');
      for (const tab of [
        'Wissenschaftlich',
        'Programmierer',
        'Prozent & Finanzen',
        'Datum',
        'Einheiten',
        'Plotter',
      ]) {
        await pickTab(page, sheet, tab);
        await expect(sheet.getByRole('button', { name: tab, exact: true })).toHaveAttribute(
          'aria-current',
          'page',
        );
        if (tab === 'Plotter')
          await expect(sheet.getByTestId('plot-line-f')).toBeVisible({ timeout: 20_000 });
        await audit(page, `calculator tab ${tab} (${scheme})`);
      }
    });

    test('settings: AI providers (list, expanded form)', async ({ page }) => {
      await page.goto('/settings/ai');
      const section = page.locator('section[aria-labelledby="ai"]');
      // Nothing set up yet: the preset tiles stand open.
      await section.getByRole('radio', { name: 'Groq', exact: true }).check();
      await audit(page, `ai presets (${scheme})`);
      await addAiPreset(section, 'Groq');
      await expect(section.getByTestId('provider-groq')).toBeVisible();
      await addAiPreset(section, 'Ollama (auf diesem Rechner)');
      await expect(section.getByTestId('provider-ollama')).toBeVisible();
      await audit(page, `ai providers (${scheme})`);
    });

    test('settings: connection tiles (closed, one open)', async ({ page }) => {
      await page.goto('/settings/connections');
      await expect(page.getByTestId('connector-ics')).toBeVisible();
      await audit(page, `connection tiles (${scheme})`);
      await openConnector(page, 'ics');
      await expect(
        page.getByTestId('connector-ics').getByLabel('Adresse des Kalenders'),
      ).toBeVisible();
      await audit(page, `connection tile open (${scheme})`);
    });

    test('accounts: lock screen, list, entry dialogs, tools', async ({ page }) => {
      const MASTER = 'Mein-Master-Passwort-1';
      await page.goto('/accounts');
      await page.getByLabel('Master-Passwort', { exact: true }).fill(MASTER);
      await page.getByLabel('Master-Passwort wiederholen').fill(MASTER);
      await page.getByRole('button', { name: 'Tresor erstellen' }).click();
      await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible(
        {
          timeout: 20_000,
        },
      );
      await audit(page, `accounts empty (${scheme})`);

      await page.getByRole('button', { name: 'Zugang eintragen', exact: true }).click();
      const form = page.getByRole('dialog', { name: 'Zugang eintragen' });
      await form.getByLabel('Name', { exact: true }).fill('Beispiel');
      await form.getByLabel('Passwort', { exact: true }).fill('ein-ganz-normales-passwort-1');
      await form.getByLabel('Einmalcode (TOTP)').fill('JBSWY3DPEHPK3PXP');
      await form.getByRole('button', { name: 'Generator' }).click();
      await expect(form.getByTestId('generated')).toHaveText(/\S{20}/);
      await expect(form.getByTestId('strength')).toBeVisible();
      // The form is longer than the phone's sheet and its buttons stay at the lower edge. Where the form stands after
      // the steps above is not fixed, and a switch that is half under that edge counts as a too small target
      // (target-size: "partially obscured"). At the end of the form nothing lies under the edge. The rules that need
      // an element on screen (target size, contrast) then see the end of the form, the others see all of it.
      await expect
        .poll(() =>
          form.evaluate((el) => {
            el.scrollTop = el.scrollHeight;
            return Math.round(el.scrollHeight - el.clientHeight - el.scrollTop);
          }),
        )
        .toBe(0);
      await audit(page, `accounts form + generator (${scheme})`);
      await form.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();

      // a dialog on phones, the side panel ("Details") from 1200 px
      const detail = page
        .getByRole('dialog', { name: 'Beispiel' })
        .or(page.getByRole('complementary', { name: 'Details' }));
      await expect(detail.getByTestId('totp-code')).toBeVisible();
      await audit(page, `accounts detail (${scheme})`);
      await page.keyboard.press('Escape');
      await audit(page, `accounts list (${scheme})`);

      // Identity 4.0, package 0b-5: the tools are entries of the page's "⋯" menu; the open menu is audited too.
      await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
      await expect(page.getByRole('menu')).toBeVisible();
      await audit(page, `accounts menu (${scheme})`);
      await page.getByRole('menuitem', { name: 'Import, Export & Sicherheit' }).click();
      await expect(page.getByRole('dialog', { name: 'Import, Export & Sicherheit' })).toBeVisible();
      await audit(page, `accounts tools (${scheme})`);
      await page.keyboard.press('Escape');

      await page.getByRole('button', { name: 'Sperren' }).click();
      await expect(page.getByLabel('Master-Passwort')).toBeVisible();
      await audit(page, `accounts locked (${scheme})`);
    });

    test('shell: sidebar, rail and the "Mehr" sheet', async ({ page }, info) => {
      await page.goto('/');
      await expect(page.locator('main h1')).toBeVisible();
      const nav = page.getByRole('navigation', { name: 'Hauptnavigation' });
      if (info.project.name === 'pixel-7') {
        await nav.getByRole('button', { name: 'Mehr' }).click();
        await expect(page.getByRole('dialog', { name: 'Mehr' })).toBeVisible();
        await audit(page, `more sheet (${scheme})`);
        return;
      }
      await audit(page, `sidebar (${scheme})`);
      await page.setViewportSize({ width: 1100, height: 800 });
      await expect(nav.getByRole('link', { name: 'Planen' })).toBeVisible();
      await audit(page, `rail (${scheme})`);
    });

    test('start-data wizard: choose, input, preview, result, help hint', async ({ page }) => {
      await page.goto('/todos');
      await page.getByRole('button', { name: 'Weitere Optionen', exact: true }).click();
      await page.getByRole('menuitem', { name: 'Importieren' }).click();
      const dialog = page.getByRole('dialog', { name: /Importieren/ });
      await expect(dialog).toBeVisible();
      await audit(page, `wizard choose (${scheme})`);
      await dialog.getByRole('button', { name: /Hilfe/ }).click();
      await expect(dialog.getByRole('tooltip')).toBeVisible();
      await audit(page, `wizard help hint open (${scheme})`);
      await page.keyboard.press('Escape'); // closes the hint first, not the dialog
      await expect(dialog).toBeVisible();

      await dialog.getByRole('button', { name: /Aufgaben einfügen/ }).click();
      await audit(page, `wizard input (${scheme})`);
      await dialog.getByLabel('Eine Zeile = ein Eintrag').fill('Erste Aufgabe\nZweite Aufgabe');
      await dialog.getByRole('button', { name: 'Vorschau anzeigen' }).click();
      await expect(dialog.getByText('2 Einträge erkannt')).toBeVisible();
      await audit(page, `wizard preview (${scheme})`);
      await dialog.getByRole('button', { name: '2 Einträge importieren' }).click();
      await expect(dialog.getByRole('status')).toHaveText('2 Einträge wurden importiert.');
      await audit(page, `wizard result (${scheme})`);
    });

    test('planner: „Tage einteilen“ in its three steps', async ({ page }) => {
      await page.goto('/planner?start=1');
      const sheet = page.getByRole('dialog', { name: 'Tage einteilen' });
      await expect(sheet.getByLabel('Eine Zeile je Ding')).toBeVisible();
      await audit(page, `day setup things (${scheme})`);
      await sheet.getByLabel('Eine Zeile je Ding').fill('Duschen\nBude aufräumen');
      await sheet.getByRole('button', { name: 'Weiter' }).click();
      await expect(sheet.getByText('Wie viel Zeit hast du?')).toBeVisible();
      await audit(page, `day setup time (${scheme})`);
      await sheet.getByRole('group').first().getByRole('button', { name: '4 h' }).click();
      await sheet.getByRole('button', { name: 'Weiter' }).click();
      await expect(sheet.getByTestId('plan-preview')).toBeVisible();
      await audit(page, `day setup preview (${scheme})`);
      await page.keyboard.press('Escape');
    });

    test('calendar on the phone: „Monat wählen“ (QA 8 K2)', async ({ page }) => {
      await page.setViewportSize({ width: 412, height: 915 });
      await page.clock.install({ time: new Date('2026-09-29T10:00:00') });
      await page.goto('/calendar?view=month&date=2026-09-29');
      await page.getByRole('button', { name: /September 2026/ }).click();
      const sheet = page.getByRole('dialog', { name: 'Monat wählen' });
      await expect(sheet.getByTestId('pick-month')).toHaveCount(12);
      await audit(page, `calendar month picker (${scheme})`);
      await page.keyboard.press('Escape');
    });

    test('card „Geld“: figure, after recording, the sheet, values hidden', async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
      // Finanzen creates its first account when it opens; with nothing booked the empty state carries the page (QA 7 E4:
      // no figure of zero in the head). The empty state stands before that account is written ("Keine Buchungen …"):
      // leaving then cut the write off, and the card showed its no-account state instead of "Noch frei". The first-use
      // sentence appears once the account is there.
      await page.goto('/finance');
      await expect(page.getByTestId('finance-empty')).toContainText('Mit der ersten Buchung');
      await expect(page.getByTestId('hero')).toHaveCount(0);
      await page.goto('/');
      const card = page.getByTestId('widget-finance:free');
      // The page no longer shows a head figure to wait for (E4): the card gets the time its first figure needs.
      await expect(card.getByTestId('free-card')).toBeVisible({ timeout: 15_000 });
      await audit(page, `money card (${scheme})`);
      await card.getByTestId('capture-field').fill('12,90 Bäcker');
      await card.getByTestId('capture-field').press('Enter');
      await expect(card.getByTestId('capture-done')).toBeVisible();
      await audit(page, `money card recorded (${scheme})`);
      // QA 8 G1: no balance entered yet: the card asks for it instead of a figure; the balance makes the figure.
      await expect(card.getByTestId('free-no-balance')).toBeVisible();
      await card.getByTestId('free-set-balance').click();
      const editor = page.getByRole('dialog');
      await expect(editor.getByLabel(/Kontostand heute/)).toBeFocused();
      await audit(page, `money balance editor (${scheme})`);
      await editor.getByLabel(/Kontostand heute/).fill('500,00');
      await editor.getByRole('button', { name: 'Speichern' }).click();
      await expect(card.getByTestId('free-figure')).toBeVisible();
      await card.getByTestId('free-how').click();
      await expect(page.getByTestId('formula-sheet')).toBeVisible();
      await audit(page, `money sheet (${scheme})`);
      await page.keyboard.press('Escape');
      await card.getByTestId('hide-values').click();
      await audit(page, `money card hidden (${scheme})`);
    });

    test('dialogs: command palette, quick add, create forms', async ({ page }) => {
      await page.goto('/');
      await page.locator('header button', { hasText: 'Suchen' }).click();
      await expect(page.getByRole('combobox')).toBeVisible();
      await audit(page, `palette (${scheme})`);
      await page.getByRole('combobox').fill('Was steht heute an?');
      await page.getByRole('combobox').press('Enter');
      await expect(page.getByTestId('ai-answer')).toBeVisible();
      await audit(page, `assistant answer (${scheme})`);
      await page.keyboard.press('Escape');

      for (const url of [
        '/invoices?new=1',
        '/bookmarks?new=1',
        '/vault?new=1',
        '/people?new=1',
        '/budgets?tab=goals&new=1',
        '/calendar?tab=reminders&new=1',
      ]) {
        await page.goto(url);
        await expect(page.getByRole('dialog'), url).toBeVisible();
        await audit(page, `${url} (${scheme})`);
      }

      // The notes page opens a page to write on, not a dialog.
      await page.goto('/notes?new=1');
      await expect(page.getByRole('textbox', { name: 'Text der Seite' })).toBeVisible();
      await audit(page, `/notes?new=1 (${scheme})`);
    });
  });
}

test('the audit really detects problems', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(() => {
    document
      .querySelector('main')
      ?.insertAdjacentHTML('beforeend', '<img src="x.png"><button></button>');
  });
  const results = await new AxeBuilder({ page }).withTags(['wcag2a']).analyze();
  expect(results.violations.map((v) => v.id)).toEqual(
    expect.arrayContaining(['image-alt', 'button-name']),
  );
});

test('page: clock meeting planner with a place, light and dark', async ({ page }) => {
  await enableAll(page);
  await page.goto('/clock?new=1');
  const dialog = page.getByRole('dialog', { name: 'Ort eintragen' });
  await dialog.getByLabel('Stadt oder Zeitzone').fill('New York');
  await dialog.getByTestId('clock-hit').first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // Closing drops `?new=1` with its own navigation; a goto before it lands is aborted.
  await expect(page).not.toHaveURL(/new=1/);
  // The planner shows only with a stored place: wait until the list reads it back before the reload.
  await expect(page.getByTestId('clock-list')).toContainText('New York');
  // The dialog's Back entry pops late: after the goto it led back to the places, without `view=plan`.
  await backSettled(page);
  await page.goto('/clock?view=plan');
  await expect(page.getByTestId('clock-plan')).toBeVisible();
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await audit(page, `clock plan (${scheme})`);
  }
});
