import { expect, type Locator, type Page } from '@playwright/test';

export const NAV = 'Hauptnavigation';

export function mainNav(page: Page) {
  // Sidebar (desktop) and bottom bar (mobile) share the label; only the visible one is matched.
  return page.getByRole('navigation', { name: NAV });
}

/** F06: sidebar areas are folded except the current page's; unfold one (no-op when already open). */
export async function openNavArea(page: Page, area: string) {
  const head = mainNav(page).getByRole('button', { name: `${area} auf- oder zuklappen` });
  if ((await head.getAttribute('aria-expanded')) === 'false') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

const handled = new WeakSet<Page>();

/**
 * The one-time third-party notices ("Verstanden", core/legal/notices.ts) would block the flow they belong to;
 * the handler clicks them away whenever one shows up. Specs about the notices themselves use `page.goto` directly.
 */
export async function dismissNotices(page: Page) {
  if (handled.has(page)) return;
  handled.add(page);
  await page.addLocatorHandler(page.getByTestId('notice-dialog'), async () => {
    await page.getByRole('button', { name: 'Verstanden' }).click();
  });
}

/**
 * A dialog, sheet or menu that just closed pops its Back entry with `history.back()`, which settles
 * asynchronously (`core/shell/backStack`: marker `tmBack` in `history.state` while the entry exists,
 * `window.__tmBackPending` while the pop is in flight). A `page.goto` or `page.goBack` in that gap
 * is aborted by the late traversal, lands one entry short, or pops the next page's own entry
 * (`?new=1` dropped, the new dialog closed again). Call it before navigating from the test; bounded,
 * so an element that is open on purpose only costs the timeout.
 */
export async function backSettled(page: Page) {
  await page
    .waitForFunction(
      () => {
        const w = window as unknown as { __tmBackPending?: boolean };
        return !w.__tmBackPending && !(history.state && 'tmBack' in (history.state as object));
      },
      undefined,
      { timeout: 1500 },
    )
    .catch(() => undefined);
}

/**
 * Reads `read` until it returns the same value `times` times in a row (JSON compared) and returns that value: for
 * live queries, lazy chunks and layout that settle a moment after the page arrived. Fails after `timeout`.
 */
export async function settled<T>(
  read: () => Promise<T>,
  { times = 3, interval = 100, timeout = 15_000, message }: SettleOptions = {},
): Promise<T> {
  let last: string | undefined;
  let same = 0;
  let value!: T;
  await expect
    .poll(
      async () => {
        value = await read();
        const key = JSON.stringify(value);
        same = key === last ? same + 1 : 0;
        last = key;
        return same >= times - 1;
      },
      { intervals: [interval], timeout, message },
    )
    .toBe(true);
  return value;
}

export interface SettleOptions {
  /** Equal reads in a row (default 3). */
  times?: number;
  /** Pause between reads in ms (default 100). */
  interval?: number;
  timeout?: number;
  message?: string;
}

/**
 * Waits until every finite CSS animation and transition on the page has finished (a dialog fading in, a header
 * collapsing, a card moving), e.g. before a screenshot or a measurement. Endless and paused ones are left out;
 * bounded at 5 s.
 */
export async function animationsDone(page: Page) {
  await page.evaluate(() =>
    Promise.race([
      Promise.all(
        document
          .getAnimations()
          // a paused one (an off-screen scene) never finishes
          .filter((a) => a.playState === 'running')
          .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
          .map((a) => a.finished.catch(() => undefined)),
      ),
      new Promise((done) => setTimeout(done, 5_000)),
    ]),
  );
}

/**
 * The page has built up: the text and the scroll height of `main` read the same three times in a row (live queries,
 * lazy parts and pictures are in) and no animation is running any more. Before a screenshot or a layout reading.
 */
export async function pageSettled(page: Page, options?: SettleOptions) {
  await settled(
    () => page.locator('main').evaluate((m) => [(m as HTMLElement).innerText, m.scrollHeight]),
    options,
  );
  await animationsDone(page);
}

/** Waits `n` animation frames: what was scheduled for the next paint (a ResizeObserver, a re-layout) has run. */
export async function frames(page: Page, n = 2) {
  await page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        const step = (left: number) =>
          left <= 0 ? done() : requestAnimationFrame(() => step(left - 1));
        step(count);
      }),
    n,
  );
}

