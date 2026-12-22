import { expect, type Page, test } from '@playwright/test';
import { enable, ready } from './helpers';

const editor = (page: Page) => page.getByRole('textbox', { name: 'Text der Seite' });

// @desktop: list and page side by side
test.describe('desktop layout', { tag: '@desktop' }, () => {
  test('the scratch pad is ready to type into, saves by itself and survives a reload', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await expect(editor(page)).toBeVisible();
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('Milch kaufen');
    await expect(page.getByText('Gespeichert')).toBeVisible();
    await page.reload();
    await expect(editor(page)).toContainText('Milch kaufen');
  });

  test('Markdown shortcuts, slash menu and keyboard shortcuts format the text', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes?new=1');
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('# Überschrift');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Normal ');
    await page.keyboard.press('Control+b');
    await page.keyboard.type('fett');
    await page.keyboard.press('Control+b');
    await page.keyboard.press('Enter');
    await page.keyboard.type('- eins');
    await page.keyboard.press('Enter');
    await page.keyboard.type('zwei');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await page.keyboard.type('/check');
    await expect(page.getByRole('option', { name: 'Checkliste' })).toBeVisible();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Aufgabe');
    await expect(editor(page).locator('h1')).toHaveText('Überschrift');
    await expect(editor(page).locator('strong')).toHaveText('fett');
    await expect(editor(page).locator('ul:not([data-type]) li')).toHaveCount(2);
    await expect(editor(page).locator('ul[data-type="taskList"] li')).toHaveCount(1);
    await expect(page.getByText('Gespeichert')).toBeVisible();

    // Stored as Markdown, shown as plain text in the list.
    await page.reload();
    await expect(editor(page)).toBeVisible();
    const list = page.getByRole('navigation', { name: 'Seiten' });
    await expect(list.getByText('Überschrift').first()).toBeVisible();
  });

  test('a new page keeps its title, can be found and deleted with undo', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await page.locator('[data-page-action]').click();
    await expect(editor(page)).toBeVisible(); // the editor loads lazily
    await page.getByLabel('Titel der Seite').fill('Gartenplan');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Tomaten pflanzen');
    const list = page.getByRole('navigation', { name: 'Seiten' });
    // The list excerpt shows the text once it is stored (autosave).
    await expect(list.getByText('Tomaten pflanzen')).toBeVisible();
    // „Fokus-Lesen“: the page as calm text in a dialog; leaving it goes back to the editor.
    await page.getByRole('button', { name: 'Fokus-Lesen', exact: true }).click();
    const reader = page.getByRole('dialog', { name: 'Gartenplan' });
    await expect(reader).toContainText('Tomaten pflanzen');
    await reader.getByRole('button', { name: 'Fokus-Lesen beenden' }).click();
    await expect(reader).toHaveCount(0);
    await list.getByRole('button', { name: 'Notizen durchsuchen' }).click();
    await list.getByRole('searchbox').fill('tomaten');
    await expect(list.getByText('Gartenplan')).toBeVisible();
    await list.getByRole('searchbox').fill('zzz');
    await expect(list.getByText('Gartenplan')).toHaveCount(0);
    await list.getByRole('searchbox').fill('');
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(list.getByText('Gartenplan')).toHaveCount(0);
  });

  test('a template fills a new page; the cards view shows the previews; no paper under the head', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    // Identity 4.0: no signature block under the head (the note paper is the empty state's motif).
    await expect(page.getByTestId('note-paper')).toHaveCount(0);
    // QA 7 M8: templates and sort order are in the head's ⋯.
    await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
    await page.getByRole('menuitem', { name: 'Besprechung' }).click();
    await expect(editor(page)).toContainText('Beschlüsse');
    await expect(page.getByLabel('Titel der Seite')).toHaveValue(/^Besprechung /);
    await page.keyboard.type('x');
    await expect(page.getByText('Gespeichert')).toBeVisible();
    await page.getByRole('button', { name: 'Karten', pressed: false }).click();
    await expect(page.getByTestId('note-row').first()).toBeVisible();
    // The switch shows "pressed" once the stored setting came back: reload only after the write.
    await expect(page.getByRole('button', { name: 'Karten', pressed: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Karten', pressed: true })).toBeVisible();
  });

  test('writing mode hides the page list', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    const list = page.getByRole('navigation', { name: 'Seiten' });
    await expect(list).toBeVisible();
    // QA 7 M8: writing mode is a switch in the head's ⋯ (the head stays while the list goes).
    await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
    await page.getByRole('menuitemcheckbox', { name: 'Schreibmodus' }).click();
    await expect(list).toHaveCount(0);
    await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
    await expect(page.getByRole('menuitemcheckbox', { name: 'Schreibmodus' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await page.getByRole('menuitemcheckbox', { name: 'Schreibmodus' }).click();
    await expect(list).toBeVisible();
  });
});

// @desktop: list and page side by side
test.describe('notebook (pages, notebooks, tabs, history, trash)', { tag: '@desktop' }, () => {
  /** Creates a page with a title and text and waits until autosave has stored it (the list shows the text). */
  async function addPage(page: Page, title: string, text: string) {
    await page.locator('[data-page-action]').click();
    await expect(editor(page)).toBeVisible(); // the editor loads lazily
    await page.getByLabel('Titel der Seite').fill(title);
    await page.keyboard.press('Enter');
    await page.keyboard.type(text);
    await expect(rows(page).filter({ hasText: text })).toBeVisible();
  }
  const rows = (page: Page) => page.getByTestId('note-row');

  test('a notebook gets its pages, pages move between notebooks, counts follow', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await page.getByRole('button', { name: 'Neues Notizbuch' }).click();
    const dialog = page.getByRole('dialog', { name: 'Neues Notizbuch' });
    await dialog.getByLabel('Name').fill('Arbeit');
    await dialog.getByRole('button', { name: 'Farbe 2' }).click();
    await dialog.getByRole('button', { name: 'Ziel' }).click();
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    const chip = (name: RegExp) => page.getByRole('button', { name });
    await expect(chip(/^Arbeit\s*0$/)).toHaveAttribute('aria-pressed', 'true');

    // A page created while the notebook is shown lands in it.
    await addPage(page, 'Protokoll', 'Montag besprochen');
    await expect(chip(/^Arbeit\s*1$/)).toBeVisible();
    await chip(/^Allgemein/).click();
    await expect(rows(page).filter({ hasText: 'Montag besprochen' })).toHaveCount(0);
    await chip(/^Alle Seiten/).click();
    await expect(rows(page).filter({ hasText: 'Montag besprochen' })).toBeVisible();

    // Move it to "Allgemein" through the row menu.
    await rows(page)
      .filter({ hasText: 'Montag besprochen' })
      .getByRole('button', { name: 'Seite: weitere Aktionen' })
      .click();
    await page.getByRole('menuitem', { name: 'In Notizbuch verschieben' }).click();
    await page
      .getByRole('dialog', { name: 'Verschieben nach' })
      .getByRole('button', { name: 'Allgemein' })
      .click();
    await expect(chip(/^Arbeit\s*0$/)).toBeVisible();
    await expect(chip(/^Allgemein\s*1$/)).toBeVisible();
  });

  test('open pages become tabs, a tab closes without touching the page', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Erste', 'Text eins');
    await addPage(page, 'Zweite', 'Text zwei');
    const tabs = page.getByRole('navigation', { name: 'Offene Seiten' });
    await expect(tabs.getByRole('button', { name: 'Erste', exact: true })).toBeVisible();
    await expect(tabs.getByRole('button', { name: 'Zweite', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await tabs.getByRole('button', { name: 'Erste', exact: true }).click();
    await expect(editor(page)).toContainText('Text eins');
    await tabs.getByRole('button', { name: 'Erste schließen' }).click();
    await expect(rows(page).filter({ hasText: 'Text eins' })).toBeVisible();
  });

  test('history keeps earlier states and restores one', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Verlauf', 'erste Fassung');
    await editor(page).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' und mehr');
    await expect(rows(page).filter({ hasText: 'und mehr' })).toBeVisible();
    await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
    await page.getByRole('menuitem', { name: 'Verlauf', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Frühere Stände' });
    await expect(dialog.getByRole('listitem')).toHaveCount(1);
    await expect(dialog.getByText('erste Fassung')).toBeVisible();
    await dialog.getByRole('button', { name: 'Diesen Stand wiederherstellen' }).click();
    await expect(editor(page)).toHaveText('erste Fassung');
  });

  test('a deleted page comes back from the trash', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Flüchtig', 'bald weg');
    await page.getByRole('button', { name: 'Löschen' }).click();
    await expect(rows(page).filter({ hasText: 'bald weg' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Papierkorb' }).click();
    const dialog = page.getByRole('dialog', { name: 'Gelöschte Seiten' });
    await expect(dialog.getByText('Flüchtig')).toBeVisible();
    await dialog.getByRole('button', { name: 'Wiederherstellen' }).click();
    await expect(dialog.getByText('Der Papierkorb ist leer.')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(rows(page).filter({ hasText: 'bald weg' })).toBeVisible();
  });

  test('Alt+N opens a new page, Alt+Z the scratch pad; sorting by title orders the list', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Zebra', 'gestreift');
    await page.keyboard.press('Alt+n');
    await expect(page.getByLabel('Titel der Seite')).toHaveValue('');
    await page.getByLabel('Titel der Seite').fill('Apfel');
    await page.keyboard.press('Enter');
    await page.keyboard.type('rund');
    await expect(rows(page).filter({ hasText: 'rund' })).toBeVisible();
    await page.keyboard.press('Alt+z');
    await expect(page.getByRole('heading', { name: 'Schmierzettel', level: 2 })).toBeVisible();

    await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
    await page.getByRole('menuitemcheckbox', { name: 'Titel' }).click();
    const titles = await rows(page)
      .locator('span:not(:has(span))')
      .filter({ hasText: /^(Apfel|Zebra)$/ })
      .allTextContents();
    expect(titles).toEqual(['Apfel', 'Zebra']);
  });

  test('a selection of the scratch pad moves into a new page', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await editor(page).click();
    await page.keyboard.type('Einkauf Brot');
    await page.keyboard.press('Shift+Home');
    await page.getByRole('button', { name: 'In neue Seite verschieben' }).click();
    await expect(editor(page)).toContainText('Einkauf Brot');
    await expect(page.getByLabel('Titel der Seite')).toHaveValue('');
    await expect(rows(page).filter({ hasText: 'Einkauf Brot' })).toBeVisible();
  });
});

// @desktop: list and page side by side
test.describe('notebook (links, search, export, import, to-do)', { tag: '@desktop' }, () => {
  const rows = (page: Page) => page.getByTestId('note-row');
  async function addPage(page: Page, title: string, text: string) {
    await page.locator('[data-page-action]').click();
    await expect(editor(page)).toBeVisible(); // the editor loads lazily
    await page.getByLabel('Titel der Seite').fill(title);
    await page.keyboard.press('Enter');
    await page.keyboard.type(text);
    await expect(page.getByText('Gespeichert')).toBeVisible();
  }

  test('[[ links pages, a click opens the target, the target lists its backlinks', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Zielseite', 'Inhalt des Ziels');
    await addPage(page, 'Startseite', 'Siehe');
    await editor(page).click();
    await page.keyboard.press('End');
    await page.keyboard.type(' [[Ziel');
    await expect(page.getByRole('option', { name: 'Zielseite' })).toBeVisible();
    await page.keyboard.press('Enter');
    const link = editor(page).locator('.wikilink');
    await expect(link).toHaveText('Zielseite');
    await expect(rows(page).filter({ hasText: '[[' })).toHaveCount(0); // stored as a link, shown as text
    await link.click();
    await expect(page.getByLabel('Titel der Seite')).toHaveValue('Zielseite');
    const back = page.getByRole('navigation', { name: 'Verweise auf diese Seite' });
    await expect(back.getByRole('button', { name: 'Startseite' })).toBeVisible();
    await back.getByRole('button', { name: 'Startseite' }).click();
    await expect(page.getByLabel('Titel der Seite')).toHaveValue('Startseite');
  });

  test('an unknown link creates its page when clicked', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Anfang', 'Weiter bei [[Neues Ziel]] ');
    await editor(page).locator('.wikilink').click();
    await expect(page.getByLabel('Titel der Seite')).toHaveValue('Neues Ziel');
    await expect(rows(page).filter({ hasText: 'Neues Ziel' }).first()).toBeVisible();
  });

  test('searching shows the text around the hit', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(
      page,
      'Beete',
      `${'Erde lockern, '.repeat(8)}dann Gurken säen ${'und gießen. '.repeat(8)}`,
    );
    await page.getByRole('button', { name: 'Notizen durchsuchen' }).click();
    await page.getByRole('searchbox').fill('gurken');
    const row = rows(page).filter({ hasText: 'Beete' });
    await expect(row).toContainText('dann Gurken säen');
    await expect(row).toContainText('…');
  });

  test('a page exports as Markdown with its title', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Exportseite', 'Inhalt zum Mitnehmen');
    await page.getByTestId('notes-export').click();
    const dialog = page.getByRole('dialog', { name: 'Exportieren' });
    const download = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Markdown (.md)' }).click();
    const file = await download;
    expect(file.suggestedFilename()).toBe('Exportseite.md');
    const path = await file.path();
    const { readFileSync } = await import('node:fs');
    expect(readFileSync(path, 'utf8')).toContain('# Exportseite\n\nInhalt zum Mitnehmen');
  });

  test('the PDF view prints from a sandboxed frame that runs no script', async ({ page }) => {
    const logs: string[] = [];
    page.on('console', (m) => logs.push(m.text()));
    await enable(page, 'notes');
    await ready(page, '/notes');
    await addPage(page, 'Druckseite', 'Inhalt zum Drucken');
    // count the frame's print() calls from the app side; the real print() still runs (and the browser
    // would say so if the sandbox swallowed it)
    await page.evaluate(() => {
      const own = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
        configurable: true,
        get(this: HTMLIFrameElement) {
          const win = own.get!.call(this) as (Window & { counted?: true }) | null;
          if (win && !win.counted) {
            const print = win.print.bind(win);
            win.counted = true;
            win.print = () => {
              (window as Window & { printed?: number }).printed =
                ((window as Window & { printed?: number }).printed ?? 0) + 1;
              print();
            };
          }
          return win;
        },
      });
    });
    await page.getByTestId('notes-export').click();
    await page
      .getByRole('dialog', { name: 'Exportieren' })
      .getByRole('button', { name: 'PDF (Druckansicht)' })
      .click();
    const frame = page.locator('iframe[aria-hidden="true"][sandbox]');
    await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin allow-modals');
    await expect(frame).toHaveAttribute('srcdoc', /Content-Security-Policy/);
    await expect(
      page.frameLocator('iframe[sandbox]').getByText('Inhalt zum Drucken'),
    ).toBeAttached();
    await expect
      .poll(() => page.evaluate(() => (window as Window & { printed?: number }).printed))
      .toBe(1);
    expect(logs.join('\n')).not.toMatch(/Ignored call to 'print\(\)'/);
  });

  test('import takes several files and a folder (folder = notebook), duplicates are skipped', async ({
    page,
  }, info) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    const { mkdirSync, writeFileSync } = await import('node:fs');
    const dir = info.outputPath('Reisen');
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/Rom.md`, '# Rom\n\nColosseum besuchen');
    writeFileSync(`${dir}/Packliste.txt`, 'Socken\nZahnbürste');

    await page.getByTestId('notes-import').click();
    const dialog = page.getByRole('dialog', { name: 'Dateien importieren' });
    await dialog.locator('input[type=file][webkitdirectory]').setInputFiles(dir);
    await expect(dialog.getByRole('status')).toContainText('2 Seiten, 1 Notizbuch');
    await dialog.getByRole('button', { name: 'Importieren' }).click();
    await expect(page.getByRole('button', { name: /^Reisen\s*2$/ })).toBeVisible();
    await page.getByRole('button', { name: /^Reisen\s*2$/ }).click();
    await expect(rows(page).filter({ hasText: 'Colosseum besuchen' })).toBeVisible();

    // The same folder again: nothing new.
    await page.getByTestId('notes-import').click();
    await page
      .getByRole('dialog', { name: 'Dateien importieren' })
      .locator('input[type=file][webkitdirectory]')
      .setInputFiles(dir);
    await expect(page.getByRole('dialog', { name: 'Dateien importieren' })).toContainText(
      '2 doppelte Seiten',
    );
  });

  test('the link field of the selection toolbar takes the focus when it opens', async ({
    page,
  }) => {
    await enable(page, 'notes');
    await ready(page, '/notes?new=1');
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('Nemo');
    await page.keyboard.press('Shift+Home');
    await page.getByRole('button', { name: 'Link', exact: true }).click();
    const field = page.getByRole('textbox', { name: 'Adresse des Links' });
    await expect(field).toBeFocused();
    await page.keyboard.type('https://example.org');
    await page.keyboard.press('Enter');
    await expect(editor(page).getByRole('link', { name: 'Nemo' })).toHaveAttribute(
      'href',
      'https://example.org',
    );
  });

  test('a selected checklist item becomes a to-do', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes?new=1');
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('- [ ] Fahrrad ölen');
    await page.keyboard.press('Shift+Home');
    await page.getByRole('button', { name: 'Als ToDo übernehmen' }).click();
    await expect(page.getByText('Als ToDo übernommen.')).toBeVisible();
    await ready(page, '/todos');
    await expect(page.getByText('Fahrrad ölen').first()).toBeVisible();
  });
});

test.describe('phone viewport', () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test('list first, tap opens the page, back returns', async ({ page }) => {
    await enable(page, 'notes');
    await ready(page, '/notes');
    const list = page.getByRole('navigation', { name: 'Seiten' });
    await expect(list).toBeVisible();
    // Phone: the plus of the bottom bar is the page's entry ("Neue Seite"). Until the page has registered it, the
    // plus is the general capture ("Neu: Notizen"); a tap in that moment opens the capture sheet instead.
    const plus = page.getByTestId('bottom-plus');
    await expect(plus).toHaveAccessibleName('Neu: Seite');
    await plus.click();
    // The editor loads lazily and takes the focus once it is there: typed before that, the keys reach the page, and the
    // "n" of "Unterwegs" is the shortcut of the quick capture, whose sheet then covered "Zurück zur Liste" (flaky).
    await expect(editor(page)).toBeFocused();
    await page.keyboard.type('Unterwegs notiert');
    await expect(page.getByText('Gespeichert')).toBeVisible();
    await page.getByRole('button', { name: 'Zurück zur Liste' }).click();
    await expect(list.getByText('Unterwegs notiert').first()).toBeVisible();
  });
});

test('paragraph margins stay out of lists and tasks, and the row menu keeps a gap to the edge', async ({
  page,
  isMobile,
}) => {
  await enable(page, 'notes');
  await ready(page, '/notes?new=1');
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type('- eins');
  await page.keyboard.press('Enter');
  await page.keyboard.type('zwei');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('[ ] Aufgabe');
  const task = editor(page).locator('ul[data-type="taskList"] li');
  await expect(task).toHaveCount(1);

  const m = await editor(page).evaluate((root) => {
    const items = root.querySelectorAll('ul:not([data-type="taskList"]) > li');
    const p = items[0].querySelector('p') as HTMLElement;
    const r1 = items[0].getBoundingClientRect();
    const r2 = items[1].getBoundingClientRect();
    const box = root.querySelector('ul[data-type="taskList"] li input') as HTMLElement;
    const text = root.querySelector('ul[data-type="taskList"] li > div > p') as HTMLElement;
    const mid = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    return {
      pMargin: getComputedStyle(p).marginBottom,
      itemGap: r2.top - r1.bottom,
      taskDelta: Math.abs(mid(box) - mid(text)),
    };
  });
  expect(m.pMargin).toBe('0px');
  expect(m.itemGap).toBeLessThan(12);
  expect(m.taskDelta).toBeLessThan(4);

  // Phone: the list is a separate view, so the row menu is only checked on desktop.
  if (!isMobile) {
    await expect(page.getByText('Gespeichert')).toBeVisible();
    const gap = await page
      .getByRole('button', { name: 'Seite: weitere Aktionen' })
      .first()
      .evaluate((btn) => {
        const row = btn.closest('[data-testid=note-row]') as HTMLElement;
        return row.getBoundingClientRect().right - btn.getBoundingClientRect().right;
      });
    expect(gap).toBeGreaterThanOrEqual(4);
  }
});
