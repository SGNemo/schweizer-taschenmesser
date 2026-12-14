/** Best-effort check for a local Ollama server (default port). Sends nothing but a GET. */
import { getPlatform } from '@/core/platform';
import { isBlocked } from '@/core/platform/blocked';
import { DEFAULT_OLLAMA_URL } from './providers/ollama';

/**
 * `blocked`: a server answered 403, the sign of an Ollama that refuses this app's origin (`OLLAMA_ORIGINS`).
 * `refused`: the native app may not reach this address (the user said no to its question).
 */
export type OllamaDetection =
  { found: true; models: string[] } | { found: false; blocked?: true; refused?: true };

export async function detectOllama(
  fetchFn: typeof fetch = getPlatform().fetch,
  timeoutMs = 1500,
  baseUrl: string = DEFAULT_OLLAMA_URL,
): Promise<OllamaDetection> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchFn(`${baseUrl.replace(/\/+$/, '')}/api/tags`, {
      signal: controller.signal,
    });
    if (res.status === 403) return { found: false, blocked: true };
    if (!res.ok) return { found: false };
    const body = (await res.json()) as { models?: { name?: unknown }[] };
    const models = (body.models ?? [])
      .map((m) => m.name)
      .filter((n): n is string => typeof n === 'string');
    return { found: true, models };
  } catch (e) {
    if (isBlocked(e)) return { found: false, refused: true };
    // Not running, blocked by CORS/mixed content, timed out: all just "not found".
    return { found: false };
  } finally {
    clearTimeout(timer);
  }
}
