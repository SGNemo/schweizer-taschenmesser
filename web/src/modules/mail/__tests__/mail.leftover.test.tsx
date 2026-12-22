// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { MailAccountRef } from '@/core/mail/types';
import { useUiStore } from '@/stores/ui';

const sendMock = vi.fn();
vi.mock('@/core/mail/service', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  mailSend: (...a: unknown[]) => sendMock(...a),
  mailDeleteDraft: vi.fn(),
}));

import { PendingSendBar } from '../components/PendingSendBar';
import { emptyCompose } from '../composeState';
import { PENDING_KEY } from '../pendingKey';
import {
  queueSend,
  resetPendingSends,
  restorePendingSends,
  sendNow,
  usePendingSends,
  withdraw,
} from '../pendingSend';
import { reopenWindow } from '../pendingStore';

const account: MailAccountRef = {
  key: 'google',
  connectorId: 'google',
  features: ['mail', 'mail-modify', 'mail-send'],
};
const state = emptyCompose({
  to: 'Anna <anna@example.org>',
  subject: 'Hallo',
  text: 'Ein langer Text',
  attachments: [{ filename: 'a.bin', mime: 'application/pdf', data: new Uint8Array([1, 2, 250]) }],
});
const kept = async () => (await getMeta<{ sending?: true; endsAt: number }[]>(PENDING_KEY)) ?? [];

/** The app closes (memory gone, timers dead) and starts again, long after the window. */
async function restart(): Promise<void> {
  resetPendingSends();
  reopenWindow();
  await setMeta(
    PENDING_KEY,
    (await kept()).map((k) => ({ ...k, endsAt: 0 })),
  );
}

beforeEach(async () => {
  sendMock.mockReset().mockResolvedValue({ id: 's', threadId: 't1' });
  await setMeta(PENDING_KEY, []);
  useUiStore.setState({ toasts: [] });
});
afterEach(() => resetPendingSends());

describe('the app is closed within the send window', () => {
  it('the text and its attachment are back after the next start, nothing is sent by itself', async () => {
    queueSend(account, state);
    await waitFor(async () => expect(await kept()).toHaveLength(1));
    expect(JSON.stringify(await kept())).not.toContain('langer Text'); // sealed
    await restart();
    expect(await restorePendingSends()).toBe(1);
    const reopened = vi.fn();
    render(<PendingSendBar onReopen={reopened} />);
    expect(screen.getByText(/an Anna wurde nicht gesendet/)).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
    expect(reopened).toHaveBeenCalledWith(state, account);
    await waitFor(async () => expect(await kept()).toEqual([]));
  });

  it('„Jetzt senden“ sends it once and forgets it', async () => {
    queueSend(account, state);
    await waitFor(async () => expect(await kept()).toHaveLength(1));
    await restart();
    await restorePendingSends();
    sendNow(usePendingSends.getState().items[0]!.id);
    await waitFor(async () => expect(await kept()).toEqual([]));
    expect(sendMock).toHaveBeenCalledTimes(1);
  });

  it('closed while the mail was going out: says that this is not known', async () => {
    sendMock.mockReturnValue(new Promise(() => undefined));
    sendNow(queueSend(account, state)!);
    await waitFor(async () => expect((await kept())[0]?.sending).toBe(true));
    await restart();
    await restorePendingSends();
    render(<PendingSendBar onReopen={vi.fn()} />);
    expect(screen.getByText(/Schau zuerst unter „Gesendet“ nach/)).toBeInTheDocument();
  });

  it('„Verwerfen“ can be taken back', async () => {
    queueSend(account, state);
    await waitFor(async () => expect(await kept()).toHaveLength(1));
    await restart();
    await restorePendingSends();
    render(<PendingSendBar onReopen={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
    await waitFor(async () => expect(await kept()).toEqual([]));
    act(() => useUiStore.getState().toasts[0]!.action!.run());
    expect(screen.getByText(/an Anna wurde nicht gesendet/)).toBeInTheDocument();
    await waitFor(async () => expect(await kept()).toHaveLength(1));
  });

  it('a mail still waiting in another window is left alone; sent or withdrawn mails leave nothing', async () => {
    queueSend(account, state, 60_000);
    await waitFor(async () => expect(await kept()).toHaveLength(1));
    const id = usePendingSends.getState().items[0]!.id;
    reopenWindow(); // another window looks
    expect(await restorePendingSends()).toBe(0);
    withdraw(id);
    await waitFor(async () => expect(await kept()).toEqual([]));
    sendNow(queueSend(account, state)!);
    await waitFor(async () => expect(await kept()).toEqual([]));
  });
});
