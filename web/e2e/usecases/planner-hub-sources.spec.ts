import { expect, test, type Locator, type Page } from '@playwright/test';
import { dismissNotices, ready, showPreview } from '../helpers';
import {
  DESKTOP,
  MONDAY,
  Meter,
  PHONE,
  SUNDAY,
  day,
  dayPick,
  facts,
  lateGroup,
  prepare,
  record,
  settledCount,
  things,
  toMonday,
  toWeek,
} from './planner-hub.fixture';

/**
 * Planner hub, opening the source of a thing (C1 ToDo, C2 invoice, C3 mail) and the entries per view (W).
 * Scene, bounds and the shared table: ./planner-hub.fixture.ts.
 *
 *   E2E_SEED=0 npx playwright test e2e/usecases/planner-hub-sources.spec.ts --trace off
 */

test.beforeEach(async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? PHONE : DESKTOP);
  await page.clock.setFixedTime(new Date(`${SUNDAY}T10:00:00`));
  await dismissNotices(page);
});

/**
 * The way to the source of a thing on Monday's sheet. `entry` undefined: the row's title, which opens the thing in
 * its module (one tap since R1); else the row's ⋯ and that entry (a second place the thing came from). The ⋯ is
 * read either way (not counted when the title is the way).
 */
async function openSource(
  page: Page,
  m: Meter,
  title: string,
  entry: string | undefined,
  h1: RegExp,
) {
  await m.go('/planner');
  await toMonday(page, m);
  await settledCount(things(page, MONDAY));
  const row = things(page, MONDAY).filter({ hasText: title });
  const actions = row.getByRole('button', { name: `Aktionen für ${title}`, exact: true });
  // „Danach“ is folded on the phone: a thing in it is one tap away (counted).
  if (!(await actions.isVisible()))
    await m.tap(day(page, MONDAY).getByRole('button', { name: /^Danach/ }));
  if (entry) await m.tap(actions);
  else await actions.click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  if (entry) {
    await m.nav(page.getByRole('menuitem', { name: entry, exact: true }), h1);
    return menu;
  }
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await openWhole(m, row, h1);
  return menu;
}

/**
 * A row's way into its module (planner hub 2, package 4a, `decisions/plan-hub-2.md`): the title opens the
 * compartment (one tap), „Ganz öffnen“ in it is the old jump (one more). Before 4a the title itself was the jump.
 */
async function openWhole(m: Meter, row: Locator, h1: RegExp) {
  const head = row.locator('button[data-row]').first();
  if ((await head.getAttribute('aria-expanded')) === null) return m.nav(head, h1);
  await m.tap(head);
  await m.nav(row.getByTestId('row-compartment').getByRole('button', { name: 'Ganz öffnen' }), h1);
}

test('C1 Quelle öffnen: ToDo', async ({ page, isMobile }, info) => {
  const name = 'C1 Quelle öffnen: ToDo';
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  const menu = await openSource(page, m, 'Angebot Fahrradladen prüfen', undefined, /ToDos/);
  // The source opens as its edit form, over the list.
  const dialog = page.getByRole('dialog', { name: 'Aufgabe bearbeiten' });
  await expect(dialog).toBeVisible();
  m.dialog();
  const opened = await dialog.getByRole('textbox', { name: 'Titel' }).inputValue();
  if (opened !== 'Angebot Fahrradladen prüfen') m.detour();
  // The detail panel beside the list (wide page) may show another ToDo than the form: recorded.
  const aside = page.locator('main aside').first();
  const panel = (await aside.count()) ? await aside.innerText() : '';
  facts(info, 'C1', {
    menu,
    opened,
    url: new URL(page.url()).pathname + new URL(page.url()).search,
    detailPanel: panel.replace(/\s+/g, ' ').trim().slice(0, 80),
  });
  await record(info, m, name);
});

test('C2 Quelle öffnen: Rechnung', async ({ page, isMobile }, info) => {
  const name = 'C2 Quelle öffnen: Rechnung';
  await prepare(page, 'week');
  const m = new Meter(page, isMobile);
  await m.go('/planner');
  await toWeek(page, m);
  await dayPick(page, MONDAY).click();
  await expect(things(page, MONDAY)).not.toHaveCount(0);
  await settledCount(things(page, MONDAY));
  // Since R2 a late invoice is no row of a day: it stands in „Frist vorbei“ (desktop: beside the day; phone: one
  // row above it, one tap to unfold – counted).
  await expect(day(page, MONDAY).getByText('Stadtwerke Musterstadt bezahlen')).toHaveCount(0);
  const group = await lateGroup(page, m);
  const row = group.locator('li').filter({ hasText: 'Stadtwerke Musterstadt bezahlen' });
  // The ⋯ is read (not counted): nothing in it moves or nails a thing that sits on no day.
  await row
    .getByRole('button', { name: 'Aktionen für Stadtwerke Musterstadt bezahlen', exact: true })
    .click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  // K1b: the source's main action leads the menu (a route to its pay step), then what is left on no day.
  expect(menu).toEqual(['Bezahlt …', 'Öffnen', 'Nicht planen']);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await openWhole(m, row, /Rechnungen/);
  const dialog = page.getByRole('dialog', { name: 'Rechnung bearbeiten' });
  await expect(dialog).toBeVisible();
  m.dialog();
  const opened = await dialog.getByRole('textbox', { name: 'Empfänger' }).inputValue();
  if (opened !== 'Stadtwerke Musterstadt') m.detour();
  facts(info, 'C2', {
    menu,
    opened,
    url: new URL(page.url()).pathname + new URL(page.url()).search,
    // The form that opens is „bearbeiten“: paying is not in it.
    payInDialog: await dialog.getByRole('button', { name: /bezahlt/i }).count(),
  });
  await record(info, m, name);
});

