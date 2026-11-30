import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { showPreview } from './helpers';

// Planner day room, package 3: the pass „Einmal durchgehen“. Monday 2026-11-09, invented data: six ToDos on passed
// days, one on Wednesday, two without a day, an invoice due on Friday.
const TODAY = '2026-11-09';
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await showPreview(page);
});

const stamp = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
const PAST = [
  'Steuer sortieren',
  'Keller räumen',
  'Fahrrad flicken',
  'Arzt anrufen',
  'Paket packen',
  'Ablage',
];
async function seed(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ({ stamp, past }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            ['_modules', 'todos_list', 'todos_task', 'planner_assignment', 'invoices_invoice'],
            'readwrite',
          );
          for (const id of ['todos', 'planner', 'invoices'])
            tx.objectStore('_modules').put({ id, enabled: true, dataPolicy: null, ...stamp });
          tx.objectStore('todos_list').put({ id: 'inbox', name: 'Eingang', order: 0, ...stamp });
          const laid = [
            ...past.map((title: string, i: number) => ({ title, date: `2026-11-0${2 + i}` })),
            { title: 'Fenster putzen', date: '2026-11-11' },
          ];
          laid.forEach(({ title, date }, i) => {
            tx.objectStore('todos_task').put({
              id: `t${i}`,
              listId: 'inbox',
              title,
              done: false,
              priority: 0,
              order: i,
              estimateMin: 30,
              ...stamp,
            });
            tx.objectStore('planner_assignment').put({
              id: `todos:t${i}#0`,
              itemKey: `todos:t${i}`,
              k: 0,
              of: 1,
              date,
              minutes: 30,
              order: i,
              reason: 'new',
              ...stamp,
            });
          });
          ['Regal anbringen', 'Fotos sortieren'].forEach((title, i) =>
            tx.objectStore('todos_task').put({
              id: `n${i}`,
              listId: 'inbox',
              title,
              done: false,
              priority: 0,
              order: 20 + i,
              ...stamp,
            }),
          );
          tx.objectStore('invoices_invoice').put({
            id: 'i1',
            payee: 'Stadtwerke Beispiel',
            amountMinor: 8000,
            dueDate: '2026-11-13',
            status: 'open',
            currency: 'EUR',
            ...stamp,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { stamp, past: PAST },
  );
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}
const shot = async (page: Page, name: string) => {
  if (process.env.PASS_SHOTS)
    await page.screenshot({
      path: `${process.env.PASS_SHOTS}/${name}-${test.info().project.name}.png`,
      fullPage: true,
    });
};

for (const scheme of ['light', 'dark'] as const)
  test(`the pass: offer, three steps, axe on each (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await seed(page);
    await page.goto('/planner');
    const offer = page.getByTestId('pass-offer');
    await expect(offer).toContainText('Einiges wartet.');
    await shot(page, `pass-offer-${scheme}`);
    await axe(page);
    await offer.getByRole('button', { name: 'Einmal durchgehen' }).click();
    const pass = page.getByTestId('planner-pass');
    const head = pass.getByRole('heading', { name: /Was davon ist schon erledigt\?/ });
    await expect(head).toBeFocused();
    await pass.getByRole('button', { name: 'Alle offenen zeigen' }).click();
    await pass.getByRole('checkbox', { name: 'Ablage', exact: true }).click();
    await pass.getByRole('checkbox', { name: 'Stadtwerke Beispiel bezahlen', exact: true }).click();
    await shot(page, `pass-step1-${scheme}`);
    await axe(page);
    await pass.getByRole('button', { name: '2 abhaken' }).click();
    // The tick on an invoice pays it as of today (L1) – the toast says so.
    await expect(page.getByText('2 erledigt, Rechnungen als heute bezahlt.')).toBeVisible();
    await expect(pass.getByRole('heading', { name: /Was ist heute dran\?/ })).toBeFocused();
    await pass.getByRole('checkbox', { name: 'Steuer sortieren', exact: true }).click();
    await shot(page, `pass-step2-${scheme}`);
    await axe(page);
    await pass.getByRole('button', { name: 'Auf heute legen' }).click();
    await expect(pass.getByRole('heading', { name: /Wohin mit dem Rest\?/ })).toBeFocused();
    await expect(pass.getByTestId('pass-preview')).toContainText('neu');
    await shot(page, `pass-step3-${scheme}`);
    await axe(page);
    await pass.getByTestId('pass-confirm').click();
    await expect(page).toHaveURL(new RegExp(`[?&]day=${TODAY}`));
    // Ended: the offer does not come back for what he saw and left.
    await expect(page.getByTestId(`day-${TODAY}`)).toContainText('Steuer sortieren');
    await expect(page.getByTestId('pass-offer')).toHaveCount(0);
  });

test('Esc leaves the pass for the surface it was opened from; what was confirmed stays', async ({
  page,
}) => {
  await seed(page);
  await page.goto(`/planner?week=${TODAY}`);
  await expect(page.getByTestId('pass-offer')).toBeVisible();
  await page.getByTestId('pass-offer').getByRole('button', { name: 'Einmal durchgehen' }).click();
  await expect(page.getByTestId('planner-pass')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(new RegExp(`[?&]week=${TODAY}`));
  // A draft stands: the offer stays, the pass resumes where it was.
  await expect(page.getByTestId('pass-offer')).toBeVisible();
});
