import { expect, test, type Page } from '@playwright/test';
import { audit, enable, fake, fakeCalls, fakeGet } from './exchangeHelpers';

/**
 * Device exchange, files (package 2c), against the fake shell: drop, progress, withdrawing,
 * a dangerous file, _Annehmen_, paused, asking (large / daily), waiting + withdraw, a withdrawn
 * prompt disappearing, and the phone's picker, share and save.
 */

const card = (page: Page, name: string) =>
  page.getByTestId('exchange-file').filter({ hasText: name.slice(-8) });

/** „Datei“: the head's button on a wide window, the bottom bar's plus („Neu: Datei“) on a narrow one. */
const pickButton = (page: Page) =>
  page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible');

async function pcOn(page: Page) {
  await enable(page, 'desktop');
  await page.goto('/exchange');
  await page.getByRole('button', { name: 'Austausch einschalten' }).click();
  await expect(page.getByTestId('exchange-device')).toContainText('erreichbar');
}

/** Drops files on the page as Explorer would (an HTML5 drop with `File` objects). */
async function drop(page: Page, names: string[]) {
  await page.getByTestId('exchange-drop').evaluate((el, list) => {
    const data = new DataTransfer();
    for (const n of list) data.items.add(new File(['x'], n));
    el.dispatchEvent(
      new DragEvent('dragover', { dataTransfer: data, bubbles: true, cancelable: true }),
    );
    el.dispatchEvent(
      new DragEvent('drop', { dataTransfer: data, bubbles: true, cancelable: true }),
    );
  }, names);
}

test('PC: a dropped file shows its progress, arrives, and one being sent can be withdrawn', async ({
  page,
}) => {
  await pcOn(page);
  await fake(page, 'setStepMs', 600);
  await drop(page, ['Quartalsbericht-2026-final-wirklich.pdf']);
  const sent = card(page, 'wirklich.pdf');
  // the name is cut in the middle: the end with its extension always shows
  await expect(sent).toContainText('wirklich.pdf');
  await expect(sent).toContainText(/Wird gesendet … \d+ %/);
  await expect(sent.getByRole('img', { name: /^Fortschritt: .*wirklich\.pdf/ })).toBeVisible();
  await expect(sent).toContainText('Angekommen', { timeout: 10_000 });
  await audit(page, 'sent file');

  // cancelled while it streams: withdrawn, and the card goes quietly
  await fake(page, 'setStepMs', 3000);
  await drop(page, ['Video.mp4']);
  const video = card(page, 'Video.mp4');
  await expect(video).toContainText('Wird gesendet');
  await video.getByRole('button', { name: 'Zurückziehen' }).click();
  await expect(video).toHaveCount(0);

  // too large to send: said calmly, nothing queued
  await drop(page, ['huge.iso']);
  await expect(page.getByTestId('exchange-file-note')).toHaveText(
    'Eine Datei ist zu groß zum Senden (höchstens 4 GB).',
  );
});

test('PC: received image with preview, a dangerous file only in its folder, a trailing _ explained', async ({
  page,
}) => {
  await pcOn(page);
  await fake(page, 'fileArrives', 'Urlaub-am-See.jpg', 3_000_000);
  const photo = card(page, 'See.jpg');
  await expect(photo).toContainText('vom Handy · Bild');
  await expect(photo.getByRole('img', { name: 'Vorschau von Urlaub-am-See.jpg' })).toBeVisible({
    timeout: 10_000,
  });
  await photo.getByRole('button', { name: 'Öffnen: Urlaub-am-See.jpg' }).click();
  await photo.getByRole('button', { name: 'Im Ordner zeigen: Urlaub-am-See.jpg' }).click();
  const token = await fakeGet(page, 'last');
  await expect.poll(async () => (await fakeCalls(page)).open).toEqual([token]);

  await fake(page, 'fileArrives', 'setup.exe', 40_000);
  const exe = card(page, 'setup.exe');
  await expect(exe).toContainText(
    'Diese Datei öffnet Nemo nicht. Öffne sie nur, wenn du sie selbst geschickt hast.',
    { timeout: 10_000 },
  );
  await expect(exe.getByRole('button', { name: /^Öffnen/ })).toHaveCount(0);
  await expect(exe.getByRole('button', { name: /Im Ordner zeigen/ })).toBeVisible();

  await fake(page, 'fileArrives', 'Startseite.url_', 200);
  await expect(card(page, '.url_')).toContainText('Nemo hat ein „_“ an den Namen gehängt', {
    timeout: 10_000,
  });
  await audit(page, 'received files');
});

