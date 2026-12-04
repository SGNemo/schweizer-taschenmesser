/**
 * Claude via the official SDK, called straight from the browser (the key stays on this device).
 * The SDK is imported lazily so it never weighs on the main bundle.
 */
import type Anthropic from '@anthropic-ai/sdk';
import { AiError, type AiProvider, type CompletionRequest, type CompletionResult } from './types';

export const DEFAULT_CLAUDE_MODEL = 'claude-sonnet-5-5';
const MAX_TOKENS = 1024;
const TIMEOUT_MS = 30_000;

export interface ClaudeOptions {
  /** Id of the configured provider entry (default `claude`). */
  id?: string;
  apiKey: string;
  model?: string;
  /** Injectable for tests. */
  fetch?: typeof fetch;
  /** SDK retries on 429/5xx/connection errors (default 1). */
  maxRetries?: number;
}

/** Claude 4.0–4.5 generation (and older): no adaptive thinking; effort only on Opus 4.5. */
const LEGACY = /^claude-(?:3|(?:haiku|sonnet|opus)-4(?:-[0-5])?(?:-\d{8})?$)/;
const MIN_THINKING_BUDGET = 1024;

/** Effort and thinking parameters a model accepts; nothing for models that reject them. */
export function reasoningParams(
  model: string,
  req: Pick<CompletionRequest, 'effort' | 'thinking'>,
  maxTokens: number,
): Record<string, unknown> {
  const legacy = LEGACY.test(model);
  const out: Record<string, unknown> = {};
  if (req.effort && (!legacy || /^claude-opus-4-5/.test(model))) {
    out.output_config = { effort: req.effort };
  }
  if (req.thinking) {
    if (!legacy) out.thinking = { type: 'adaptive' };
    else if (maxTokens > MIN_THINKING_BUDGET * 2) {
      out.thinking = { type: 'enabled', budget_tokens: Math.floor(maxTokens / 2) };
    }
  }
  return out;
}

export function createClaudeProvider(opts: ClaudeOptions): AiProvider {
  const model = opts.model || DEFAULT_CLAUDE_MODEL;
  return {
    id: opts.id ?? 'claude',
    model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      if (!opts.apiKey) throw new AiError('not-configured');
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      const client = new Anthropic({
        apiKey: opts.apiKey,
        dangerouslyAllowBrowser: true,
        fetch: opts.fetch,
        timeout: TIMEOUT_MS,
        maxRetries: opts.maxRetries ?? 1,
      });
      const callModel = req.model || model;
      const maxTokens = req.maxTokens ?? MAX_TOKENS;
      const history = req.history ?? [];
      // Prompt caching (chat only): breakpoint after the system prompt and after the last earlier
      // turn, so every follow-up question reads the whole conversation from the cache.
      const system = req.cache
        ? [
            {
              type: 'text' as const,
              text: req.system,
              cache_control: { type: 'ephemeral' as const },
            },
          ]
        : req.system;
      const turns = history.map((turn, i) =>
        req.cache && i === history.length - 1
          ? {
              role: turn.role,
              content: [
                {
                  type: 'text' as const,
                  text: turn.content,
                  cache_control: { type: 'ephemeral' as const },
                },
              ],
            }
          : turn,
      );
      try {
        const params = {
          model: callModel,
          max_tokens: maxTokens,
          system,
          ...reasoningParams(callModel, req, maxTokens),
          // `auto` (the default): forcing a tool is rejected by newer models, so the
          // system prompt asks for exactly one tool call instead.
          ...(req.tools.length > 0
            ? {
                tools: req.tools.map((t) => ({
                  name: t.name,
                  description: t.description,
                  input_schema: t.input_schema as { type: 'object' },
                })),
              }
            : {}),
          messages: [...turns, { role: 'user' as const, content: req.user }],
        };
        const onToken = req.onToken;
        // Streaming only for a caller that shows pieces (the chat); the answer is the same message.
        let res: Anthropic.Message;
        if (onToken) {
          const stream = client.messages.stream(params, { signal: req.signal });
          stream.on('text', (piece) => {
            if (piece) onToken(piece);
          });
          res = await stream.finalMessage();
        } else {
          res = await client.messages.create(params, { signal: req.signal });
        }
        if (res.stop_reason === 'refusal') throw new AiError('refusal');
        const toolCalls: CompletionResult['toolCalls'] = [];
        let text = '';
        let thinking = '';
        for (const block of res.content) {
          if (block.type === 'tool_use') toolCalls.push({ name: block.name, input: block.input });
          else if (block.type === 'text') text += block.text;
          else if (block.type === 'thinking')
            thinking += `${thinking ? '\n\n' : ''}${block.thinking}`;
        }
        const cacheRead = res.usage.cache_read_input_tokens ?? 0;
        const cacheWrite = res.usage.cache_creation_input_tokens ?? 0;
        return {
          toolCalls,
          text: text.trim(),
          ...(thinking.trim() ? { thinking: thinking.trim() } : {}),
          usage: {
            inputTokens: res.usage.input_tokens + cacheRead + cacheWrite,
            outputTokens: res.usage.output_tokens,
            ...(cacheRead ? { cacheReadTokens: cacheRead } : {}),
            ...(cacheWrite ? { cacheWriteTokens: cacheWrite } : {}),
          },
          model: res.model || callModel,
        };
      } catch (e) {
        throw mapClaudeError(e, Anthropic);
      }
    },
  };
}

function mapClaudeError(e: unknown, sdk: typeof Anthropic): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof sdk.APIUserAbortError) return new AiError('aborted');
  if (e instanceof sdk.AuthenticationError || e instanceof sdk.PermissionDeniedError)
    return new AiError('auth');
  if (e instanceof sdk.RateLimitError) {
    return new AiError('rate-limit', undefined, { retryAfterMs: retryAfterMs(e.headers) });
  }
  if (e instanceof sdk.APIConnectionError) return new AiError('network');
  if (e instanceof sdk.BadRequestError) return new AiError('bad-request', String(e.message));
  if (e instanceof sdk.APIError) return new AiError('server', String(e.message));
  return new AiError('network', e instanceof Error ? e.message : String(e));
}

/** `retry-after` (seconds or an HTTP date) → ms. */
export function retryAfterMs(
  headers: { get(name: string): string | null } | undefined,
): number | undefined {
  const raw = headers?.get('retry-after');
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return Math.max(0, seconds) * 1000;
  const at = Date.parse(raw);
  return Number.isNaN(at) ? undefined : Math.max(0, at - Date.now());
}