/** Opens `url` and waits for the page title, i.e. the app has booted and the route rendered. */
export async function ready(page: Page, url: string) {
  await dismissNotices(page);
  await backSettled(page);
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible();
}

/** The on/off switch of a module row in the library (`/library`): the row's one switch, named by the module. */
export const moduleSwitch = (card: Locator) => card.getByRole('switch');

/** Switches a module on in the library and waits until its switch says so (aria-checked). */
export async function enable(page: Page, id: string) {
  await page.goto('/library');
  const card = page.getByTestId(`module-${id}`);
  const toggle = moduleSwitch(card);
  await expect(toggle).toBeEnabled(); // disabled until the module states have loaded
  if (!(await toggle.isChecked())) await toggle.click(); // core modules are on already
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();
}

export const enableExample = (page: Page) => enable(page, 'example');

/**
 * A calendar entry in the main content, not the agenda side panel that sits next to it from
 * 1200 px (the same entry would otherwise match twice).
 */
export function calendarEntry(page: Page, name: RegExp) {
  return page.getByRole('button', { name }).and(page.locator('xpath=//*[not(ancestor::aside)]'));
}

/** Opens the rarely used fields of the open dialog ("Mehr Felder"); a no-op in the Erweitert view or when they hold data. */
export async function moreFields(page: Page) {
  const button = page.getByRole('dialog').getByRole('button', { name: 'Mehr Felder anzeigen' });
  if (await button.count()) await button.click();
}

/**
 * Specs written before the calm defaults (focus audit 2) expect the full home screen: shows every
 * widget on this device. A fresh app now starts with "Nur das Wichtigste".
 */
export async function showAllWidgets(page: Page) {
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
}

/** Opens the folded "Weitere Einstellungen" block of Fokus & Aufmerksamkeit (once the page is loaded). */
export async function openMoreFocus(page: Page) {
  const more = page.getByTestId('focus-more');
  // Its own summary only: the nested music group (Spotify) has one too.
  if ((await more.getAttribute('open')) === null) await more.locator(':scope > summary').click();
}

/**
 * Opens one folded group of a settings section (`FoldedGroup`, test id `<section>-group-<id>`):
 * Darstellung (`theme`, `colors`, `text`, `motion`, `other`), Lesen (`aid`), Fokus (`aids`), Favoriten (`list`).
 */
export async function openFoldedGroup(page: Page, section: string, id: string) {
  const group = page.getByTestId(`${section}-group-${id}`);
  if ((await group.getAttribute('open')) === null) await group.locator(':scope > summary').click();
  await expect(group).toHaveAttribute('open', '');
}

/** Opens one folded group of Einstellungen → Darstellung (`theme`, `colors`, `text`, `motion`, `other`). */
export async function openAppearanceGroup(
  page: Page,
  id: 'theme' | 'colors' | 'text' | 'motion' | 'other',
) {
  await openFoldedGroup(page, 'appearance', id);
}

/**
 * The "⋯" menu of the ToDos page (list filter, "Neue Liste", "Erweitert", "Mit KI eintragen"):
 * opens it and returns the menu. Pick an entry with `getByRole('menuitem' | 'menuitemcheckbox', …)`.
 */
export async function openTodosMenu(page: Page) {
  const menu = page.getByRole('menu', { name: 'Weitere Optionen' });
  if (!(await menu.isVisible()))
    await page.getByRole('button', { name: 'Weitere Optionen' }).click();
  await expect(menu).toBeVisible();
  return menu;
}

