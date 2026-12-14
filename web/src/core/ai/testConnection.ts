/** "Verbindung testen": one tiny request that carries no user data at all. */
import { createProviderFor, type ProviderEntry } from './config';
import { AiError, type AiErrorCode, type Effort } from './providers/types';
import { clearCooldown } from './router';

export type ConnectionTest =
  | {
      ok: true;
      ms: number;
      /** The model that answered (or was asked). */
      model: string;
      /** What the test cost in tokens. */
      inputTokens: number;
      outputTokens: number;
      /** The provider reported no usage: the token numbers are 0 placeholders, never shown. */
      unreported?: true;
    }
  | { ok: false; code: AiErrorCode; detail?: string; status?: number; requestId?: string };

/**
 * Options a chat would send, so its test asks exactly what the chat asks (model, effort,
 * thinking). Never any text of the chat: the question stays `ping`.
 */
export interface ConnectionTestOptions {
  model?: string;
  effort?: Effort;
  thinking?: boolean;
}

/** Small on purpose; with a thinking model a cut-off empty answer still proves the request was accepted. */
const TEST_MAX_TOKENS = 16;

export async function testConnection(
  entry: ProviderEntry,
  apiKey: string,
  fetchFn?: typeof fetch,
  options: ConnectionTestOptions = {},
): Promise<ConnectionTest> {
  const started = performance.now();
  try {
    const provider = createProviderFor(entry, apiKey, fetchFn);
    const result = await provider.complete({
      system: 'Reply with the single word: ok',
      user: 'ping',
      tools: [],
      maxTokens: TEST_MAX_TOKENS,
      ...(options.model?.trim() ? { model: options.model.trim() } : {}),
      ...(options.effort ? { effort: options.effort } : {}),
      ...(options.thinking ? { thinking: true } : {}),
    });
    clearCooldown(entry.id); // it works – lift a pause that an earlier error caused
    return {
      ok: true,
      ms: Math.round(performance.now() - started),
      model: result.model || options.model?.trim() || provider.model,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      ...(result.usage.unreported ? { unreported: true as const } : {}),
    };
  } catch (e) {
    if (e instanceof AiError) {
      return {
        ok: false,
        code: e.code,
        detail: e.message,
        ...(e.status !== undefined ? { status: e.status } : {}),
        ...(e.requestId ? { requestId: e.requestId } : {}),
      };
    }
    return { ok: false, code: 'network', detail: e instanceof Error ? e.message : String(e) };
  }
}
