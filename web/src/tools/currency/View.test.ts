// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { RATES_TIMEOUT_MS, loadRates } from './View';

describe('loadRates', () => {
  afterEach(() => {
    setPlatform(undefined);
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('gives up after the timeout and falls back to the stored rates', async () => {
    localStorage.setItem(
      'tm-currency-rates',
      JSON.stringify({ date: '2026-09-29', rates: { EUR: 1, USD: 1.25 } }),
    );
    let signal: AbortSignal | undefined;
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    setPlatform({
      ...createWebPlatform(),
      fetch: (_url: RequestInfo | URL, init?: RequestInit) => {
        signal = init?.signal ?? undefined;
        return Promise.reject(new DOMException('timed out', 'TimeoutError'));
      },
    });
    const r = await loadRates();
    expect(timeout).toHaveBeenCalledWith(RATES_TIMEOUT_MS);
    expect(RATES_TIMEOUT_MS).toBe(8_000);
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(r).toEqual({ rates: { date: '2026-09-29', rates: { EUR: 1, USD: 1.25 } }, live: false });
  });
});
