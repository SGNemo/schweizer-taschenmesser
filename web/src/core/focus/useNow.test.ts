// @vitest-environment jsdom
/** useNow: reads the injectable clock at every (re)start, ticks only while active. */
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setNow } from '@/core/time/now';
import { useNow } from './useNow';

let t = 1_700_000_000_000;

beforeEach(() => {
  vi.useFakeTimers();
  t = 1_700_000_000_000;
  setNow(() => t);
});

afterEach(() => {
  vi.useRealTimers();
  setNow();
});

describe('useNow', () => {
  it('reads the clock at once when it becomes active again', () => {
    const start = t;
    const { result, rerender } = renderHook(({ active }) => useNow(60_000, active), {
      initialProps: { active: false },
    });
    expect(result.current).toBe(start);
    t += 45_000;
    rerender({ active: true });
    expect(result.current).toBe(start + 45_000);
  });

  it('does not tick while inactive', () => {
    const start = t;
    const { result } = renderHook(() => useNow(1000, false));
    t += 500_000;
    act(() => {
      vi.advanceTimersByTime(120_000);
    });
    expect(result.current).toBe(start);
  });

  it('ticks on the interval while active', () => {
    const start = t;
    const { result } = renderHook(() => useNow(1000, true));
    expect(result.current).toBe(start);
    t += 1000;
    act(() => {
      vi.advanceTimersByTime(999);
    });
    expect(result.current).toBe(start);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(start + 1000);
  });

  it('reads the clock at once for a new interval', () => {
    const start = t;
    const { result, rerender } = renderHook(({ ms }) => useNow(ms, true), {
      initialProps: { ms: 60_000 },
    });
    expect(result.current).toBe(start);
    t += 7000;
    rerender({ ms: 1000 });
    expect(result.current).toBe(start + 7000);
  });
});