/** Opens „Neue Liste“ of the Listen page from its "⋯" menu and returns the dialog. */
export async function newList(page: Page) {
  await page.getByRole('button', { name: 'Weitere Aktionen', exact: true }).first().click();
  await page.getByRole('menuitem', { name: 'Neue Liste', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Neue Liste' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** The "⋯" menu of the Merkliste page (status, type, tag filter, grouping, "Erweitert"): same pattern as the ToDos menu. */
export const openBookmarksMenu = openTodosMenu;

/** Shows one list of the ToDos page through the "⋯" menu ("Irgendwann", "Eingang", a list name). */
export async function pickTodosList(page: Page, name: string) {
  const menu = await openTodosMenu(page);
  await menu.getByRole('menuitemcheckbox', { name, exact: true }).click();
}

/**
 * Switches "In Arbeit anzeigen" on for this page (device-local `tm-show-preview`, see
 * `stores/ui.ts`), so modules, tools, connectors and settings sections with `maturity: 'preview'`
 * are listed. Call it before the first navigation; a page that is already open is reloaded.
 */
export async function showPreview(page: Page) {
  await page.addInitScript(() => localStorage.setItem('tm-show-preview', '1'));
  if (!page.url().startsWith('about:')) {
    await page.evaluate(() => localStorage.setItem('tm-show-preview', '1'));
    await page.reload();
  }
}

/**
 * Opens the toolbox panel (or takes it as it is when it is open already) and returns its dialog.
 * The panel opens on the tool used last; on a phone (one pane at a time, under 900 px) this goes
 * back to the list first, so callers can always pick from it.
 */
export async function openToolbox(page: Page): Promise<Locator> {
  const dialog = page.getByRole('dialog');
  if (!(await dialog.isVisible()))
    await page.getByRole('button', { name: 'Werkzeuge' }).first().click();
  await expect(dialog).toBeVisible();
  if ((page.viewportSize()?.width ?? 1280) < 900) {
    const back = dialog.getByRole('button', { name: 'Zurück zu den Werkzeugen' });
    // Either the list or the tool is shown once the tool settings are read.
    await expect(back.or(dialog.getByRole('searchbox'))).toBeVisible();
    if (await back.isVisible()) await back.click();
    await expect(dialog.getByRole('searchbox')).toBeVisible();
  }
  return dialog;
}

/** Opens the toolbox and picks a tool by its name (the panel's list); returns the dialog titled after it. */
export async function pickTool(page: Page, name: string): Promise<Locator> {
  const dialog = await openToolbox(page);
  // The "Zuletzt benutzt" row repeats tools above their category: the list entry is the last match.
  await dialog.getByRole('button', { name, exact: true }).last().click();
  await expect(page.getByRole('dialog', { name })).toBeVisible();
  return page.getByRole('dialog');
}

const planSheet = (page: Page) => page.getByRole('dialog', { name: 'Was steht an?' });
const isPhoneWidth = (page: Page) => (page.viewportSize()?.width ?? 1280) < 900;

/** The planner's field (QA 7 P6): first in the desktop's column; the phone has it only in the plus's sheet. */
export async function openPlanField(page: Page): Promise<Locator> {
  const field = page.getByRole('textbox', { name: 'Was steht an?', exact: true });
  if (isPhoneWidth(page) && !(await planSheet(page).isVisible())) {
    await expect(page.locator('main h1')).toBeVisible();
    await page.getByTestId('bottom-plus').click();
  }
  await expect(field).toBeVisible();
  return field;
}

/** „Fertig“ of the phone's sheet; nothing to do on the desktop. */
export async function closePlanField(page: Page) {
  if (!isPhoneWidth(page)) return;
  await planSheet(page).getByRole('button', { name: 'Fertig' }).click();
  await expect(planSheet(page)).toBeHidden();
}

/** One line entered through the planner's field; on the phone the sheet is closed once the line says where it lies. */
export async function planEnter(page: Page, text: string) {
  const field = await openPlanField(page);
  await field.fill(text);
  await field.press('Enter');
  await expect(field).toHaveValue('');
  if (isPhoneWidth(page)) await expect(page.getByTestId('capture-log')).toContainText(text);
  await closePlanField(page);
}

/**
 * Settings → KI: adds a provider from its preset tile ("Anbieter hinzufügen" → tile → "Hinzufügen"); the picker is
 * open by itself while no provider is set up. `section` is the "ai" settings section.
 */
export async function addAiPreset(section: Locator, presetLabel: string) {
  const toggle = section.getByRole('button', { name: 'Anbieter hinzufügen' });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await section.getByRole('radio', { name: presetLabel, exact: true }).check();
  await section.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
}

/** Settings → Verbindungen: opens a service tile's form ("Einrichten" / "Verwalten"); returns the tile. */
export async function openConnector(page: Page, id: string): Promise<Locator> {
  const tile = page.getByTestId(`connector-${id}`);
  await tile.getByRole('button', { name: /^(Einrichten|Verwalten)$/ }).click();
  return tile;
}
