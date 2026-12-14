import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { showPreview } from './helpers';

/** Shared by the device-exchange specs: the fake shell of `core/platform/fakeExchange.ts`. */

export async function enable(page: Page, kind: 'desktop' | 'android', also: string[] = []) {
  await page.addInitScript((k) => localStorage.setItem('__tmPlatformKind', k), kind);
  await showPreview(page);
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
          for (const id of ['exchange', ...ids])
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
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    also,
  );
  // the module's background work starts with the app
  await page.reload();
}

export const fake = (page: Page, call: string, ...args: unknown[]) =>
  page.evaluate(
    ([c, a]) => {
      const hooks = (
        window as unknown as { __exchangeFake: Record<string, (...x: unknown[]) => void> }
      ).__exchangeFake;
      hooks[c as string]!(...(a as unknown[]));
    },
    [call, args] as const,
  );

export async function audit(page: Page, label: string) {
  // The phone top bar fades out while reading (useTopbarCollapse); half-faded text is no real contrast state.
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running'),
  );
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    label,
  ).toEqual([]);
}

/** Calls a hook of the fake that returns something (a token). */
export const fakeGet = (page: Page, call: string, ...args: unknown[]) =>
  page.evaluate(
    ([c, a]) => {
      const hooks = (
        window as unknown as { __exchangeFake: Record<string, (...x: unknown[]) => unknown> }
      ).__exchangeFake;
      return hooks[c as string]!(...(a as unknown[])) as string;
    },
    [call, args] as const,
  );

/** Reads the fake's record of what the page asked the shell to open, show, share or save. */
export const fakeCalls = (page: Page) =>
  page.evaluate(
    () =>
      (
        window as unknown as {
          __exchangeFake: { calls: Record<'open' | 'reveal' | 'share' | 'save', string[]> };
        }
      ).__exchangeFake.calls,
  );
