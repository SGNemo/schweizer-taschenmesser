// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import {
  createFakeExchange,
  readFakeClipboard,
  type FakeExchangeHooks,
} from '@/core/platform/fakeExchange';
import {
  clipboardService,
  createWebPlatform,
  SECRET_MARK_MS,
  sensitiveClipboard,
} from '@/core/platform/web';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { itemRepo } from '../repo';
import { ClipSend, SpaceLine } from '../routes/ClipSend';

const hooks = () => (globalThis as { __exchangeFake?: FakeExchangeHooks }).__exchangeFake!;

/** A phone whose clipboard is the fake's; `copied` is what Nemo itself put there. */
function phone() {
  const ex = createFakeExchange('phone');
  let board = '';
  const sensitive = sensitiveClipboard(
    {
      write: async (text) => {
        board = text;
      },
      read: async () => board,
      clear: async () => {
        board = '';
      },
    },
    { mark: true },
  );
  const clipboard = clipboardService(async () => undefined, sensitive, readFakeClipboard);
  setPlatform({ ...createWebPlatform(), exchange: ex, clipboard });
  return { ex, clipboard };
}

const cards = () =>
  itemRepo
    .active()
    .filter((r) => r.direction === 'out')
    .toArray();

/** Package 4: „Zwischenablage senden“ reads only on the tap and asks for what an app marked confidential. */
describe('sending the clipboard (phone)', () => {
  beforeEach(async () => {
    await db.table('exchange_item').clear();
    localStorage.clear();
  });
  afterEach(() => {
    hooks().setClipboard(null);
    setPlatform(createWebPlatform());
  });

  it('a plain text goes on the tap as a clipboard card – never a link card', async () => {
    const { ex } = phone();
    hooks().setClipboard('https://example.org/x');
    render(<ClipSend ex={ex} />);
    // nothing is read before the tap
    expect(await cards()).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    await waitFor(async () => expect(await cards()).toHaveLength(1));
    expect((await cards())[0]).toMatchObject({ kind: 'clip', body: 'https://example.org/x' });
  });

  it('confidential: asks first; „Nicht senden“ sends nothing, „Senden“ sends', async () => {
    const { ex } = phone();
    hooks().setClipboard('geheim 123', true);
    const user = userEvent.setup();
    render(<ClipSend ex={ex} />);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.sensitive)).toBeInTheDocument();
    // keyboard and screen reader land on the safe answer
    expect(screen.getByRole('button', { name: t.exchange.clip.cancel })).toHaveFocus();
    // the text itself is never shown
    expect(screen.queryByText(/geheim/)).toBeNull();
    await user.click(screen.getByRole('button', { name: t.exchange.clip.cancel }));
    expect(await screen.findByText(t.exchange.clip.cancelled)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: t.exchange.clip.send })).toHaveFocus(),
    );
    expect(await cards()).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    await user.click(await screen.findByRole('button', { name: t.exchange.clip.confirm }));
    await waitFor(async () => expect(await cards()).toHaveLength(1));
    expect((await cards())[0]).toMatchObject({ kind: 'clip', body: 'geheim 123' });
  });

  it('never offers what Nemo itself copied as a secret; an empty clipboard is said', async () => {
    const { ex, clipboard } = phone();
    await clipboard.writeSensitive('pa55wort', 30_000);
    hooks().setClipboard('pa55wort');
    const user = userEvent.setup();
    render(<ClipSend ex={ex} />);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.own)).toBeInTheDocument();
    hooks().setClipboard(null);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.empty)).toBeInTheDocument();
    expect(await cards()).toHaveLength(0);
    await clipboard.clearSensitive();
  });

  it('after a restart, a confidential clip within an hour of Nemo’s own secret copy is never sent', async () => {
    // the run that copied the secret is gone (Android ended it before its clear ran): only the time mark is left
    const before = sensitiveClipboard(
      {
        write: async () => undefined,
        read: async () => undefined,
        clear: async () => undefined,
      },
      { mark: true },
    );
    await before.writeSensitive('pa55wort', 30_000);
    const { ex } = phone();
    hooks().setClipboard('pa55wort', true);
    const user = userEvent.setup();
    render(<ClipSend ex={ex} />);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.own)).toBeInTheDocument();
    // nothing marked sensitive: another app's plain text goes
    hooks().setClipboard('Einkauf');
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    await waitFor(async () => expect(await cards()).toHaveLength(1));
    // an hour later the clipboard has been cleared by Android: a marked clip is another app's again
    localStorage.setItem('__tmSecretCopiedAt', String(now() - SECRET_MARK_MS - 1));
    hooks().setClipboard('PIN 1', true);
    await user.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.sensitive)).toBeInTheDocument();
    await before.clearSensitive();
  });

  it('without the mark (PC, browser) no time is kept and a leftover one is ignored', async () => {
    localStorage.setItem('__tmSecretCopiedAt', String(now()));
    const board = sensitiveClipboard({
      write: async () => undefined,
      read: async () => undefined,
      clear: async () => undefined,
    });
    expect(board.isOwnSensitive('PIN 1', true)).toBe(false);
    localStorage.clear();
    await board.writeSensitive('pa55wort', 30_000);
    expect(localStorage.getItem('__tmSecretCopiedAt')).toBeNull();
    await board.clearSensitive();
  });

  it('too long for a card: said, nothing cut', async () => {
    const { ex } = phone();
    hooks().setClipboard('ä'.repeat(9000));
    render(<ClipSend ex={ex} />);
    await userEvent.click(screen.getByRole('button', { name: t.exchange.clip.send }));
    expect(await screen.findByText(t.exchange.clip.tooLong)).toBeInTheDocument();
    expect(await cards()).toHaveLength(0);
  });

  it('where the clipboard cannot be read on a tap (the PC): no button', () => {
    setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('pc') });
    const { container } = render(<ClipSend ex={createFakeExchange('pc')} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('the phone says calmly when its 2 GB for received files get tight', async () => {
    const { ex } = phone();
    hooks().setUsed(1024 * 1024 * 1024);
    const { rerender } = render(<SpaceLine ex={ex} files={[]} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId('exchange-space')).toBeNull();
    hooks().setUsed(1900 * 1024 * 1024);
    rerender(
      <SpaceLine
        ex={ex}
        files={[
          {
            token: 'a'.repeat(32),
            peer: 'pc',
            id: 'b'.repeat(32),
            direction: 'in',
            name: 'x.jpg',
            size: 1,
            mime: '',
            risk: 'plain',
            state: 'done',
            reason: null,
            done: 1,
            at: 0,
          },
        ]}
      />,
    );
    expect(await screen.findByTestId('exchange-space')).toHaveTextContent('1,9 GB');
  });
});
