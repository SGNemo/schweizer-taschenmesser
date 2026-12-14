/** Request timeout for connector calls (Google, Spotify, OAuth token endpoint). */
import { ConnectorError } from './types';

export const CONNECTOR_TIMEOUT_MS = 20_000;

/**
 * `fetchFn(url, init)` that gives up after `timeoutMs` with `ConnectorError('network', 'timeout')`.
 * The abort signal stops a real `fetch`; the race also covers platform fetches that ignore it.
 * The limit covers the wait for the response headers, not a body read that stalls afterwards.
 */
export async function fetchWithTimeout(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit = {},
  timeoutMs: number = CONNECTOR_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ConnectorError('network', 'timeout'));
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetchFn(url, { ...init, signal: controller.signal }), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
