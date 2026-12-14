import { describe, expect, it, vi } from 'vitest';
import type { DueNotification } from '@/core/modules/types';
import { checkDue, MAX_CATCH_UP_MS, type SchedulerDeps } from './scheduler';

function setup(opts: {
  cursor?: number;
  now: number;
  permission?: 'granted' | 'denied';
  due?: DueNotification[];
}) {
  let cursor = opts.cursor;
  const show = vi.fn().mockResolvedValue(undefined);
  const loadDue = vi.fn(async ({ from, to }: { from: number; to: number }) =>
    (opts.due ?? []).filter((n) => n.at > from && n.at <= to),
  );
  const deps: SchedulerDeps = {
    service: { permission: () => opts.permission ?? 'granted', show },
    loadDue,
    getCursor: async () => cursor,
    setCursor: async (c) => void (cursor = c),
    now: () => opts.now,
  };
  return { deps, show, loadDue, cursor: () => cursor };
}

const n = (key: string, at: number): DueNotification => ({ key, at, title: key });

describe('notification scheduler', () => {
  it('first run only sets the cursor', async () => {
    const s = setup({ now: 1000, due: [n('a', 500)] });
    expect(await checkDue(s.deps)).toBe(0);
    expect(s.cursor()).toBe(1000);
    expect(s.show).not.toHaveBeenCalled();
  });

  it('fires items in (cursor, now] once and advances the cursor', async () => {
    const due = [n('old', 100), n('a', 1500), n('b', 1800), n('future', 5000)];
    const s = setup({ cursor: 1000, now: 2000, due });
    expect(await checkDue(s.deps)).toBe(2);
    expect(s.show.mock.calls.map((c) => c[0].tag)).toEqual(['a', 'b']);
    // Second check right after: window is empty, nothing fires again.
    s.deps.now = () => 2000;
    expect(await checkDue(s.deps)).toBe(0);
    expect(s.show).toHaveBeenCalledTimes(2);
  });

  it('does not show anything without permission but still advances the cursor', async () => {
    const s = setup({ cursor: 1000, now: 2000, permission: 'denied', due: [n('a', 1500)] });
    expect(await checkDue(s.deps)).toBe(0);
    expect(s.cursor()).toBe(2000);
  });

  it('limits catch-up to 24 hours', async () => {
    const now = 10 * MAX_CATCH_UP_MS;
    const s = setup({ cursor: 1000, now, due: [n('ancient', 5000), n('recent', now - 1000)] });
    await checkDue(s.deps);
    expect(s.show.mock.calls.map((c) => c[0].tag)).toEqual(['recent']);
  });

  it('deduplicates equal keys and survives a failing show()', async () => {
    const s = setup({ cursor: 0, now: 100, due: [n('x', 10), n('x', 20), n('y', 30)] });
    s.show.mockRejectedValueOnce(new Error('nope'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await checkDue(s.deps)).toBe(1);
    expect(s.show).toHaveBeenCalledTimes(2);
    err.mockRestore();
  });

  it('shows in the app instead of the OS when the app can present it, and reports what it consumed', async () => {
    const s = setup({ cursor: 1000, now: 2000, due: [n('a', 1500), n('snooze:b@1', 1600)] });
    const present = vi.fn().mockResolvedValue(true);
    const consume = vi.fn().mockResolvedValue(undefined);
    expect(await checkDue({ ...s.deps, present, consume })).toBe(2);
    expect(s.show).not.toHaveBeenCalled();
    expect(present.mock.calls.map((c) => c[0].key)).toEqual(['a', 'snooze:b@1']);
    expect(consume.mock.calls.map((c) => c[0].key)).toEqual(['a', 'snooze:b@1']);
  });

  it('falls back to the OS notification when the app does not present it', async () => {
    const s = setup({ cursor: 1000, now: 2000, due: [n('a', 1500)] });
    await checkDue({ ...s.deps, present: async () => false });
    expect(s.show).toHaveBeenCalledTimes(1);
  });

  it('the in-app card appears even without OS permission; the OS popup does not', async () => {
    const s = setup({
      cursor: 1000,
      now: 2000,
      permission: 'denied',
      due: [n('a', 1500), n('b', 1600)],
    });
    const present = vi.fn(async (x: DueNotification) => x.key === 'a');
    expect(await checkDue({ ...s.deps, present })).toBe(1);
    expect(s.show).not.toHaveBeenCalled();
  });

  it('after a long pause only the latest repeat of a reminder is shown', async () => {
    const s = setup({
      cursor: 0,
      now: 100,
      due: [n('a', 10), n('a:r1', 20), n('a:r2', 30), n('b', 40)],
    });
    expect(await checkDue(s.deps)).toBe(2);
    // The tag is the reminder's own key: a later repeat replaces the earlier OS popup.
    expect(s.show.mock.calls.map((c) => c[0].tag)).toEqual(['a', 'b']);
    expect(s.show.mock.calls.map((c) => c[0].title)).toEqual(['a:r2', 'b']);
  });
});

describe('cursor and tags', () => {
  it('keeps the cursor when loading the due list fails, so the next check fires them', async () => {
    const s = setup({ cursor: 1000, now: 2000, due: [n('a', 1500)] });
    s.loadDue.mockRejectedValueOnce(new Error('db busy'));
    await expect(checkDue(s.deps)).rejects.toThrow('db busy');
    expect(s.cursor()).toBe(1000);
    expect(await checkDue(s.deps)).toBe(1);
    expect(s.cursor()).toBe(2000);
  });

  it('gives a repeat the tag of its reminder', async () => {
    const s = setup({ cursor: 1000, now: 2000, due: [n('event:1:r2', 1500)] });
    await checkDue(s.deps);
    expect(s.show.mock.calls[0]![0].tag).toBe('event:1');
  });
});
