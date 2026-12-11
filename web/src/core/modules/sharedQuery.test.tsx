// @vitest-environment jsdom
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import {
  bulkWrite,
  pinSharedQueries,
  resetSharedQueries,
  sharedQueryCount,
  useSharedLiveQueries,
  useSharedLiveQuery,
} from './sharedQuery';

// Dexie runs the very first live query after the database was opened twice; start warm to count runs.
beforeAll(async () => {
  await db.open();
  await db.table('example_entry').get('warm');
});

afterEach(async () => {
  cleanup();
  await db.table('example_entry').clear();
  // queries linger for two minutes after their last subscriber: stop them between the tests
  resetSharedQueries();
});

const read = (key: string) => async () =>
  (await db.table('example_entry').get(key))?.value as number | undefined;

describe('useSharedLiveQuery', () => {
  it('runs one query for several hook instances with the same key', async () => {
    const querier = vi.fn(async () => (await db.table('example_entry').get('a'))?.value ?? 0);
    const views = [1, 2, 3].map(() => renderHook(() => useSharedLiveQuery('same', querier)));
    await waitFor(() => views.forEach((v) => expect(v.result.current).toBe(0)));
    expect(querier).toHaveBeenCalledTimes(1);
    expect(sharedQueryCount()).toBe(1);

    await act(async () => {
      await db.table('example_entry').put({ id: 'a', value: 5 });
    });
    await waitFor(() => views.forEach((v) => expect(v.result.current).toBe(5)));
    expect(querier).toHaveBeenCalledTimes(2); // one re-run for all three, not three
  });

  it('re-runs on a write even when the query awaits a non-Dexie promise first', async () => {
    // Contribution sources `await import(...)` before they read the tables. Dexie only tracks those
    // reads when it is given a native async function (a plain wrapper loses the tracking). Node keeps
    // the tracking either way, so this is a behaviour guard; the browser run that fails without the
    // `async` wrapper is e2e/now-strip.spec.ts.
    const querier = async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return (await db.table('example_entry').get('late-read'))?.value ?? 0;
    };
    const { result } = renderHook(() => useSharedLiveQuery('after-await', querier));
    await waitFor(() => expect(result.current).toBe(0));
    await act(async () => {
      await db.table('example_entry').put({ id: 'late-read', value: 9 });
    });
    await waitFor(() => expect(result.current).toBe(9));
  });

  it('a remount right after a write sees the new data, not the lingering old result', async () => {
    const read = async () => (await db.table('example_entry').get('linger'))?.value ?? 0;
    await db.table('example_entry').put({ id: 'linger', value: 1 });
    const first = renderHook(() => useSharedLiveQuery('linger', read));
    await waitFor(() => expect(first.result.current).toBe(1));
    first.unmount(); // the query lingers for a moment
    await db.table('example_entry').put({ id: 'linger', value: 2 });
    const second = renderHook(() => useSharedLiveQuery('linger', read));
    await waitFor(() => expect(second.result.current).toBe(2));
  });

  it('starts the query only after prepare has finished', async () => {
    const order: string[] = [];
    const querier = vi.fn(async () => {
      order.push('query');
      return 1;
    });
    const prepare = async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('prepared');
    };
    const { result } = renderHook(() => useSharedLiveQuery('prepared', querier, prepare));
    await waitFor(() => expect(result.current).toBe(1));
    expect(order.slice(0, 2)).toEqual(['prepared', 'query']);
  });

  it('is undefined until the first result and gives a late subscriber the current value', async () => {
    await db.table('example_entry').put({ id: 'b', value: 7 });
    const first = renderHook(() => useSharedLiveQuery('late', read('b')));
    expect(first.result.current).toBeUndefined();
    await waitFor(() => expect(first.result.current).toBe(7));
    const second = renderHook(() => useSharedLiveQuery('late', read('b')));
    await waitFor(() => expect(second.result.current).toBe(7));
  });

  it('keeps the previous result while another key loads, like useLiveQuery', async () => {
    await db.table('example_entry').put({ id: 'x', value: 1 });
    await db.table('example_entry').put({ id: 'y', value: 2 });
    const { result, rerender } = renderHook(({ k }) => useSharedLiveQuery(k, read(k)), {
      initialProps: { k: 'x' },
    });
    await waitFor(() => expect(result.current).toBe(1));
    rerender({ k: 'y' });
    expect(result.current).toBe(1); // not undefined in between
    await waitFor(() => expect(result.current).toBe(2));
  });

  it('keeps the query for a look elsewhere and stops it two minutes after the last subscriber left', async () => {
    const view = render(<Probe k="gone" />);
    await waitFor(() => expect(sharedQueryCount()).toBe(1));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      view.unmount();
      vi.advanceTimersByTime(119_000);
      expect(sharedQueryCount()).toBe(1);
      vi.advanceTimersByTime(1_000);
      expect(sharedQueryCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps a pinned query running until it is let go, then lets it linger', async () => {
    const view = render(<Probe k="held" />);
    await waitFor(() => expect(sharedQueryCount()).toBe(1));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const letGo = pinSharedQueries();
      view.unmount();
      vi.advanceTimersByTime(600_000);
      expect(sharedQueryCount()).toBe(1);
      letGo();
      vi.advanceTimersByTime(119_000);
      expect(sharedQueryCount()).toBe(1);
      vi.advanceTimersByTime(1_000);
      expect(sharedQueryCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a write ends the lingering: the query re-runs once and stops, not on every later write', async () => {
    await db.table('example_entry').put({ id: 'bulk', value: 0 });
    const querier = vi.fn(async () => (await db.table('example_entry').get('bulk'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('bulk', querier));
    await waitFor(() => expect(view.result.current).toBe(0));
    view.unmount(); // lingers, still warm
    expect(sharedQueryCount()).toBe(1);
    await db.table('example_entry').put({ id: 'bulk', value: 1 });
    await waitFor(() => expect(sharedQueryCount()).toBe(0));
    const runs = querier.mock.calls.length;
    for (let i = 2; i < 6; i++) await db.table('example_entry').put({ id: 'bulk', value: i });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(querier).toHaveBeenCalledTimes(runs); // a bulk write no longer re-runs it
    const again = renderHook(() => useSharedLiveQuery('bulk', querier));
    await waitFor(() => expect(again.result.current).toBe(5)); // the next subscriber starts it afresh
  });

  it('a write ends a pinned query without subscribers too', async () => {
    await db.table('example_entry').put({ id: 'pinned', value: 0 });
    const view = renderHook(() => useSharedLiveQuery('pinned', read('pinned')));
    await waitFor(() => expect(view.result.current).toBe(0));
    const letGo = pinSharedQueries();
    view.unmount();
    expect(sharedQueryCount()).toBe(1);
    await db.table('example_entry').put({ id: 'pinned', value: 1 });
    await waitFor(() => expect(sharedQueryCount()).toBe(0));
    letGo();
  });

  it('does not keep a failed query: the next subscriber starts it again', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(
      <Boundary>
        <Failing />
      </Boundary>,
    );
    await waitFor(() => expect(view.getByText('caught: boom')).toBeTruthy());
    view.unmount();
    expect(sharedQueryCount()).toBe(0);
    spy.mockRestore();
  });

  it('throws a failing query into the error boundary', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const view = render(
      <Boundary>
        <Failing />
      </Boundary>,
    );
    await waitFor(() => expect(view.getByText('caught: boom')).toBeTruthy());
    spy.mockRestore();
  });
});