// @desktop: mail is a desktop-only module
test('C3 Quelle öffnen: Mail', { tag: '@desktop' }, async ({ page }, info) => {
  const name = 'C3 Quelle öffnen: Mail';
  // The e2e build lets the browser pose as the desktop app; the ToDo carries a mail link as „In den Plan“ writes it.
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
  await showPreview(page);
  await prepare(page, 'week', { mail: true });
  const m = new Meter(page, false);
  // K1b: the link is a chip under the row's title – one tap, no menu (before K1b: ⋯ → „Zur Mail“, 2 taps).
  await m.go('/planner');
  await toMonday(page, m);
  await settledCount(things(page, MONDAY));
  const row = things(page, MONDAY).filter({ hasText: 'Angebot Fahrradladen prüfen' });
  const chip = row.getByRole('button', { name: /^Aus Mail: Angebot$/ });
  await expect(chip).toBeEnabled();
  // The ⋯ lists the same link under „Verknüpft“ (read, not counted); the old hard-coded „Zur Mail“ is gone.
  await row
    .getByRole('button', { name: 'Aktionen für Angebot Fahrradladen prüfen', exact: true })
    .click();
  // Behind „Mehr …“ since QA 7 P14 (the second level of the row ⋯).
  await page.getByRole('menuitem', { name: 'Mehr …' }).click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  expect(menu).toContain('Aus Mail: Angebot');
  expect(menu).not.toContain('Zur Mail');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('menuitem')).toHaveCount(0);
  await m.nav(chip, /E-Mail/);
  // No mail account here (Gmail needs an OAuth login): the way is measured, the mail itself is not shown.
  const text = await page.locator('main').innerText();
  facts(info, 'C3', {
    menu,
    url: new URL(page.url()).pathname + new URL(page.url()).search,
    mailShown: !/Noch kein Mail-Konto verbunden/.test(text),
    mailPage: text.replace(/\s+/g, ' ').trim().slice(0, 160),
  });
  await record(info, m, name);
});

/**
 * QA 7 P15 (docs/design/qa7-planner-ways PLAN W1): distributing has one word, „Vorschlag ansehen“, and stands only
 * where something can be distributed. Counted on the week of the scene at 1440 × 900 and on the phone (412): the
 * entries on the screen (≤ 3 each) and the page's ⋯ on the desktop (≤ 5) – none of the old words left.
 */
test('W Vorschlag ansehen: Einstiege je Ansicht', async ({ page, isMobile }, info) => {
  await prepare(page, 'week');
  if (!isMobile) await page.setViewportSize({ width: 1440, height: 900 });
  await page.clock.setFixedTime(new Date(`${MONDAY}T10:00:00`));
  await ready(page, `/planner?week=${MONDAY}`);
  await expect(things(page, MONDAY)).not.toHaveCount(0);
  await settledCount(things(page, MONDAY));
  const main = page.getByRole('main');
  const entries = main
    .getByRole('button', { name: /^Vorschlag ansehen/ })
    .or(main.getByRole('link', { name: /^Vorschlag ansehen/ }));
  const shown = (await entries.evaluateAll((els) => els.filter((e) => e.checkVisibility()))).length;
  expect(shown, 'entries on the week').toBeLessThanOrEqual(3);
  expect(shown, 'the rest of today at its foot').toBeGreaterThanOrEqual(1);
  const old = /^(Rest verteilen|Woche vorschlagen|Verteilen …|Tage einteilen|Einmal durchgehen)$/;
  await expect(main.getByRole('button', { name: old })).toHaveCount(0);
  await page.getByRole('button', { name: 'Weitere Optionen', exact: true }).first().click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  const menu = await page.getByRole('menuitem').allInnerTexts();
  expect(menu).toContain('Durchgehen');
  expect(menu.filter((item) => old.test(item) || item === 'Nur das hier …')).toEqual([]);
  // The view switch moved out of the ⋯ (it heads the column on every width); the budget of 6 on the phone stays a ceiling.
  expect(menu.length, 'page ⋯ of the week').toBeLessThanOrEqual(isMobile ? 6 : 5);
  facts(info, 'W', { shown, menu });
});
