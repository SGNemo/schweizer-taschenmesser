import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { showPreview } from './helpers';

// Planner day room, package 2a: the routines group in the room. Monday 2026-11-09, invented data.
const TODAY = '2026-11-09';
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await showPreview(page);
});

const stamp = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
async function seed(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ({ stamp, today }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['_modules', 'routines_routine', 'habits_goal'], 'readwrite');
          for (const id of ['todos', 'planner', 'routines', 'habits'])
            tx.objectStore('_modules').put({ id, enabled: true, dataPolicy: null, ...stamp });
          const routine = (id: string, name: string, daypart?: string) => ({
            id,
            name,
            repeat: { freq: 'daily', interval: 1 },
            startDate: '2026-11-01',
            dueDate: today,
            people: [],
            turn: 0,
            minutes: 10,
            ...(daypart ? { daypart } : {}),
            ...stamp,
          });
          tx.objectStore('routines_routine').put(routine('r1', 'Lüften', 'morning'));
          tx.objectStore('routines_routine').put(routine('r2', 'Zähne putzen', 'evening'));
          tx.objectStore('routines_routine').put({
            ...routine('r3', 'Pflanzen gießen'),
            planner: false,
          });
          // Package 2b: a habit switched on for the plan joins the group; one left off does not.
          const goal = (id: string, name: string, planner?: boolean) => ({
            id,
            name,
            kind: 'yesno',
            target: 1,
            period: 'day',
            weeklyTimes: 3,
            order: 0,
            ...(planner ? { planner } : {}),
            ...stamp,
          });
          tx.objectStore('habits_goal').put(goal('h1', 'Tagebuch', true));
          tx.objectStore('habits_goal').put(goal('h2', 'Meditieren'));
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { stamp, today: TODAY },
  );
}

async function axe(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}
const shot = async (page: Page, name: string) => {
  if (process.env.ROUTINES_SHOTS)
    await page.screenshot({
      path: `${process.env.ROUTINES_SHOTS}/${name}-${test.info().project.name}.png`,
      fullPage: true,
    });
};

for (const scheme of ['light', 'dark'] as const)
  test(`the routines group: folded, open, a tick, the chooser and the offer pass axe (${scheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await seed(page);
    await page.goto('/planner');
    const toggle = page.getByTestId('routines-toggle');
    await expect(toggle).toContainText('3 offen · 0 erledigt');
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    // Only routines are open: the next step's place names them (G2b); the offer names the switched-off daily one.
    await expect(page.getByTestId('routines-next-place')).toHaveText('Routinen · 3 offen');
    await expect(page.getByTestId('routines-offer')).toContainText(
      '1 tägliche Routine steht nicht im Plan',
    );
    await shot(page, `routines-folded-${scheme}`);
    await axe(page);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const group = page.getByTestId('room-routines');
    await expect(group.getByText('Tagebuch', { exact: true })).toBeVisible();
    await expect(group.getByText('Meditieren', { exact: true })).toHaveCount(0);
    await shot(page, `routines-open-${scheme}`);
    await axe(page);
    // A tick: the focus stays on the next member.
    await group.getByRole('checkbox', { name: 'Erledigt: Lüften' }).click();
    await expect(toggle).toContainText('2 offen · 1 erledigt');
    await expect(group.getByRole('checkbox', { name: 'Erledigt: Zähne putzen' })).toBeFocused();
    // The chooser from the group's ⋯.
    await group.getByRole('button', { name: 'Aktionen für Routinen' }).click();
    await page.getByRole('menuitem', { name: 'Im Plan zeigen …' }).click();
    const chooser = page.getByRole('dialog', { name: 'Im Plan zeigen' });
    await expect(chooser.getByRole('switch', { name: 'Pflanzen gießen' })).not.toBeChecked();
    await shot(page, `routines-chooser-${scheme}`);
    await axe(page);
    await chooser.getByRole('switch', { name: 'Pflanzen gießen' }).click();
    await expect(chooser.getByRole('switch', { name: 'Pflanzen gießen' })).toBeChecked();
    await page.keyboard.press('Escape');
    await expect(toggle).toContainText('3 offen · 1 erledigt');
    await expect(page.getByTestId('routines-offer')).toHaveCount(0);
  });