test('PC: large and daily files ask first, one or all at once; paused and withdrawn stay calm', async ({
  page,
}) => {
  await pcOn(page);
  await fake(page, 'fileArrives', 'Film.mp4', 300 * 1024 * 1024);
  const film = card(page, 'Film.mp4');
  await expect(film).toContainText('Größer als 100 MB. Annehmen?');
  // one asks: no group line
  await expect(page.getByRole('button', { name: /^Alle \d+ annehmen$/ })).toHaveCount(0);
  await film.getByRole('button', { name: 'Annehmen' }).click();
  await expect(film).toContainText('300 MB');
  await expect(film).not.toContainText('Annehmen?', { timeout: 10_000 });

  await fake(page, 'fileArrives', 'Fotos-1.zip', 5_000_000, 'daily');
  await fake(page, 'fileArrives', 'Fotos-2.zip', 5_000_000, 'daily');
  await expect(card(page, 'Fotos-1.zip')).toContainText(
    'Heute kam von diesem Gerät schon mehr als 1 GB. Annehmen?',
  );
  await expect(page.getByText('2 Dateien warten auf deine Antwort.')).toBeVisible();
  await audit(page, 'asking');
  await page.getByRole('button', { name: 'Alle 2 annehmen' }).click();
  await expect(page.getByRole('button', { name: 'Alle 2 annehmen' })).toHaveCount(0);
  await expect(card(page, 'Fotos-2.zip')).not.toContainText('Annehmen?', { timeout: 10_000 });

  // a cut connection: paused, named by the other device; no time promised
  const paused = await fakeGet(page, 'fileArrives', 'Kurs.pdf', 200 * 1024 * 1024);
  await fake(page, 'setFileState', paused, 'paused');
  await expect(card(page, 'Kurs.pdf')).toContainText(
    'Pausiert – geht weiter, sobald dein Handy wieder da ist.',
  );

  // a prompt whose offer went away disappears without a word
  const gone = await fakeGet(page, 'fileArrives', 'Weg.mov', 400 * 1024 * 1024);
  await expect(card(page, 'Weg.mov')).toBeVisible();
  await fake(page, 'setFileState', gone, 'withdrawn');
  await expect(card(page, 'Weg.mov')).toHaveCount(0);
});

test('PC: a phone on the older version waits; one click withdraws; a gone file asks to choose again', async ({
  page,
}) => {
  await pcOn(page);
  await fake(page, 'setConnected', false);
  await fake(page, 'pickNext', ['Plan.pdf']);
  await pickButton(page).click();
  const plan = card(page, 'Plan.pdf');
  await expect(plan).toContainText('Geht raus, sobald Nemo auf deinem Handy offen ist.');
  // the phone (2b-2) cannot answer a 2c offer: it waits, calmly
  await fake(page, 'setFileState', await fakeGet(page, 'last'), 'waiting');
  await expect(plan).toContainText('Wartet auf dein Handy.');
  await plan.getByRole('button', { name: 'Zurückziehen' }).click();
  await expect(plan).toHaveCount(0);

  await fake(page, 'pickNext', ['gone-Notiz.txt']);
  await pickButton(page).click();
  await fake(page, 'setFileState', await fakeGet(page, 'last'), 'failed', 'changed');
  const changed = card(page, 'Notiz.txt');
  await expect(changed).toContainText('Die Datei hat sich beim Senden geändert.');
  await fake(page, 'pickNext', ['Notiz-neu.txt']);
  await changed.getByRole('button', { name: 'Nochmal senden' }).click();
  await expect(page.getByTestId('exchange-file-note')).toHaveText(
    'Die Datei ist nicht mehr da – wähle sie nochmal aus.',
  );
  // the dialog opened again
  await expect(card(page, 'Notiz-neu.txt')).toBeVisible();
  await audit(page, 'waiting');
});

test('phone: the plus picks a file for the PC; a received one can be shared and saved', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await enable(page, 'android');
  await page.goto('/exchange');
  await fake(page, 'pickNext', ['Scan.pdf']);
  await expect(page.getByTestId('bottom-plus')).toHaveAccessibleName('Neu: Datei');
  await pickButton(page).click();
  await expect(card(page, 'Scan.pdf')).toContainText('Angekommen', { timeout: 10_000 });

  await fake(page, 'fileArrives', 'Ticket.pdf', 120_000);
  const ticket = card(page, 'Ticket.pdf');
  await expect(ticket).toContainText('vom PC · Datei');
  await ticket.getByRole('button', { name: 'Teilen' }).click();
  await ticket.getByRole('button', { name: 'Speichern unter …' }).click();
  await expect.poll(async () => (await fakeCalls(page)).save.length).toBe(1);
  expect((await fakeCalls(page)).share).toHaveLength(1);
  await expect(ticket.getByRole('button', { name: /^Öffnen/ })).toHaveCount(0);
  await audit(page, 'phone files');
  await ticket.getByRole('button', { name: 'Entfernen: Ticket.pdf' }).click();
  await expect(ticket).toHaveCount(0);
});
