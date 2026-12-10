import { expect, test } from '@playwright/test';

// UI audit 2026-11, click path "Enter in the search field lands at the assistant": Enter on free text enters it
// (quick capture, on the device), "?" asks.
// QA 8 N5: with nothing found, the first Enter only names what a second Enter enters.
test('free text + Enter, Enter in the search bar is quick capture; Enter in the sheet saves it', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('header').first().getByRole('button', { name: /suche/i }).click();
  const bar = page.getByRole('combobox');
  await bar.fill('Irgendwas mit Opa klären');
  await expect(page.getByRole('option').first()).toContainText(
    'Neu eintragen: „Irgendwas mit Opa klären“',
  );
  // The first Enter waits for the search: only "Nichts gefunden" lets it ask.
  await expect(page.getByRole('status').filter({ hasText: 'Nichts gefunden' })).toBeVisible();
  await bar.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Noch einmal Enter' })).toContainText(
    '„Irgendwas mit Opa klären“',
  );
  await expect(page.getByRole('option').first()).toContainText(
    'Ja, „Irgendwas mit Opa klären“ neu eintragen',
  );
  await bar.press('Enter');
  await expect(page.getByTestId('ai-answer')).toHaveCount(0);
  const box = page.getByRole('textbox', { name: 'Was möchtest du festhalten?' });
  await expect(box).toHaveValue('Irgendwas mit Opa klären');
  // Enter only means something once the module states are loaded: the target chip shows that.
  await expect(page.getByTestId('capture-chips')).toContainText('Ziel: ToDos');
  await box.press('Enter');
  await expect(page.getByText('Gespeichert in ToDos')).toBeVisible();
});

test('"?" asks instead', async ({ page }) => {
  await page.goto('/');
  await page.locator('header').first().getByRole('button', { name: /suche/i }).click();
  const bar = page.getByRole('combobox');
  await bar.fill('?Irgendwas mit Opa klären');
  await expect(page.getByRole('option').first()).toContainText('„Irgendwas mit Opa klären“');
  await expect(page.getByRole('option', { name: /^Neu eintragen/ })).toHaveCount(0);
  await bar.press('Enter');
  await expect(page.getByTestId('ai-answer')).toBeVisible();
});
