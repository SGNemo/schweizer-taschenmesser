// @vitest-environment jsdom
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { MailAccountRef, MailPage as ThreadPage, MailThreadSummary } from '@/core/mail/types';
import { useUiStore } from '@/stores/ui';
import { tMail } from '@/strings.mail';

// Races in the mail list: a newer `?open=` link wins over an older lookup, and a re-emitted account
// list keeps the pages loaded with „mehr laden“. Invented data only.
const account: MailAccountRef = { key: 'google', connectorId: 'google', email: 'me@example.org' };
const threadsMock =
  vi.fn<(ref: MailAccountRef, req: Record<string, unknown>) => Promise<ThreadPage>>();

vi.mock('@/core/mail/accounts', () => ({ listMailAccounts: async () => [account] }));
vi.mock('@/core/mail/service', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  mailLabels: async () => [],
  mailThreads: (ref: MailAccountRef, req: Record<string, unknown>) => threadsMock(ref, req),
  mailUnread: async () => 0,
}));

import { threadRepo } from '../repo';
import MailPage from '../routes/MailPage';
import { useMailbox } from '../useMailbox';

const summary = (id: string): MailThreadSummary => ({
  id,
  messageCount: 1,
  from: { name: 'Lisa Beispiel', email: 'lisa@example.org' },
  subject: `Betreff ${id}`,
  snippet: 'Vorschau',
  date: new Date(2026, 8, 29, 20, 5).getTime(),
  unread: false,
  labelIds: ['INBOX'],
  hasAttachment: false,
});

function Probe() {
  const loc = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="url">{loc.search}</output>
      <button type="button" onClick={() => void navigate('/mail?open=t2')}>
        second link
      </button>
    </>
  );
}

// Only the newest toast stays in the store: count the calls instead.
let toasted: string[] = [];
const notHereToasts = () => toasted.filter((m) => m === tMail.plan.notHere).length;

beforeEach(async () => {
  threadsMock.mockReset();
  threadsMock.mockResolvedValue({ threads: [] });
  vi.restoreAllMocks();
  toasted = [];
  const toast = useUiStore.getState().toast;
  useUiStore.setState({
    toasts: [],
    toast: (message, ...rest) => {
      toasted.push(message);
      return toast(message, ...rest);
    },
  });
  await db.table('mail_thread').clear();
});

describe('`?open=` link', () => {
  it('drops the answer of an older lookup: no toast for it, the newer link decides', async () => {
    const real = threadRepo.get.bind(threadRepo);
    let releaseFirst!: () => void;
    const spy = vi.spyOn(threadRepo, 'get').mockImplementation(async (id: string) => {
      if (id.endsWith('|t1')) {
        await new Promise<void>((r) => (releaseFirst = r));
        return undefined; // unknown: would toast „not here“
      }
      return real(id);
    });
    render(
      <MemoryRouter initialEntries={['/mail?open=t1']}>
        <MailPage />
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(spy).toHaveBeenCalledWith('google|t1'));
    act(() => screen.getByRole('button', { name: 'second link' }).click());
    await waitFor(() => expect(screen.getByTestId('url').textContent).not.toContain('open='));
    expect(notHereToasts()).toBe(1); // t2 is unknown too: exactly one toast, for t2
    act(() => releaseFirst());
    await new Promise((r) => setTimeout(r, 20));
    expect(notHereToasts()).toBe(1);
  });
});

describe('useMailbox', () => {
  it('keeps the pages loaded with „mehr laden“ when the account list re-emits the same account', async () => {
    threadsMock.mockImplementation(async (_ref, req) =>
      req.pageToken
        ? { threads: [summary('t2')] }
        : { threads: [summary('t1')], nextPageToken: 'p2' },
    );
    const { result, rerender } = renderHook(({ acc }) => useMailbox(acc, 'INBOX', ''), {
      initialProps: { acc: account },
    });
    await waitFor(() => expect(result.current.hasMore).toBe(true));
    act(() => result.current.loadMore());
    await waitFor(() => expect(result.current.threads.map((t) => t.id)).toEqual(['t1', 't2']));
    const calls = threadsMock.mock.calls.length;
    rerender({ acc: { ...account } });
    await new Promise((r) => setTimeout(r, 20));
    expect(result.current.threads.map((t) => t.id)).toEqual(['t1', 't2']);
    expect(threadsMock.mock.calls.length).toBe(calls);
  });
});
