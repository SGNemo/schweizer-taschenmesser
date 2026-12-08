import { expect, test, type Page } from '@playwright/test';
import { dismissNotices, ready, showPreview } from './helpers';

/**
 * The models page (`/models`, `/chat/models`): download through the consent dialog, the installed list and
 * the choice of a model for one chat. The shell is the fake one (`localStorage.__tmLocalModel`), it keeps its
 * files in memory: stay in the app (client-side navigation) after a download. The fake downloads in one step,
 * so pause and resume are covered by the unit test of the store, not here.
 */
const FIRST = { id: 'qwen3.5-2b', label: 'Qwen3.5 2B' };
const SECOND = { id: 'qwen3.5-0.8b', label: 'Qwen3.5 0.8B' };
const THREAD = 'e2e-models-thread';

test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-chrome', 'the local model is a desktop feature');
  await showPreview(page);
  await dismissNotices(page);
});

async function pose(page: Page, mode: 'ready' | 'tight') {
  await page.addInitScript((m) => {
    localStorage.setItem('__tmPlatformKind', 'desktop');
    localStorage.setItem('__tmLocalModel', m);
  }, mode);
}

/** One raw record into a table (the envelope as `createRepo` writes it). */
async function put(page: Page, table: string, rec: Record<string, unknown>) {
  await page.evaluate(
    ({ name, rec }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(name, 'readwrite');
          tx.objectStore(name).put({
            createdAt: 1,
            updatedAt: 1,
            deviceId: 'e2e',
            deletedAt: null,
            _f: {},
            ...rec,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { name: table, rec },
  );
}

/** Client-side navigation: a reload would lose the fake shell's downloaded files. */
async function go(page: Page, url: string) {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, url);
}

async function download(page: Page, id: string) {
  await page.getByTestId(`models-download-${id}`).click();
  await page.getByTestId('local-consent-confirm').click();
  await expect(page.getByTestId(`models-download-${id}`)).toHaveCount(0);
}

test('download two models, then choose one for a single chat', async ({ page }) => {
  await pose(page, 'ready');
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await put(page, '_modules', { id: 'chat', enabled: true, dataPolicy: null });
  await put(page, 'chat_thread', {
    id: THREAD,
    title: 'Lokaler Chat',
    autoTitle: false,
    pinned: false,
    archived: false,
    engine: 'local',
    contextModules: [],
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
  });

  // A module switched on in storage is known after a reload; the fake shell starts empty then.
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await go(page, '/models');
  await expect(page.getByTestId('models-find')).toBeVisible();
  await download(page, FIRST.id);
  await download(page, SECOND.id);

  await page.getByRole('button', { name: /^Installiert/ }).click();
  const installed = page.getByTestId('models-installed');
  await expect(installed.getByTestId(`models-card-${FIRST.id}`)).toBeVisible();
  await expect(installed.getByTestId(`models-card-${SECOND.id}`)).toBeVisible();

  // The first download became the device default; the second is offered for use.
  await go(page, `/chat?t=${THREAD}`);
  const badge = page.getByTestId('chat-model-badge');
  await expect(badge).toContainText(FIRST.label);
  await badge.click();
  await page.getByTestId('chat-local-all').click();
  await expect(page.getByTestId('models-hub')).toBeVisible();
  await page.getByRole('button', { name: /^Installiert/ }).click();
  await page.getByTestId(`models-use-${SECOND.id}`).click();

  await expect(page.getByTestId('chat-model-badge')).toContainText(SECOND.label);
});

test('the phone: light models only, download after consent, no own files', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('__tmPlatformKind', 'android');
    localStorage.setItem('__tmLocalModel', 'ready');
  });
  await ready(page, '/models');
  await expect(page.getByTestId('models-find')).toBeVisible();
  await expect(page.getByText('Leichte KI-Modelle für den Chat auf diesem Telefon')).toBeVisible();
  await expect(page.getByTestId('models-unavailable')).toHaveCount(0);
  // a "Standard" model is not offered on the phone
  await expect(page.getByTestId('models-card-qwen3.5-4b')).toHaveCount(0);
  await download(page, SECOND.id);

  await page.getByRole('button', { name: /^Installiert/ }).click();
  await expect(
    page.getByTestId('models-installed').getByTestId(`models-card-${SECOND.id}`),
  ).toBeVisible();
  await expect(page.getByTestId('models-own-add')).toHaveCount(0);
});

test('too little free space: the consent says so and cannot be confirmed', async ({ page }) => {
  await pose(page, 'tight');
  await ready(page, '/models');
  await page.getByTestId(`models-download-${FIRST.id}`).click();
  await expect(page.getByTestId('local-consent-short')).toContainText('Zu wenig Platz');
  await expect(page.getByTestId('local-consent-confirm')).toBeDisabled();
});

test('compare two installed models and ask both the trial question', async ({ page }) => {
  await pose(page, 'ready');
  await ready(page, '/models');
  await expect(page.getByTestId('models-find')).toBeVisible();
  await download(page, FIRST.id);
  await download(page, SECOND.id);

  await page.getByTestId(`models-compare-pick-${FIRST.id}`).check();
  await expect(page.getByTestId('models-compare-open')).toBeDisabled();
  await page.getByTestId(`models-compare-pick-${SECOND.id}`).check();
  await page.getByTestId('models-compare-open').click();

  const panel = page.getByTestId('models-compare');
  await expect(panel.getByRole('listitem')).toHaveCount(2);
  await page.getByTestId('models-trial-ask').click();
  // One after another: both answers arrive, each with its time.
  for (const id of [FIRST.id, SECOND.id]) {
    await expect(page.getByTestId(`models-compare-answer-builtin:${id}`)).toContainText(' s');
  }
  await page.getByTestId('models-compare-back').click();
  await expect(page.getByTestId('models-compare-bar')).toBeVisible();
});
