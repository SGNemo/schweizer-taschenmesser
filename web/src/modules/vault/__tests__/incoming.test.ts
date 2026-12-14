import { useAppLock } from '@/core/applock/state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '@/core/events';
import { dropIncoming, heldIncoming, viewIncoming } from '../incoming';
import { MAX_FILE_BYTES } from '../logic';
import { listenForDocuments } from '../services';

const request = async (title: string, file: File) => {
  const replies: string[] = [];
  await bus.emit('document.requested', { title, file, reply: (o) => replies.push(o) });
  return replies;
};
const small = () => new File(['x'], 'a.pdf', { type: 'application/pdf' });

let stop: () => void;
beforeEach(() => {
  dropIncoming();
  stop = listenForDocuments();
});
afterEach(() => {
  stop();
  bus.clear();
  vi.useRealTimers();
});

describe('document.requested', () => {
  it('takes nothing while the app is locked (a read that outlasted the lock)', async () => {
    useAppLock.setState({ locked: true });
    try {
      expect(await request('A', small())).toEqual([]);
      expect(heldIncoming()).toBeNull();
    } finally {
      useAppLock.setState({ locked: false });
    }
  });

  it('holds a small file and replies ok', async () => {
    const file = small();
    expect(await request('A', file)).toEqual(['ok']);
    expect(heldIncoming()).toMatchObject({ title: 'A', file });
  });

  it('refuses a file over the limit and holds nothing', async () => {
    const big = new File([new Uint8Array(MAX_FILE_BYTES + 1)], 'x.pdf');
    expect(await request('X', big)).toEqual(['too-large']);
    expect(heldIncoming()).toBeNull();
  });

  it('drops the file when the app locks', async () => {
    await request('A', small());
    await bus.emit('app.locked', undefined as never);
    expect(heldIncoming()).toBeNull();
  });

  it('drops the file and stops replying once the listener is stopped', async () => {
    await request('A', small());
    stop();
    expect(heldIncoming()).toBeNull();
    expect(await request('B', small())).toEqual([]);
    expect(heldIncoming()).toBeNull();
  });

  it('a second request replaces the first with a new id', async () => {
    await request('A', small());
    const first = heldIncoming()!;
    await request('B', small());
    const second = heldIncoming()!;
    expect(second.title).toBe('B');
    expect(second.id).not.toBe(first.id);
  });
});

describe('viewIncoming', () => {
  it('drops a hand-over whose page never opens, after 30 s', async () => {
    vi.useFakeTimers();
    await request('A', small());
    vi.advanceTimersByTime(29_000);
    expect(heldIncoming()).not.toBeNull();
    vi.advanceTimersByTime(1_000);
    expect(heldIncoming()).toBeNull();
  });

  it('keeps it past 30 s while its page is open', async () => {
    vi.useFakeTimers();
    await request('A', small());
    const leave = viewIncoming();
    vi.advanceTimersByTime(60_000);
    expect(heldIncoming()).not.toBeNull();
    leave();
  });

  it('drops the file after a tick when the page is left', async () => {
    vi.useFakeTimers();
    await request('A', small());
    const leave = viewIncoming();
    leave();
    expect(heldIncoming()).not.toBeNull();
    vi.runAllTimers();
    expect(heldIncoming()).toBeNull();
  });

  it('keeps the file when the page remounts in the same tick', async () => {
    vi.useFakeTimers();
    await request('A', small());
    const leave = viewIncoming();
    leave();
    const again = viewIncoming();
    vi.runAllTimers();
    expect(heldIncoming()).not.toBeNull();
    again();
    vi.runAllTimers();
    expect(heldIncoming()).toBeNull();
  });
});
