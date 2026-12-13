import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONNECTOR_TIMEOUT_MS, fetchWithTimeout } from './timeout';

afterEach(() => {
  vi.useRealTimers();
});

describe('fetchWithTimeout', () => {
  it('passes the answer through and hands an abort signal to the fetch', async () => {
    const fetchFn = vi.fn(async () => new Response('ok'));
    const res = await fetchWithTimeout(fetchFn as unknown as typeof fetch, 'https://x.test', {
      method: 'POST',
    });
    expect(await res.text()).toBe('ok');
    const init = (fetchFn.mock.calls[0] as unknown as [string, RequestInit])[1];
    expect(init.method).toBe('POST');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('gives up after 20 s with a network error and aborts the request', async () => {
    vi.useFakeTimers();
    let signal: AbortSignal | undefined;
    const hanging = ((_url: string, init?: RequestInit) => {
      signal = init?.signal ?? undefined;
      return new Promise<Response>(() => {}); // ignores the signal, like some platform fetches
    }) as unknown as typeof fetch;
    const result = fetchWithTimeout(hanging, 'https://x.test').catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(CONNECTOR_TIMEOUT_MS - 1);
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toMatchObject({ code: 'network', message: 'timeout' });
    expect(signal?.aborted).toBe(true);
    expect(CONNECTOR_TIMEOUT_MS).toBe(20_000);
  });
});
