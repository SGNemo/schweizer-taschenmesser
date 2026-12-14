import { expect, test, type Locator, type Page } from '@playwright/test';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** The setup line on the overview folds its steps (QA round 7, Ü3): opens them unless they are open. */
async function openSteps(checklist: Locator) {
  const toggle = checklist.getByRole('button', {
    name: /Offene Schritte zeigen|Schritte zuklappen/,
  });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
}

async function ready(page: Page, url = '/') {
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible();
}

const wizard = (page: Page) => page.getByRole('dialog', { name: 'Einrichtung' });

/** Reads the stored setup state straight from IndexedDB (device-local `_meta`). */
async function setupState(page: Page) {
  return page.evaluate(
    () =>
      new Promise<Record<string, unknown> | undefined>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction('_meta').objectStore('_meta').get('setup.state');
          req.onsuccess = () => {
            open.result.close();
            resolve(req.result?.value);
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

async function dbName(page: Page) {
  const names = await page.evaluate(async () => (await indexedDB.databases()).map((d) => d.name));
  return names.find((n) => n?.toLowerCase().includes('taschenmesser')) ?? 'taschenmesser';
}

/**
 * Closing the wizard pops its history entry with `history.back()` (see `useBackClose`), which is
 * asynchronous. A `goto` right after the dialog disappears can collide with it (ERR_ABORTED, or the
 * back navigation lands on the new page). Wait until the overlay entry is gone.
 */
async function overlayGone(page: Page) {
  await expect(wizard(page)).toHaveCount(0);
  await page.waitForFunction(() => !(history.state as { tmOverlay?: boolean } | null)?.tmOverlay);
}

/** A fresh installation opens the three questions; the full list is one click away. */
async function startFull(page: Page) {
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  await wizard(page).getByRole('button', { name: 'Alle Schritte ansehen' }).click();
  // QA round 8, E2: the steps after the questions carry no count of their own.
  await expect(wizard(page).getByText('Alle Schritte sind freiwillig')).toBeVisible();
  await expect(wizard(page).getByRole('heading', { name: 'Grundlagen' })).toBeVisible();
}

const later = (page: Page) => wizard(page).getByRole('button', { name: 'Später', exact: true });

async function skipEverything(page: Page) {
  const dialog = wizard(page);
  const summary = dialog.getByTestId('setup-summary');
  const skip = dialog.getByRole('button', { name: 'Später', exact: true });
  const title = dialog.locator('h3').first();
  for (let i = 0; i < 40; i++) {
    await expect(title).toBeVisible();
    if (await summary.isVisible()) return;
    const label = await title.textContent();
    await skip.click();
    // The skip button of the old step stays clickable until the save finished and the wizard
    // moved on; only a changed heading (or the summary) proves the step really changed.
    await expect(title).not.toHaveText(label ?? '');
  }
}

test('a really empty app offers the setup discreetly; "Später" ends the offer for good', async ({
  page,
}) => {
  await ready(page);
  const card = page.getByTestId('setup-welcome');
  await expect(card).toBeVisible();
  await expect(wizard(page)).toHaveCount(0); // an offer, never a forced full screen
  await card.getByRole('button', { name: 'Später' }).click();
  await expect(card).toHaveCount(0);
  await expect.poll(async () => (await setupState(page))?.status).toBe('dismissed');
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId('setup-welcome')).toHaveCount(0);
});

test('an existing installation never shows the assistant by itself, but it starts from the settings', async ({
  page,
}) => {
  await ready(page, '/todos');
  // Give the app some data, then let the start migration run again as if this were an update.
  // On a fresh database the inbox list is created right after the page shows; until then the page's action
  // (the plus on the phone) is disabled, and the click below waits for it.
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  await page.getByRole('dialog').getByLabel('Titel').fill('Erfundene Aufgabe');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Erfundene Aufgabe').first()).toBeVisible();
  const name = await dbName(page);
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open(n);
        open.onsuccess = () => {
          const tx = open.result.transaction('_meta', 'readwrite');
          tx.objectStore('_meta').delete('setup.state');
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    name,
  );
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect.poll(async () => (await setupState(page))?.status).toBe('dismissed');
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId('setup-welcome')).toHaveCount(0);
  await expect(page.getByTestId('setup-checklist')).toHaveCount(0);
  await expect(wizard(page)).toHaveCount(0);

  await page.goto('/settings/setup');
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  await expect(wizard(page)).toBeVisible();
  // The existing data is untouched by merely looking.
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Einrichtung beenden' }).click();
  await overlayGone(page);
  await page.goto('/todos');
  await expect(page.getByText('Erfundene Aufgabe').first()).toBeVisible();
});

test('full run: every step can be skipped, the summary lists them, "Fertig" completes', async ({
  page,
}) => {
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  // One measure (QA round 8, E2): no "Schritt x von 14" and no progress track after the questions.
  await expect(dialog.getByRole('progressbar')).toHaveCount(0);
  await expect(dialog.getByText(/Schritt \d+ von \d+/)).toHaveCount(0);
  await skipEverything(page);
  await expect(dialog.getByTestId('setup-summary')).toBeVisible();
  await expect(dialog.getByText('Später', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(wizard(page)).toHaveCount(0);
  await expect.poll(async () => (await setupState(page))?.status).toBe('completed');
});

test('cancelling keeps finished steps, drops the current one and resumes after a reload', async ({
  page,
}) => {
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  await dialog.getByRole('button', { name: 'Weiter' }).click();
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();

  // Esc asks first; a second Esc goes back to the step.
  await page.keyboard.press('Escape');
  await expect(dialog.getByTestId('setup-confirm')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();

  await dialog.getByRole('button', { name: 'Schließen' }).first().click();
  await dialog.getByRole('button', { name: 'Später fortsetzen' }).click();
  await expect(wizard(page)).toHaveCount(0);
  await expect.poll(async () => (await setupState(page))?.doneSteps).toEqual(['core.basics']);

  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  // Nothing opens by itself after a restart …
  await expect(wizard(page)).toHaveCount(0);
  // … the progress is offered on the next manual start.
  await page.getByRole('button', { name: 'Einrichtung fortsetzen' }).first().click();
  await expect(wizard(page).getByRole('button', { name: /Fortsetzen bei/ })).toBeVisible();
  await wizard(page)
    .getByRole('button', { name: /Fortsetzen bei/ })
    .click();
  await expect(wizard(page).getByRole('heading', { name: 'Aussehen' })).toBeVisible();
});

test('the Android back gesture asks before leaving the assistant', async ({ page }) => {
  await ready(page, '/settings/setup');
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  await expect(wizard(page).getByText('Frage 1 von 5')).toBeVisible();
  await page.goBack();
  await expect(wizard(page).getByTestId('setup-confirm')).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Weiter einrichten' }).click();
  await expect(wizard(page).getByText('Frage 1 von 5')).toBeVisible();
});

test('starts from the command palette; ending leaves a checklist on the dashboard', async ({
  page,
}) => {
  await ready(page);
  await page.getByTestId('setup-welcome').getByRole('button', { name: 'Später' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('Einrichtung');
  await page.keyboard.press('Enter');
  await expect(wizard(page)).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Weiter' }).click();
  // Closing while "Weiter" still saves would be undone when the wizard moves on to step 2.
  await expect(wizard(page).getByRole('heading', { name: 'Aussehen' })).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Einrichtung beenden' }).click();
  await expect(wizard(page)).toHaveCount(0);

  const checklist = page.getByTestId('setup-checklist');
  await expect(checklist).toBeVisible();
  // QA round 8, E2: named, not „1 von 14“.
  await expect(checklist.getByText(/^Noch offen: /)).toBeVisible();
  await expect(checklist.getByText(/von \d+ Schritten/)).toHaveCount(0);
  await openSteps(checklist);
  await checklist.getByRole('button', { name: /Sync und Wiederherstellung: Öffnen/ }).click();
  await expect(
    wizard(page).getByRole('heading', { name: 'Sync und Wiederherstellung' }),
  ).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Später fortsetzen' }).click();

  // Hide, and bring it back from the settings.
  await checklist.getByRole('button', { name: 'Ausblenden' }).click();
  await expect(checklist).toHaveCount(0);
  await page.goto('/settings/setup');
  const show = page.getByRole('switch', { name: 'Checkliste auf der Übersicht anzeigen' });
  await show.click();
  await expect(show).toBeChecked(); // the write is done once the switch reflects it
  await page.goto('/');
  await expect(page.getByTestId('setup-checklist')).toBeVisible();
});

test('QA 8 T1: the setup line stands under the card „Heute“, not above the day', async ({
  page,
}) => {
  await ready(page);
  await page.getByTestId('setup-welcome').getByRole('button', { name: 'Später' }).click();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('Einrichtung');
  await page.keyboard.press('Enter');
  await wizard(page).getByRole('button', { name: 'Weiter' }).click();
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Einrichtung beenden' }).click();
  await expect(page.getByTestId('setup-checklist')).toBeVisible();
  const card = await page.getByTestId('widget-todos:next').boundingBox();
  const line = await page.getByTestId('setup-checklist').boundingBox();
  expect(line!.y).toBeGreaterThanOrEqual(card!.y + card!.height - 1);
  // „Ausführlich“: under row 1, before the first area
  await page
    .getByRole('group', { name: 'Übersicht' })
    .getByRole('button', { name: 'Ausführlich' })
    .click();
  const front = await page.getByTestId('widget-todos:next').boundingBox();
  const row = await page.getByTestId('setup-checklist').boundingBox();
  expect(row!.y).toBeGreaterThanOrEqual(front!.y + front!.height - 1);
});

test('a profile shows its diff and needs a confirmation before it switches modules off', async ({
  page,
}) => {
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  await later(page).click(); // basics
  // Wait for the next step: the old step's skip button is clickable until the wizard moved on.
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();
  await later(page).click(); // look
  await expect(dialog.getByRole('heading', { name: 'Sync und Wiederherstellung' })).toBeVisible();
  await later(page).click(); // sync
  await expect(dialog.getByRole('heading', { name: 'Startpaket und Module' })).toBeVisible();
  await dialog.getByTestId('profile-minimal').click();
  await expect(dialog.getByTestId('profile-diff')).toContainText('Wird deaktiviert');
  await expect(dialog.getByRole('button', { name: 'Weiter' })).toBeDisabled();
  // The reason sits next to the button, not far below the fold.
  await expect(dialog.getByRole('status').filter({ hasText: 'Hake bei' })).toBeVisible();
  await dialog.getByLabel('Ich habe die Änderungen geprüft und möchte sie übernehmen.').check();
  await expect(dialog.getByRole('button', { name: 'Weiter' })).toBeEnabled();
});

test('an empty module page links to the assistant, which opens on the start-data step', async ({
  page,
}) => {
  await ready(page, '/todos');
  await expect(wizard(page)).toHaveCount(0);
  // C23: "Einrichtung öffnen" sits in the page's ⋯ menu.
  await page.getByRole('button', { name: 'Weitere Optionen', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Einrichtung öffnen' }).click();
  await expect(wizard(page)).toBeVisible();
  await expect(wizard(page).getByRole('heading', { name: 'Importieren' })).toBeVisible();
});

/** Everything that leaves the page (not the app's own origin, not data:/blob:). */
function watchNetwork(page: Page) {
  const external: string[] = [];
  // The project's baseURL (playwright.config.ts), not a fixed port: the seed project serves on another one.
  const own = new URL(test.info().project.use.baseURL!).origin;
  page.on('request', (r) => {
    const url = r.url();
    if (!/^(data:|blob:)/.test(url) && new URL(url).origin !== own) external.push(url);
  });
  return external;
}

test('first run: five questions, seven taps, nothing leaves the page, the rest waits in the checklist', async ({
  page,
}) => {
  const external = watchNetwork(page);
  await ready(page);
  let taps = 0;
  const tap = async (loc: ReturnType<Page['locator']>) => {
    await loc.click();
    taps++;
  };
  await tap(page.getByTestId('setup-welcome').getByRole('button', { name: 'Einrichtung starten' }));
  const dialog = wizard(page);
  await expect(dialog.getByText('Frage 1 von 5')).toBeVisible();
  // QA round 8, E4: no name field in the setup (the greeting has no name).
  await expect(dialog.getByLabel('Dein Name (optional)')).toHaveCount(0);
  await tap(dialog.getByRole('button', { name: 'Weiter' }));

  // Living scenes, package 0: "Aussehen", the current value preselected, one tap.
  await expect(dialog.getByText('Frage 2 von 5')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: 'Verspielt' })).toBeChecked();
  await tap(dialog.getByRole('button', { name: 'Weiter' }));

  await expect(dialog.getByText('Frage 3 von 5')).toBeVisible();
  // Each card says what it switches off; the choice is shown as chosen.
  await expect(dialog.getByTestId('profile-everyday').locator('xpath=ancestor::li')).toContainText(
    'Schaltet ab:',
  );
  await tap(dialog.getByTestId('profile-everyday'));
  await expect(dialog.getByTestId('profile-everyday')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('button', { name: 'Weiter' })).toBeEnabled();
  await tap(dialog.getByRole('button', { name: 'Weiter' }));

  // Round 5: "Fokus-Hilfen", one tap; QA round 8, E3: two ways, the recommendation preselected, no switches.
  await expect(dialog.getByText('Frage 4 von 5')).toBeVisible();
  await expect(dialog.getByRole('radio', { name: /Empfohlen übernehmen/ })).toBeChecked();
  await expect(dialog.getByRole('switch')).toHaveCount(0);
  await tap(dialog.getByRole('button', { name: 'Weiter' }));

  await expect(dialog.getByText('Frage 5 von 5')).toBeVisible();
  await expect(dialog.getByTestId('ai-choice-local')).toBeChecked();
  await tap(dialog.getByRole('button', { name: 'Fragen abschließen' }));
  await expect(wizard(page)).toHaveCount(0);

  // one more question since round 5 (Fokus-Hilfen) and living scenes package 0 (Aussehen, one tap)
  expect(taps).toBeLessThanOrEqual(7);
  await expect.poll(async () => (await setupState(page))?.status).toBe('completed');
  const state = await setupState(page);
  expect(state?.doneSteps).toEqual([
    'core.basics',
    'core.look',
    'core.profiles',
    'core.focus',
    'core.ai',
  ]);
  // One number, and the open steps wait on the dashboard.
  const checklist = page.getByTestId('setup-checklist');
  await expect(checklist).toBeVisible();
  await expect(checklist.getByText(/^Noch offen: /)).toBeVisible();
  await expect(checklist.getByText(/von \d+ Schritten/)).toHaveCount(0);
  expect(external).toEqual([]);
});

test('"Rest später" on a question keeps everything open and shows the checklist', async ({
  page,
}) => {
  await ready(page);
  await page
    .getByTestId('setup-welcome')
    .getByRole('button', { name: 'Einrichtung starten' })
    .click();
  await wizard(page).getByRole('button', { name: 'Rest später' }).click();
  await expect(wizard(page)).toHaveCount(0);
  await expect.poll(async () => (await setupState(page))?.status).toBe('inProgress');
  await expect(page.getByTestId('setup-checklist')).toBeVisible();
  await expect(page.getByTestId('setup-checklist').getByText(/^Noch offen: /)).toBeVisible();
});

test('"Weiter" without a change is not "erledigt"; the sync default is', async ({ page }) => {
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  await dialog.getByRole('button', { name: 'Weiter' }).click(); // basics: always writes
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Weiter' }).click(); // look: the current value is the answer
  await expect(dialog.getByRole('heading', { name: 'Sync und Wiederherstellung' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Weiter' }).click(); // sync default is the answer
  await expect(dialog.getByRole('heading', { name: 'Startpaket und Module' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Weiter' }).click(); // nothing chosen
  await expect(dialog.getByRole('heading', { name: 'Fokus-Hilfen' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Später', exact: true }).click(); // round 5 step, skipped
  await expect(dialog.getByRole('heading', { name: 'Werkzeugkasten' })).toBeVisible();
  await expect
    .poll(async () => (await setupState(page))?.doneSteps)
    .toEqual(['core.basics', 'core.look', 'core.sync']);
  expect((await setupState(page))?.skippedSteps).toEqual(['core.profiles', 'core.focus']);
});

test('basics: a region suggests its currency, "Weiter" makes it the main currency', async ({
  page,
}) => {
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  const currency = dialog.getByRole('combobox', { name: 'Währung' });
  await expect(currency).toHaveValue('EUR');
  await dialog.getByRole('combobox', { name: 'Zahlen und Datum' }).selectOption('de-CH');
  await expect(currency).toHaveValue('CHF');
  await dialog.getByRole('button', { name: 'Weiter' }).click();
  await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('tm-currency'))).toBe('CHF');
  expect(await page.evaluate(() => localStorage.getItem('tm-format'))).toBe('de-CH');
});

test('the AI step asks nothing until "nach Ollama suchen" is clicked; Spotify has no Google note', async ({
  page,
}) => {
  const external = watchNetwork(page);
  await page.route('http://localhost:11434/**', (route) =>
    route.fulfill({ json: { models: [{ name: 'llama3' }] } }),
  );
  await ready(page, '/settings/setup');
  await startFull(page);
  const dialog = wizard(page);
  for (let i = 0; i < 6; i++) {
    if (await dialog.getByRole('heading', { name: 'KI-Anbieter' }).isVisible()) break;
    const title = dialog.locator('h3').first();
    const label = await title.textContent();
    await later(page).click();
    await expect(title).not.toHaveText(label ?? '');
  }
  await expect(dialog.getByRole('heading', { name: 'KI-Anbieter' })).toBeVisible();
  // eslint-disable-next-line no-restricted-syntax -- absence: no external request
  await page.waitForTimeout(500);
  expect(external).toEqual([]);
  await dialog.getByTestId('setup-ollama-search').click();
  await expect(dialog.getByText('Ollama läuft auf diesem Computer.')).toBeVisible();
  expect(external).toEqual(['http://localhost:11434/api/tags']);

  await later(page).click();
  await expect(dialog.getByRole('heading', { name: 'Konten verknüpfen' })).toBeVisible();
  await expect(dialog.getByText(/Testing/)).toHaveCount(1); // only the Google section
});

test('Back closes the import dialog above the assistant first, then asks about the assistant', async ({
  page,
}) => {
  await ready(page, '/todos');
  await page.getByRole('button', { name: 'Weitere Optionen', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Einrichtung öffnen' }).click();
  await expect(wizard(page).getByRole('heading', { name: 'Importieren' })).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Importieren' }).first().click();
  const importDialog = page.getByRole('dialog', { name: /^Importieren:/ });
  await expect(importDialog).toBeVisible();

  await page.goBack();
  await expect(importDialog).toHaveCount(0);
  await expect(wizard(page).getByRole('heading', { name: 'Importieren' })).toBeVisible();
  await expect(wizard(page).getByTestId('setup-confirm')).toHaveCount(0);

  await page.goBack();
  await expect(wizard(page).getByTestId('setup-confirm')).toBeVisible();
});

test('"Umzug von einer anderen App": checklist row → Google → ToDos importer → the point ticks itself', async ({
  page,
}) => {
  await ready(page, '/settings/setup');
  await page.getByRole('button', { name: 'Einrichtung starten' }).click();
  await expect(wizard(page)).toBeVisible();
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Einrichtung beenden' }).click();

  // Tap 1: the row on the overview. Tap 2: the tile's importer button.
  await overlayGone(page);
  await page.goto('/');
  const checklist = page.getByTestId('setup-checklist');
  await openSteps(checklist);
  await checklist.getByRole('button', { name: /Umzug von einer anderen App: Öffnen/ }).click();
  const google = wizard(page).getByRole('region', { name: /^Google/ });
  await expect(google.getByText(/ZIP-Datei vorher entpacken/)).toBeVisible();
  await google.getByRole('button', { name: 'ToDos importieren' }).click();

  const importDialog = page.getByRole('dialog', { name: /^Importieren:/ });
  await importDialog
    .getByRole('button', { name: /Aus Todoist, TickTick, Google Tasks oder Microsoft To Do/ })
    .click();
  const chooser = page.waitForEvent('filechooser');
  await importDialog.getByRole('button', { name: 'Datei wählen …' }).click();
  await (await chooser).setFiles('src/core/io/__fixtures__/google-tasks.json');
  await importDialog.getByRole('button', { name: /Einträge importieren/ }).click();
  await expect(importDialog.getByRole('status')).toContainText('importiert');
  await importDialog.getByRole('button', { name: 'Schließen' }).last().click();

  // The point ticks itself; the calendar subscription stays open until it is ticked by hand.
  await expect(google.getByTestId('migrate-item-google.tasks')).toHaveText(
    /✓.*Tasks\.json importiert/,
  );
  await expect(google.getByTestId('migrate-item-google.subscription')).not.toContainText('✓');

  // "Weiter" settles the step; the row stays on the overview because a point is still open.
  await wizard(page).getByRole('button', { name: 'Schließen' }).first().click();
  await wizard(page).getByRole('button', { name: 'Einrichtung beenden' }).click();
  await openSteps(checklist);
  await expect(checklist.getByText('Kalender als Abo verbinden')).toBeVisible();
  await checklist.getByRole('button', { name: 'Abhaken' }).click();
  await expect(checklist.getByText('Kalender als Abo verbinden')).toContainText('✓');
});

test('Settings → Sync & Backup has a row that opens the same tiles', async ({ page }) => {
  await ready(page, '/settings/sync');
  await page.getByTestId('migrate-open').click();
  const dialog = page.getByRole('dialog', { name: 'Umzug von einer anderen App' });
  await expect(dialog.getByRole('region', { name: 'Todoist' })).toBeVisible();
  await expect(dialog.getByText('Dann fang mit der Schnellerfassung an.')).toBeVisible();
});

test('Einrichtung is its own settings tab; the old link from "Über Nemo" arrives there', async ({
  page,
}) => {
  await ready(page, '/settings/about#setup');
  await expect(page).toHaveURL(/\/settings\/setup#setup$/);
  await expect(page.getByRole('heading', { name: 'Einrichtung', level: 1 })).toBeVisible();
  await expect(page.getByTestId('setup-status')).toBeVisible();
  // The card is gone from "Über Nemo": no second way in on that page.
  await page.goto('/settings/about');
  await expect(page.getByRole('heading', { name: 'Über Nemo', level: 1 })).toBeVisible();
  await expect(page.getByTestId('setup-section')).toHaveCount(0);
  // Nothing opened by itself.
  await expect(wizard(page)).toHaveCount(0);
});

// UI round 6: U06 – "Weiter" is on screen on every step without scrolling (desktop and phone); U59 – one primary
// button per step (notifications: "Erlauben" first, "Weiter" waits as a secondary button).
for (const viewport of [
  { width: 1920, height: 1080 },
  { width: 412, height: 915 },
]) {
  test.describe(`setup footer ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    /** The "Weiter" button lies inside the window as it is (nothing scrolled into view). */
    async function nextOnScreen(page: Page) {
      const box = await wizard(page).getByTestId('setup-next').boundingBox();
      expect(box, 'Weiter has a box').not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(viewport.height);
    }

    /** Filled primary buttons in the wizard (CSS Modules class `…primary…`). */
    const primaries = (page: Page) =>
      wizard(page)
        .locator('button')
        .evaluateAll(
          (buttons) =>
            buttons.filter((b) => /(^|_)primary(_|$)/.test(b.className.split(' ').join('|')))
              .length,
        );

    test('"Weiter" stays on screen on every step; each step has one primary button', async ({
      page,
    }) => {
      test.setTimeout(120_000);
      // A browser that has not been asked yet; the answer is "no" (headless Chromium starts at "denied").
      await page.addInitScript(() => {
        let state: NotificationPermission = 'default';
        Object.defineProperty(Notification, 'permission', { get: () => state });
        Notification.requestPermission = () => Promise.resolve((state = 'denied'));
      });
      await ready(page, '/settings/setup');
      await page.getByRole('button', { name: 'Einrichtung starten' }).click();
      const dialog = wizard(page);
      // The questions first (question 3 is the long one that used to push the bar below the fold).
      for (let q = 1; q <= 4; q++) {
        await expect(dialog.getByText(`Frage ${q} von 5`)).toBeVisible();
        if (q === 3) await dialog.getByTestId('profile-everyday').click();
        await nextOnScreen(page);
        await dialog.getByTestId('setup-next').click();
      }
      await expect(dialog.getByText('Frage 5 von 5')).toBeVisible();
      await nextOnScreen(page);
      // Then the full list, step by step.
      await dialog.getByRole('button', { name: 'Alle Schritte ansehen' }).click();
      const title = dialog.locator('h3').first();
      let sawNotifications = false;
      for (let i = 0; i < 40; i++) {
        await expect(title).toBeVisible();
        if (await dialog.getByTestId('setup-summary').isVisible()) break;
        const label = await title.textContent();
        // The step's own part loads lazily: count buttons once it is there.
        await expect(dialog.getByText('…', { exact: true })).toHaveCount(0);
        await nextOnScreen(page);
        expect(await primaries(page), `primary buttons on "${label}"`).toBe(1);
        if (label === 'Benachrichtigungen') {
          const allow = dialog.getByRole('button', { name: 'Benachrichtigungen erlauben' });
          await expect(allow).toBeVisible();
          sawNotifications = true;
          await expect(dialog.getByTestId('setup-next')).not.toHaveClass(/(^|_)primary(_|\s|$)/);
          // Answered: "Erlauben" is gone and "Weiter" is the one primary again.
          await allow.click();
          await expect(allow).toHaveCount(0);
          await expect(dialog.getByTestId('setup-next')).toHaveClass(/(^|_)primary(_|\s|$)/);
          expect(await primaries(page)).toBe(1);
        }
        await dialog.getByRole('button', { name: 'Später', exact: true }).click();
        await expect(title).not.toHaveText(label ?? '');
      }
      expect(sawNotifications, 'the notifications step was on the way').toBe(true);
    });
  });
}

// QA round 8 (E1–E5) at the two sizes of the round: PC 1440 and phone 412.
for (const viewport of [
  { width: 1440, height: 900, phone: false },
  { width: 412, height: 915, phone: true },
]) {
  test.describe(`QA round 8 setup ${viewport.width}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('one measure, the library way of this screen, two ways at question 4, a reload continues at the same question', async ({
      page,
    }) => {
      // The default set of a new installation (with the planner), as a real fresh start has it.
      await page.addInitScript(() => localStorage.setItem('__tmDefaultsOn', '1'));
      await ready(page);
      await page
        .getByTestId('setup-welcome')
        .getByRole('button', { name: 'Einrichtung starten' })
        .click();
      const dialog = wizard(page);
      await expect(dialog.getByText('Frage 1 von 5')).toBeVisible();
      await expect(dialog.getByRole('textbox')).toHaveCount(0);
      await dialog.getByTestId('setup-next').click();
      await expect(dialog.getByText('Frage 2 von 5')).toBeVisible();
      await dialog.getByTestId('setup-next').click();
      await expect(dialog.getByText('Frage 3 von 5')).toBeVisible();

      // E2: a reload continues at question 3, still as a question.
      await page.reload();
      await expect(page.locator('main h1')).toBeVisible();
      await page.getByRole('button', { name: 'Einrichtung fortsetzen' }).first().click();
      await wizard(page)
        .getByRole('button', { name: 'Fortsetzen bei „Was passt zu dir?“' })
        .click();
      await expect(dialog.getByText('Frage 3 von 5')).toBeVisible();
      await expect(dialog.getByText(/Schritt \d+ von \d+/)).toHaveCount(0);

      // E5: the way to the library of this screen.
      const desc = dialog.locator('p').filter({ hasText: 'Modul-Bibliothek' }).first();
      await expect(desc).toContainText(viewport.phone ? 'Mehr →' : 'Seitenleiste →');
      // E1: no profile switches the planner off; each card says it stays on.
      for (const id of ['everyday', 'minimal', 'study']) {
        await expect(dialog.getByTestId(`profile-${id}-kept`)).toHaveText('Planer bleibt an.');
        await expect(
          dialog.getByTestId(`profile-${id}`).locator('xpath=ancestor::li'),
        ).not.toContainText(/Schaltet ab:[^.]*Planer/);
      }
      await dialog.getByTestId('profile-study').click();
      await dialog.getByTestId('setup-next').click();

      // E3: two ways; "Einzeln einstellen" shows five switches named for the aid they turn on.
      await expect(dialog.getByText('Frage 4 von 5')).toBeVisible();
      await expect(dialog.getByRole('radio', { name: /Empfohlen übernehmen/ })).toBeChecked();
      await dialog.getByRole('radio', { name: /Einzeln einstellen/ }).check();
      await expect(dialog.getByRole('switch')).toHaveCount(5);
      await expect(dialog.getByRole('switch', { name: 'Nur eigene Erinnerungen' })).toBeChecked();
      await expect(dialog.getByRole('switch', { name: /^Kein/ })).toHaveCount(0);
      await dialog.getByTestId('setup-next').click();
      await expect(dialog.getByText('Frage 5 von 5')).toBeVisible();
      await dialog.getByRole('button', { name: 'Fragen abschließen' }).click();
      await expect(wizard(page)).toHaveCount(0);

      // E1: the planner is still on after the profile.
      await page.goto('/planner');
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.getByText('Dieses Modul ist nicht aktiv.')).toHaveCount(0);
    });
  });
}
