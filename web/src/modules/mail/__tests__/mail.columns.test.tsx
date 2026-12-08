// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type {
  MailAccountRef,
  MailLabel,
  MailPage as ThreadPage,
  MailThreadSummary,
} from '@/core/mail/types';

/** The wide page (three columns): the folder rail with icons and the inbox count, the reading pane at rest. */
const account: MailAccountRef = { key: 'google', connectorId: 'google', email: 'me@example.org' };
let labels: MailLabel[] = [];
const threadsMock =
  vi.fn<(ref: MailAccountRef, req: Record<string, unknown>) => Promise<ThreadPage>>();

vi.mock('@/core/mail/accounts', () => ({ listMailAccounts: async () => [account] }));
vi.mock('@/core/mail/service', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  mailLabels: async () => labels,
  mailThreads: (ref: MailAccountRef, req: Record<string, unknown>) => threadsMock(ref, req),
  mailThread: vi.fn(),
  mailAttachment: vi.fn(),
  mailUnread: async () => 0,
  mailWebUrl: () => 'https://mail.google.com/mail/#all/t1',
}));

import MailPage from '../routes/MailPage';

const summary = (id: string, unread: boolean): MailThreadSummary => ({
  id,
  messageCount: 1,
  from: { name: 'Stadtwerke', email: 'rechnung@example.org' },
  subject: `Betreff ${id}`,
  snippet: 'Vorschau',
  date: Date.now(),
  unread,
  labelIds: unread ? ['INBOX', 'UNREAD'] : ['INBOX'],
  hasAttachment: false,
});

const view = () =>
  render(
    <MemoryRouter initialEntries={['/mail']}>
      <MailPage />
    </MemoryRouter>,
  );

beforeEach(async () => {
  // The window is wide: the three columns show (jsdom has no matchMedia of its own).
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 1200px'),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  labels = [
    { id: 'INBOX', name: 'INBOX', kind: 'system' },
    { id: 'Label_1', name: 'Belege', kind: 'user' },
  ];
  threadsMock.mockReset();
  threadsMock.mockResolvedValue({
    threads: [summary('t1', true), summary('t2', true), summary('t3', false)],
  });
  await db.table('mail_thread').clear();
  await db.table('mail_body').clear();
});
afterEach(() => vi.unstubAllGlobals());

describe('the folder rail', () => {
  it('gives every folder an icon and the inbox the unread count of the summary', async () => {
    view();
    const nav = await screen.findByRole('navigation', { name: /Ordner|Labels|Postfach/i });
    const inbox = within(nav).getByRole('button', { name: /Posteingang/ });
    const own = within(nav).getByRole('button', { name: /Belege/ });
    for (const b of [inbox, own]) expect(b.querySelector('svg')).not.toBeNull();
    await waitFor(() => expect(inbox).toHaveTextContent('2'));
    expect(own).not.toHaveTextContent(/\d/);
  });

  it('keeps the count a folder brings itself', async () => {
    labels = [{ id: 'INBOX', name: 'INBOX', kind: 'system', unread: 7 }];
    view();
    const inbox = await screen.findByRole('button', { name: /Posteingang/ });
    await waitFor(() => expect(inbox).toHaveTextContent('7'));
  });
});

describe('the reading pane at rest', () => {
  it('asks to pick a mail and names the keys', async () => {
    view();
    const pick = await screen.findByTestId('mail-pick');
    expect(pick).toHaveTextContent('Wähle eine Mail aus der Liste.');
    expect(pick).toHaveTextContent('J und K wählen eine Zeile, O öffnet sie.');
  });
});
