import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (_cmd: string, _args?: unknown): Promise<unknown> => undefined),
  listen: vi.fn(async (_name: string, _cb: () => void) => () => undefined),
  channels: [] as { onmessage?: (e: unknown) => void }[],
}));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: mocks.invoke,
  Channel: class {
    onmessage: ((e: unknown) => void) | undefined;
    constructor() {
      mocks.channels.push(this);
    }
  },
}));
vi.mock('@tauri-apps/api/event', () => ({ listen: mocks.listen }));

import { createExchange } from './exchange';

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.channels.length = 0;
});

describe('exchange bridge', () => {
  it('is the stub where there is no home-network channel', async () => {
    const ex = createExchange(null);
    expect(ex.side).toBeNull();
    await expect(ex.status()).rejects.toThrow('unsupported');
    expect(await ex.take()).toEqual({ items: [], answers: [] });
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('PC: sends, takes, confirms and asks for grants through its own commands', async () => {
    const ex = createExchange('pc');
    await ex.send('aa', { id: '01'.repeat(16), kind: 'link', body: 'https://example.org' });
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_send', {
      peer: 'aa',
      id: '01'.repeat(16),
      kind: 'link',
      body: 'https://example.org',
    });
    await ex.setDevice('aa', true, false);
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_set_device', {
      id: 'aa',
      on: true,
      paused: false,
    });
    await ex.confirm([{ peer: 'aa', id: 'x' }]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_confirm', {
      items: [{ peer: 'aa', id: 'x' }],
      answers: [],
    });
    mocks.invoke.mockRejectedValueOnce('cancelled');
    await expect(ex.setEnabled(true)).rejects.toThrow('cancelled');
    await expect(ex.open(() => {})).rejects.toThrow('unsupported');
  });

  it('phone: opens a session; its channel goes quiet once the session is over', async () => {
    const ex = createExchange('phone');
    mocks.invoke.mockResolvedValueOnce(7);
    const events: unknown[] = [];
    const s = await ex.open((e) => events.push(e));
    const channel = mocks.channels[0]!;
    channel.onmessage?.({ type: 'received', session: 7 });
    channel.onmessage?.({ type: 'closed', session: 7, reason: 'limit', minutes: 12 });
    channel.onmessage?.({ type: 'received', session: 7 });
    expect(events).toEqual([
      { type: 'received' },
      { type: 'closed', reason: 'limit', minutes: 12 },
    ]);
    await s.send({ id: 'ab', kind: 'text', body: 'hallo' });
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_client_send', {
      session: 7,
      id: 'ab',
      kind: 'text',
      body: 'hallo',
    });
    await s.ping();
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_client_ping', { session: 7 });
    await expect(ex.status()).rejects.toThrow('unsupported');
    // a failed open leaves its channel quiet too
    mocks.invoke.mockRejectedValueOnce('exchange-off');
    const later: unknown[] = [];
    await expect(ex.open((e) => later.push(e))).rejects.toThrow('exchange-off');
    mocks.channels[1]!.onmessage?.({ type: 'received', session: 8 });
    expect(later).toEqual([]);
  });

  it('files: listed without paths, file notes forwarded, the phone queues by token', async () => {
    const pc = createExchange('pc');
    mocks.invoke.mockResolvedValueOnce({ files: [{ token: 't1' }] });
    expect(await pc.files()).toEqual([{ token: 't1' }]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_status', undefined);
    const heard: unknown[] = [];
    pc.onFile((token, progress) => heard.push([token, progress]));
    const [name, cb] = mocks.listen.mock.calls.at(-1)!;
    expect(name).toBe('exchange://file');
    (cb as unknown as (e: { payload: unknown }) => void)({
      payload: { token: 't1', progress: true },
    });
    expect(heard).toEqual([['t1', true]]);
    await expect(pc.sendFile('a'.repeat(32))).rejects.toThrow('unsupported');

    const phone = createExchange('phone');
    mocks.invoke.mockResolvedValueOnce(9);
    const events: unknown[] = [];
    await phone.open((e) => events.push(e));
    expect(mocks.invoke).toHaveBeenLastCalledWith(
      'exchange_client_open',
      expect.objectContaining({ lang: expect.stringMatching(/^(de|en)$/) }),
    );
    mocks.channels.at(-1)!.onmessage?.({ type: 'file', session: 9, token: 't2', progress: false });
    expect(events).toEqual([{ type: 'file', token: 't2', progress: false }]);
    mocks.invoke.mockResolvedValueOnce('t3');
    expect(await phone.sendFile('c'.repeat(32))).toBe('t3');
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_client_send_file', {
      token: 'c'.repeat(32),
    });
    mocks.invoke.mockResolvedValueOnce([]);
    expect(await phone.files()).toEqual([]);
    expect(mocks.invoke).toHaveBeenLastCalledWith('exchange_client_files', undefined);
  });
});
