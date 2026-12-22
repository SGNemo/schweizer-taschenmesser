import { expect, test, type Page } from '@playwright/test';
import { dismissNotices, showPreview } from './helpers';

/**
 * KI-Chat → Playground (`/chat/playground`): create a profile, try it (with the base model beside it), then use it in a
 * chat. The shell is the fake one (`localStorage.__tmLocalModel`); it keeps downloaded files in memory, so the test
 * stays in the app (client-side navigation) after the download.
 */
const MODEL = { id: 'qwen3.5-2b', label: 'Qwen3.5 2B' };

test.beforeEach(async ({ page }) => {
  await showPreview(page);
  await dismissNotices(page);
});

/** Client-side navigation: a reload would lose the fake shell's downloaded files. */
async function go(page: Page, url: string) {
  await page.evaluate((u) => {
    history.pushState({}, '', u);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, url);
}

/** The chat module switched on in storage (known after the next reload). */
async function enableChat(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          // The envelope as `createRepo` writes it.
          tx.objectStore('_modules').put({
            id: 'chat',
            enabled: true,
            dataPolicy: null,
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
}

test('browser: profiles are a note, no form', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await enableChat(page);
  await page.goto('/chat/playground');
  await expect(page.getByTestId('playground-no-runtime')).toHaveText(
    'Der Playground läuft mit dem eingebauten Modell der PC-App. Dort legst du Rollen an und probierst sie aus.',
  );
  await expect(page.getByTestId('profile-name')).toHaveCount(0);
});

test('create a profile, try it against the base model, use it in a chat', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('__tmPlatformKind', 'desktop');
    localStorage.setItem('__tmLocalModel', 'ready');
  });
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await enableChat(page);
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();

  // Chats, models and playground are the tabs of the chat's head; „Chats“ is the way back.
  await go(page, '/chat');
  const tabs = page.getByRole('navigation', { name: 'Bereiche des KI-Chats' });
  await tabs.getByRole('button', { name: 'Modelle' }).click();
  await expect(page.getByTestId('models-hub')).toBeVisible();
  await tabs.getByRole('button', { name: 'Playground' }).click();
  // Empty list: one next step.
  await expect(page.getByTestId('playground-empty')).toBeVisible();
  await page.getByTestId('playground-new').click();
  await expect(page.getByTestId('profile-name')).toBeVisible();

  // No model on this PC yet: the try-out offers one step to the models page; the form stays usable.
  await expect(page.getByTestId('profile-try-no-model')).toBeVisible();
  await page.getByTestId('profile-name').fill('Knapp');
  await page.getByRole('button', { name: 'Modell laden' }).click();
  await expect(page.getByTestId('models-hub')).toBeVisible();
  await page.getByTestId(`models-download-${MODEL.id}`).click();
  await page.getByTestId('local-consent-confirm').click();
  await expect(page.getByTestId(`models-download-${MODEL.id}`)).toHaveCount(0);

  // Back to the form: what was typed is still there.
  await page.goBack();
  await expect(page.getByTestId('profile-name')).toHaveValue('Knapp');
  await expect(page.getByTestId('profile-try-no-model')).toHaveCount(0);

  await page.getByTestId('profile-instructions').fill('Antworte in einem Satz.');
  await page.getByTestId('profile-add-example').click();
  const example = page.getByTestId('profile-example').first();
  await example.getByLabel('Frage').fill('Wie wird das Wetter?');
  await example.getByLabel('Antwort').fill('Sonnig, 20 Grad.');
  await page.getByTestId('profile-preset-balanced').click();
  await expect(page.getByTestId('profile-preset-hint')).toHaveText(
    'Etwas Abwechslung, bleibt nah an deiner Frage.',
  );
  await expect(page.getByTestId('profile-budget')).toContainText('von 2.500 Zeichen genutzt');

  // „Im Chat verwenden“ only after saving.
  await expect(page.getByTestId('profile-use')).toHaveCount(0);
  await page.getByTestId('profile-save').click();
  await expect(page.getByTestId('profile-use')).toBeVisible();
  await expect(page.locator('main h1')).toHaveText('Knapp');

  // Try: the profile first, then the base model.
  const tryPane = page.getByTestId('profile-try');
  await tryPane.getByTestId('profile-try-question').fill('Was gibt es heute?');
  await tryPane.getByRole('switch', { name: 'Mit Basismodell vergleichen' }).click();
  await tryPane.getByTestId('profile-try-run').click();
  await expect(tryPane.getByTestId('profile-try-answer')).toHaveAttribute('data-state', 'done');
  await expect(tryPane.getByTestId('profile-try-answer-figures')).toContainText('Tokens');
  await expect(tryPane.getByTestId('profile-try-base')).toHaveAttribute('data-state', 'done');
  await expect(tryPane.getByTestId('profile-try-run')).toBeFocused();

  // Use it: a new chat, locked to the profile.
  await page.getByTestId('profile-use').click();
  await expect(page.getByTestId('chat-profile-badge')).toContainText(
    `Rolle Knapp · ${MODEL.label}`,
  );
});
