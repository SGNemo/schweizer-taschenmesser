/**
 * Local Ollama server (`/api/chat` with tools). The browser may only reach it when Ollama runs
 * with `OLLAMA_ORIGINS` including this app's origin.
 */
import { getPlatform } from '@/core/platform';
import { isBlocked } from '@/core/platform/blocked';
import { readLines } from './stream';
import { AiError, type AiProvider, type CompletionRequest, type CompletionResult } from './types';

export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';
export const DEFAULT_OLLAMA_MODEL = 'qwen2.5:7b';
const TIMEOUT_MS = 120_000;

export interface OllamaOptions {
  /** Id of the configured provider entry (default `ollama`). */
  id?: string;
  baseUrl?: string;
  model?: string;
  fetch?: typeof fetch;
}

export interface OllamaResponse {
  model?: string;
  message?: {
    content?: string;
    tool_calls?: { function?: { name?: string; arguments?: unknown } }[];
  };
  prompt_eval_count?: number;
  eval_count?: number;
}

export function createOllamaProvider(opts: OllamaOptions = {}): AiProvider {
  const model = opts.model || DEFAULT_OLLAMA_MODEL;
  const base = (opts.baseUrl || DEFAULT_OLLAMA_URL).replace(/\/+$/, '');
  const doFetch = opts.fetch ?? ((input, init) => getPlatform().fetch(input, init));
  return {
    id: opts.id ?? 'ollama',
    model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
      let res: Response;
      try {
        res = await doFetch(`${base}/api/chat`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal,
          body: JSON.stringify({
            model: req.model || model,
            // NDJSON pieces only for a caller that shows them; one line = one piece of the answer.
            stream: !!req.onToken,
            messages: [
              { role: 'system', content: req.system },
              ...(req.history ?? []),
              { role: 'user', content: req.user },
            ],
            ...(req.tools.length > 0
              ? {
                  tools: req.tools.map((t) => ({
                    type: 'function',
                    function: {
                      name: t.name,
                      description: t.description,
                      parameters: t.input_schema,
                    },
                  })),
                }
              : {}),
            ...(req.maxTokens ? { options: { num_predict: req.maxTokens } } : {}),
          }),
        });
      } catch (e) {
        if (req.signal?.aborted) throw new AiError('aborted');
        if (isBlocked(e)) throw new AiError('blocked');
        throw new AiError('unavailable', e instanceof Error ? e.message : String(e));
      }
      if (!res.ok) {
        // 404: the model is not pulled (`ollama pull <model>`).
        const code =
          res.status === 404 ? 'model-not-found' : res.status >= 500 ? 'server' : 'bad-request';
        throw new AiError(code, `HTTP ${res.status}`, { status: res.status });
      }
      let body: OllamaResponse;
      if (req.onToken) {
        try {
          body = await collectNdjson(res, req.onToken);
        } catch (e) {
          if (e instanceof AiError) throw e;
          if (req.signal?.aborted) throw new AiError('aborted');
          throw new AiError('unavailable', e instanceof Error ? e.message : String(e));
        }
      } else {
        try {
          body = (await res.json()) as OllamaResponse;
        } catch {
          throw new AiError('invalid-response', 'not JSON');
        }
      }
      const toolCalls = (body.message?.tool_calls ?? []).flatMap((c) => {
        const name = c.function?.name;
        if (!name) return [];
        let input = c.function?.arguments;
        if (typeof input === 'string') {
          try {
            input = JSON.parse(input) as unknown;
          } catch {
            return [];
          }
        }
        return [{ name, input }];
      });
      return {
        toolCalls,
        text: (body.message?.content ?? '').trim(),
        usage: {
          inputTokens: body.prompt_eval_count ?? 0,
          outputTokens: body.eval_count ?? 0,
          // Neither count present: the server reported nothing (never shown as 0 tokens).
          ...(body.prompt_eval_count === undefined && body.eval_count === undefined
            ? { unreported: true as const }
            : {}),
        },
        model: body.model || model,
      };
    },
  };
}

/**
 * Reads a streamed Ollama answer (one JSON object per line) into the shape of a one-piece answer.
 * A server that ignores `stream` sends a single line, which reads the same.
 */
export async function collectNdjson(
  res: Response,
  onToken: (piece: string) => void,
): Promise<OllamaResponse> {
  const out: OllamaResponse = { message: { content: '', tool_calls: [] } };
  await readLines(res, (line) => {
    if (!line.trim()) return;
    let part: OllamaResponse;
    try {
      part = JSON.parse(line) as OllamaResponse;
    } catch {
      throw new AiError('invalid-response', 'not JSON');
    }
    if (part.model) out.model = part.model;
    const piece = part.message?.content;
    if (piece) {
      out.message!.content += piece;
      onToken(piece);
    }
    if (part.message?.tool_calls) out.message!.tool_calls!.push(...part.message.tool_calls);
    if (part.prompt_eval_count !== undefined) out.prompt_eval_count = part.prompt_eval_count;
    if (part.eval_count !== undefined) out.eval_count = part.eval_count;
  });
  return out;
}
