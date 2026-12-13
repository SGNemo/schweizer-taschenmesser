import { expect, test, type Page } from '@playwright/test';
import { showPreview } from './helpers';

/**
 * E-Mail (desktop only, preview) without a network: no mailbox connected, and the invented demo mails of
 * `modules/mail/seed.ts` written straight into the device-local cache tables (the page shows them when no
 * account is connected). The full demo flows live in `seed/mail.seed.spec.ts`.
 */

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  await showPreview(page);
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
});

/** The subject cell of a list row (the preview line repeats words of the text). */
const subject = (page: Page, text: string) => page.getByText(text, { exact: true });

const ME = { name: 'Du', email: 'test@example.org' };

interface DemoMail {
  id: string;
  from: { name: string; email: string };
  subject: string;
  text: string;
  at: number;
  unread: boolean;
}

const MAILS: DemoMail[] = [
  {
    id: 'e2e-t1',
    from: { name: 'Anna Beispiel', email: 'anna@example.org' },
    subject: 'Wochenende?',
    text: 'Hast du am Samstag Zeit für einen Spaziergang? Anna',
    at: new Date('2026-09-29T08:30:00').getTime(),
    unread: true,
  },
  {
    id: 'e2e-t2',
    from: { name: 'Stadtwerke Musterstadt', email: 'rechnung@example.org' },
    subject: 'Ihre Jahresabrechnung',
    text: 'Guten Tag, Ihre Jahresabrechnung liegt bereit. Ihre Stadtwerke',
    at: new Date('2026-09-28T17:00:00').getTime(),
    unread: false,
  },
];

/** Turns the module on and writes the demo threads and their messages into the cache tables. */
async function enableMailWithDemo(page: Page, withDemo: boolean) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    ([mails, me, demo]) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const envelope = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const tx = db.transaction(['_modules', 'mail_thread', 'mail_body'], 'readwrite');
          tx.objectStore('_modules').put({
            id: 'mail',
            enabled: true,
            dataPolicy: null,
            ...envelope,
          });
          if (demo)
            for (const m of mails) {
              tx.objectStore('mail_thread').put({
                id: `demo|${m.id}`,
                accountKey: 'demo',
                threadId: m.id,
                sortKey: m.at,
                unread: m.unread,
                inbox: true,
                demo: {
                  from: m.from,
                  subject: m.subject,
                  snippet: m.text.slice(0, 80),
                  messageCount: 1,
                  hasAttachment: false,
                  labelIds: ['INBOX'],
                  personal: true,
                  lastMessageId: `${m.id}-m1`,
                },
                ...envelope,
              });
              tx.objectStore('mail_body').put({
                id: `demo|${m.id}-m1`,
                accountKey: 'demo',
                messageId: `${m.id}-m1`,
                threadId: m.id,
                sortKey: m.at,
                demo: { from: m.from, to: [me], subject: m.subject, date: m.at, text: m.text },
                ...envelope,
              });
            }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    [MAILS, ME, withDemo] as const,
  );
}

test('no mailbox connected: the page says so and leads to the connections', async ({ page }) => {
  await enableMailWithDemo(page, false);
  await page.goto('/mail');
  await expect(page.locator('main h1')).toHaveText('E-Mail');
  const empty = page.getByTestId('mail-empty');
  await expect(empty).toContainText('Noch kein Mail-Konto verbunden');
  await empty.getByRole('link', { name: 'Zu den Verbindungen' }).click();
  await expect(page).toHaveURL(/\/settings\/connections/);
});

test('demo mails: listed with the unread one marked, opened in a sandbox, back to the list', async ({
  page,
}) => {
  await enableMailWithDemo(page, true);
  await page.goto('/mail');
  await expect(page.getByText('Beispiel-Mails (Testdaten)')).toBeVisible();
  await expect(subject(page, 'Wochenende?')).toBeVisible();
  await expect(subject(page, 'Ihre Jahresabrechnung')).toBeVisible();
  await expect(page.getByTestId('mail-unread-dot')).toHaveCount(1);

  await subject(page, 'Wochenende?').click();
  const frame = page.getByTitle(/Inhalt der Mail/);
  await expect(frame).toHaveAttribute('sandbox', 'allow-same-origin');
  await expect(
    page.frameLocator('iframe[title^="Inhalt der Mail"]').getByText(/Spaziergang/),
  ).toBeVisible();

  // Back to the list: the thread heading goes first, then the subject is the list row only.
  await page.getByRole('button', { name: 'Zur Liste' }).click();
  await expect(page.getByRole('heading', { name: 'Wochenende?' })).toHaveCount(0);
  await expect(subject(page, 'Ihre Jahresabrechnung')).toBeVisible();
});

test('demo mails: the search narrows the list and says when nothing matches', async ({ page }) => {
  await enableMailWithDemo(page, true);
  await page.goto('/mail');
  await expect(subject(page, 'Ihre Jahresabrechnung')).toBeVisible();

  const search = page.getByRole('combobox', { name: 'Suchen', exact: true });
  await search.fill('Jahresabrechnung');
  await search.press('Enter');
  await expect(subject(page, 'Ihre Jahresabrechnung')).toBeVisible();
  await expect(subject(page, 'Wochenende?')).toHaveCount(0);

  await search.fill('gibtesnicht');
  await search.press('Enter');
  await expect(page.getByText('Nichts dazu gefunden.')).toBeVisible();
});
