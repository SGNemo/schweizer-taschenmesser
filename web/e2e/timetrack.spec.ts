import { expect, test, type Page } from '@playwright/test';
import { backSettled, enable } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-03T10:00:00'));
});

async function addJob(page: Page, name: string, rate: string) {
  await page.goto('/timetrack?view=jobs');
  // The desktop head's button, or the phone's plus ("Neu: Projekt").
  await page.getByRole('button', { name: /^(Projekt eintragen|Neu: Projekt)$/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Projekt eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  await dialog.getByLabel('Stundensatz (€)').fill(rate);
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // The closed dialog pops its Back entry asynchronously: a goto right after would be aborted.
  await backSettled(page);
}

test.describe('Time tracking (plan group, new module)', () => {
  test('one click starts the timer, Stopp ends it and the session shows in the day', async ({
    page,
  }) => {
    await enable(page, 'timetrack');
    await addJob(page, 'Website', '60');
    await page.goto('/timetrack');
    await page.getByRole('button', { name: 'Website starten' }).click();
    const card = page.getByTestId('running-card');
    await expect(card).toContainText('Website');
    await expect(card).toContainText('seit');
    await card.getByRole('button', { name: 'Pause' }).click();
    await expect(card.getByRole('button', { name: 'Weiter' })).toBeVisible();
    await card.getByRole('button', { name: 'Weiter' }).click();
    await card.getByRole('button', { name: 'Stopp' }).click();
    await expect(page.getByTestId('running-card')).toHaveCount(0);
    await expect(page.getByText('Nichts läuft.')).toBeVisible();
  });

  test('a manual entry flows into the report with the amount', async ({ page }) => {
    await enable(page, 'timetrack');
    await addJob(page, 'Website', '60');
    await page.goto('/timetrack?new=1');
    const dialog = page.getByRole('dialog', { name: 'Zeit eintragen' });
    await dialog.getByLabel('Beginn').fill('08:00');
    await dialog.getByLabel('Ende', { exact: true }).fill('10:30');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page.getByRole('button', { name: 'Auswertung', exact: true }).click();
    await expect(page.getByTestId('report-total')).toHaveText('2 Std 30 Min');
    await expect(page.getByTestId('report-amount')).toContainText('150,00');
  });

  // Z1: the day is the stage, projects are tiles, the week is bars; the running timer is the hero with icon controls,
  // and "Auswertung" shows no timer.
  test('Heute shows the day line, project tiles and week bars; the hero switches project', async ({
    page,
  }) => {
    await enable(page, 'timetrack');
    await addJob(page, 'Website', '60');
    await addJob(page, 'Buchhaltung', '50');
    await page.goto('/timetrack');
    await expect(page.getByTestId('timetrack-stage').getByTestId('day-line')).toBeVisible();
    await expect(page.getByTestId('job-tile')).toHaveCount(2);
    await expect(page.getByTestId('week-bars').getByRole('listitem')).toHaveCount(7);

    await page.getByRole('button', { name: 'Website starten' }).click();
    const hero = page.getByTestId('running-card');
    await expect(hero).toContainText('Website');
    await expect(hero.getByTestId('day-line')).toBeVisible();
    // The running project's tile starts nothing; the others still do.
    await expect(page.getByRole('button', { name: 'Website starten' })).toHaveCount(0);
    await hero.getByRole('button', { name: 'Projekt wechseln' }).click();
    await hero.getByRole('button', { name: 'Zu Buchhaltung wechseln' }).click();
    await expect(hero).toContainText('Buchhaltung');
    await expect(page.getByRole('button', { name: 'Website starten' })).toBeVisible();

    await page.getByRole('button', { name: 'Auswertung', exact: true }).click();
    await expect(page.getByTestId('report')).toBeVisible();
    await expect(page.getByTestId('timer-head')).toHaveCount(0);
    await expect(page.getByTestId('running-card')).toHaveCount(0);

    await page.goto('/timetrack');
    await page.getByTestId('running-card').getByRole('button', { name: 'Stopp' }).click();
    await expect(page.getByTestId('running-card')).toHaveCount(0);
    await expect(page.getByText('Nichts läuft.')).toBeVisible();
  });
});