describe('bulkWrite', () => {
  const entry = () => db.table('example_entry');
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  it('runs a mounted query once after the writes, not once per write, and keeps the old value meanwhile', async () => {
    await entry().put({ id: 'bw', value: 0 });
    const querier = vi.fn(async () => (await entry().get('bw'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('bw', querier));
    await waitFor(() => expect(view.result.current).toBe(0));
    expect(querier).toHaveBeenCalledTimes(1);

    await bulkWrite(async () => {
      for (let i = 1; i <= 5; i++) await entry().put({ id: 'bw', value: i });
      await sleep(50);
      expect(querier).toHaveBeenCalledTimes(1); // no re-run per write
      expect(view.result.current).toBe(0); // the old value stays in view
    });
    await waitFor(() => expect(view.result.current).toBe(5));
    expect(querier).toHaveBeenCalledTimes(2); // one run at the end
  });

  it('resumes nested calls only after the outermost one ends', async () => {
    await entry().put({ id: 'nest', value: 0 });
    const querier = vi.fn(async () => (await entry().get('nest'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('nest', querier));
    await waitFor(() => expect(view.result.current).toBe(0));

    await bulkWrite(async () => {
      await bulkWrite(async () => {
        await entry().put({ id: 'nest', value: 1 });
      });
      await entry().put({ id: 'nest', value: 2 });
      await sleep(50);
      expect(querier).toHaveBeenCalledTimes(1); // the inner end did not resume it
      expect(view.result.current).toBe(0);
    });
    await waitFor(() => expect(view.result.current).toBe(2));
    expect(querier).toHaveBeenCalledTimes(2);
  });

  it('lets the run at the end of a bulk write deliver when the next one starts at once', async () => {
    await entry().put({ id: 'next', value: 0 });
    const querier = vi.fn(async () => (await entry().get('next'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('next', querier));
    await waitFor(() => expect(view.result.current).toBe(0));

    await bulkWrite(async () => {
      await entry().put({ id: 'next', value: 1 });
    });
    // the seed's second part (`afterSeed` hooks) starts right after the rows' part ended
    await bulkWrite(async () => {
      await waitFor(() => expect(view.result.current).toBe(1));
      await entry().put({ id: 'next', value: 2 });
      await sleep(50);
      expect(view.result.current).toBe(1); // held again once it delivered
    });
    await waitFor(() => expect(view.result.current).toBe(2));
  });

  it('drops a lingering query held by a bulk write instead of running it again', async () => {
    await entry().put({ id: 'ling', value: 0 });
    const querier = vi.fn(async () => (await entry().get('ling'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('ling', querier));
    await waitFor(() => expect(view.result.current).toBe(0));
    expect(sharedQueryCount()).toBe(1);

    await bulkWrite(async () => {
      view.unmount(); // lingers without a subscriber
      await entry().put({ id: 'ling', value: 1 });
      await sleep(50);
      expect(sharedQueryCount()).toBe(1);
    });
    expect(sharedQueryCount()).toBe(0);
    expect(querier).toHaveBeenCalledTimes(1);
  });

  it('returns what the write returns and ends the bulk when it throws', async () => {
    await expect(bulkWrite(async () => 42)).resolves.toBe(42);
    await expect(
      bulkWrite(async () => {
        throw new Error('fail');
      }),
    ).rejects.toThrow('fail');
    // the bulk is over: a query re-runs per write again
    await entry().put({ id: 'after', value: 0 });
    const querier = vi.fn(async () => (await entry().get('after'))?.value ?? 0);
    const view = renderHook(() => useSharedLiveQuery('after', querier));
    await waitFor(() => expect(view.result.current).toBe(0));
    await act(async () => {
      await entry().put({ id: 'after', value: 1 });
    });
    await waitFor(() => expect(view.result.current).toBe(1));
  });
});

describe('useSharedLiveQueries', () => {
  const tableA = () => db.table('example_entry');
  const tableB = () => db.table('_meta');

  afterEach(async () => {
    await tableB().clear();
  });

  it('is undefined until every part has a result, then gives the values in order', async () => {
    await tableA().put({ id: 'a', value: 1 });
    await tableB().put({ key: 'b', value: 2 });
    const { result } = renderHook(() =>
      useSharedLiveQueries([
        { key: 'qa', querier: async () => (await tableA().get('a'))?.value as number },
        {
          key: 'qb',
          querier: async () => {
            await new Promise((resolve) => setTimeout(resolve, 30));
            return (await tableB().get('b'))?.value as number;
          },
        },
      ]),
    );
    expect(result.current).toBeUndefined();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(result.current).toBeUndefined(); // part A is done, part B is not
    await waitFor(() => expect(result.current).toEqual([1, 2]));
  });

  it('re-runs only the part whose table was written', async () => {
    const a = vi.fn(async () => (await tableA().get('a'))?.value ?? 0);
    const b = vi.fn(async () => (await tableB().get('b'))?.value ?? 0);
    const { result } = renderHook(() =>
      useSharedLiveQueries([
        { key: 'ra', querier: a },
        { key: 'rb', querier: b },
      ]),
    );
    await waitFor(() => expect(result.current).toEqual([0, 0]));
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);

    await act(async () => {
      await tableA().put({ id: 'a', value: 3 });
    });
    await waitFor(() => expect(result.current).toEqual([3, 0]));
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('gives undefined and starts nothing for undefined parts', async () => {
    const { result } = renderHook(() => useSharedLiveQueries(undefined));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current).toBeUndefined();
    expect(sharedQueryCount()).toBe(0);
  });

  it('gives an empty array for no parts', async () => {
    const { result } = renderHook(() => useSharedLiveQueries([]));
    await waitFor(() => expect(result.current).toEqual([]));
    expect(sharedQueryCount()).toBe(0);
  });
});

class Boundary extends Component<{ children: ReactNode }, { message?: string }> {
  override state: { message?: string } = {};
  static getDerivedStateFromError(e: Error) {
    return { message: e.message };
  }
  override render() {
    return this.state.message ? `caught: ${this.state.message}` : this.props.children;
  }
}

function Failing() {
  useSharedLiveQuery('fails', async () => {
    throw new Error('boom');
  });
  return null;
}

function Probe({ k }: { k: string }) {
  useSharedLiveQuery(k, async () => 1);
  return null;
}
