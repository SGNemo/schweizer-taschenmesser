// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRST_READ_HOLD_MS } from '@/core/status/settled';
import { setDevArrival } from './arrival/devArrival';
import { useFirstReadHold } from './firstReadHold';

describe('first-read hold (0b-8, identity.firstRead)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('does not hold a route without a hint to wait for', () => {
    const { result } = renderHook(() => useFirstReadHold(undefined));
    expect(result.current[0]).toBe(false);
  });

  it('holds from the first render until the page says its read is back', () => {
    const { result } = renderHook(() => useFirstReadHold('/weather'));
    expect(result.current[0]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[0]).toBe(false);
    // Settled in time: not late, and the bound no longer changes that.
    act(() => vi.advanceTimersByTime(FIRST_READ_HOLD_MS));
    expect(result.current[2]).toBe(false);
  });

  it('is late once the bound ended the hold, and stays late when the read comes after (slow network)', () => {
    const { result } = renderHook(() => useFirstReadHold('/weather'));
    expect(result.current[2]).toBe(false);
    act(() => vi.advanceTimersByTime(FIRST_READ_HOLD_MS));
    expect(result.current[0]).toBe(false);
    expect(result.current[2]).toBe(true);
    act(() => result.current[1]());
    expect(result.current[2]).toBe(true);
  });

  it('shows head and page after the bound when the read hangs', () => {
    const { result } = renderHook(() => useFirstReadHold('/weather'));
    act(() => vi.advanceTimersByTime(FIRST_READ_HOLD_MS - 1));
    expect(result.current[0]).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current[0]).toBe(false);
  });

  it('holds again at once for a new route inside the same frame', () => {
    const { result, rerender } = renderHook(({ key }) => useFirstReadHold(key), {
      initialProps: { key: '/weather' as string | undefined },
    });
    act(() => result.current[1]());
    rerender({ key: undefined });
    expect(result.current[0]).toBe(false);
    rerender({ key: '/weather' });
    expect(result.current[0]).toBe(true);
    expect(result.current[2]).toBe(false);
  });

  describe('Dev-Preview "Seitenwechsel" hold switch', () => {
    afterEach(() => {
      setDevArrival({ hold: true });
      vi.unstubAllEnvs();
      localStorage.clear();
    });

    it('does not hold and is late from the first render with the hold switched off', () => {
      vi.stubEnv('VITE_RELEASE_CHANNEL', 'dev');
      setDevArrival({ hold: false });
      const { result } = renderHook(() => useFirstReadHold('/weather'));
      expect(result.current[0]).toBe(false);
      expect(result.current[2]).toBe(true);
    });

    it('holds the next key again once switched back on', () => {
      vi.stubEnv('VITE_RELEASE_CHANNEL', 'dev');
      setDevArrival({ hold: false });
      const { result, rerender } = renderHook(({ key }) => useFirstReadHold(key), {
        initialProps: { key: '/weather' as string | undefined },
      });
      expect(result.current[0]).toBe(false);
      setDevArrival({ hold: true });
      rerender({ key: '/music' });
      expect(result.current[0]).toBe(true);
      expect(result.current[2]).toBe(false);
    });

    it("keeps today's hold with the switch on (dev channel)", () => {
      vi.stubEnv('VITE_RELEASE_CHANNEL', 'dev');
      const { result } = renderHook(() => useFirstReadHold('/weather'));
      expect(result.current[0]).toBe(true);
      expect(result.current[2]).toBe(false);
    });

    it('ignores the switch outside the dev channel', () => {
      vi.stubEnv('VITE_RELEASE_CHANNEL', '');
      setDevArrival({ hold: false });
      const { result } = renderHook(() => useFirstReadHold('/weather'));
      expect(result.current[0]).toBe(true);
    });
  });
});
