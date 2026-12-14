import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeExchange, FAKE_PEER, type FakeExchangeHooks } from './fakeExchange';

const hooks = () => (globalThis as { __exchangeFake?: FakeExchangeHooks }).__exchangeFake!;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('fake exchange (e2e builds)', () => {
  it('PC: queued items wait until module, grant and connection allow, then are answered', async () => {
    const pc = createFakeExchange('pc');
    const s = await pc.status();
    expect(s.enabled).toBe(false);
    expect(s.devices).toHaveLength(1);
    expect(s.devices[0]).toMatchObject({ id: FAKE_PEER, on: false });
    const item = { id: 'a'.repeat(32), kind: 'text' as const, body: 'x' };
    await pc.send(FAKE_PEER, item);
    vi.advanceTimersByTime(1000);
    expect((await pc.status()).queued).toHaveLength(1);
    await pc.setEnabled(true);
    hooks().setConnected(false);
    await pc.setDevice(FAKE_PEER, true, false);
    vi.advanceTimersByTime(1000);
    expect((await pc.status()).queued).toHaveLength(1);
    const heard = vi.fn();
    pc.onChanged(heard);
    hooks().setConnected(true);
    vi.advanceTimersByTime(400);
    expect(heard).toHaveBeenCalled();
    const { answers } = await pc.take();
    expect(answers).toEqual([{ peer: FAKE_PEER, id: item.id, state: 'delivered' }]);
    // answers stay until confirmed
    expect((await pc.take()).answers).toHaveLength(1);
    await pc.confirm([], [{ peer: FAKE_PEER, id: item.id }]);
    expect((await pc.take()).answers).toHaveLength(0);
    await expect(
      pc.send(FAKE_PEER, { id: 'b'.repeat(32), kind: 'link', body: 'javascript:x' }),
    ).rejects.toThrow('bad-item');
  });

  it('phone: refusals, answers, the PC ending it, and nothing after close', async () => {
    const phone = createFakeExchange('phone');
    hooks().refuseOpen('limit:12');
    await expect(phone.open(() => {})).rejects.toThrow('limit:12');
    hooks().refuseOpen(null);
    const events: unknown[] = [];
    const s = await phone.open((e) => events.push(e));
    await s.send({ id: 'b'.repeat(32), kind: 'link', body: 'https://example.org' });
    vi.advanceTimersByTime(300);
    expect(events).toContainEqual({ type: 'answer', id: 'b'.repeat(32), state: 'delivered' });
    hooks().arrive('text', 'vom PC');
    expect(events).toContainEqual({ type: 'received' });
    const { items } = await phone.take();
    expect(items).toHaveLength(1);
    await phone.confirm(items.map((i) => ({ peer: i.peer, id: i.id })));
    expect((await phone.take()).items).toHaveLength(0);
    hooks().closeSession('paused');
    expect(events).toContainEqual({ type: 'closed', reason: 'paused', minutes: null });
    await expect(s.ping()).rejects.toThrow('closed');
  });

  it('files: arrive in steps, ask above 100 MB, the phone sends a cached copy', async () => {
    const pc = createFakeExchange('pc');
    const notes: [string, boolean][] = [];
    pc.onFile((token, progress) => notes.push([token, progress]));
    const t = hooks().fileArrives('Foto.jpg', 4000);
    vi.advanceTimersByTime(1000);
    const [f] = await pc.files();
    expect(f).toMatchObject({ token: t, state: 'done', done: 4000, risk: 'plain' });
    expect(JSON.stringify(f)).not.toMatch(/path/);
    expect(notes.filter((n) => n[1])).toHaveLength(3);
    expect((await pc.status()).files).toHaveLength(1);
    const big = hooks().fileArrives('setup.exe', 200 * 1024 * 1024);
    const asking = (await pc.files()).find((x) => x.token === big)!;
    expect(asking).toMatchObject({ state: 'asking', reason: 'large', risk: 'other' });

    const phone = createFakeExchange('phone');
    await expect(phone.sendFile('../x')).rejects.toThrow('not-found');
    const queued = await phone.sendFile('d'.repeat(32));
    expect((await phone.files())[0]).toMatchObject({ token: queued, state: 'queued' });
    const events: unknown[] = [];
    await phone.open((e) => events.push(e));
    vi.advanceTimersByTime(1000);
    expect((await phone.files())[0]).toMatchObject({ state: 'done', direction: 'out' });
    expect(events).toContainEqual({ type: 'file', token: queued, progress: false });
  });

  it('readFile: refuses what the shell refuses, and records a read', async () => {
    const pc = createFakeExchange('pc');
    await expect(pc.readFile('nope')).rejects.toThrow('gone');
    const ok = hooks().fileArrives('Foto.jpg', 4000);
    const exe = hooks().fileArrives('setup.exe', 4000);
    const big = hooks().fileArrives('Scan.pdf', 11 * 1024 * 1024);
    vi.advanceTimersByTime(1000);
    await expect(pc.readFile(exe)).rejects.toThrow('not-readable');
    await expect(pc.readFile(big)).rejects.toThrow('too-large');
    const blob = await pc.readFile(ok);
    expect(blob.size).toBeGreaterThan(0);
    expect(hooks().calls.read).toEqual([ok]);
  });
});
