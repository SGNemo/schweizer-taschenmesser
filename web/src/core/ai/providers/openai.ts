/**
 * Adapter for OpenAI-compatible chat APIs (`POST {base}/chat/completions`): OpenAI, Google Gemini's
 * compatibility endpoint, Groq, OpenRouter, Mistral and any self-hosted server that speaks it. The
 * response is validated with Zod; anything unexpected becomes `invalid-response`, which lets the router
 * fall back to the next provider instead of guessing.
 *
 * `toolMode: 'json'` is for small or free models without native tool calling: the tools are described
 * in the prompt and the model answers with `{"tool": "...", "input": {...}}`.
 */
import { z } from 'zod';
import { getPlatform } from '@/core/platform';
import { isBlocked } from '@/core/platform/blocked';
import { retryAfterMs } from './claude';
import { idleTimeout, readSse } from './stream';
import {
  AiError,
  type AiProvider,
  type CompletionRequest,
  type CompletionResult,
  type TokenUsage,
} from './types';

/** Whole answer in one piece; for a streamed answer the longest silence between two pieces. */
const TIMEOUT_MS = 30_000;
const MAX_TOKENS = 1024;

export interface OpenAiCompatibleOptions {
  /** Id of the configured provider entry. */
  id: string;
  baseUrl: string;
  model: string;
  /** Empty for keyless self-hosted servers. */
  apiKey?: string;
  toolMode?: 'native' | 'json';
  maxTokensParam?: 'max_tokens' | 'max_completion_tokens';
  fetch?: typeof fetch;
}

const contentSchema = z.union([
  z.string(),
  z.null(),
  z.array(z.object({ type: z.string().optional(), text: z.string().optional() })),
]);

const responseSchema = z.object({
  model: z.string().optional(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: contentSchema.optional(),
          refusal: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                function: z.object({
                  name: z.string(),
                  arguments: z.union([z.string(), z.record(z.string(), z.unknown())]).optional(),
                }),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
      prompt_tokens_details: z.object({ cached_tokens: z.number().optional() }).nullish(),
    })
    .nullish(),
});

const errorBodySchema = z.object({
  error: z.union([z.string(), z.object({ message: z.string().optional() })]).optional(),
});

const textOf = (content: z.infer<typeof contentSchema> | undefined): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((c) => c.text ?? '').join('')
      : '';

/** First `{ … }` object in the text (models like to wrap JSON in prose or code fences). */
export function extractJsonObject(text: string): unknown {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    return undefined;
  }
}

const jsonToolAnswer = z.object({ tool: z.string(), input: z.record(z.string(), z.unknown()) });

function jsonModeSystem(req: CompletionRequest): string {
  const tools = req.tools.map((t) => ({
    name: t.name,
    description: t.description,
    input_schema: t.input_schema,
  }));
  return `${req.system}

You cannot call tools directly. Answer with ONE JSON object and nothing else: {"tool": "<tool name>", "input": {<tool input>}}. Available tools:
${JSON.stringify(tools)}`;
}

function mapStatus(res: Response, detail: string): AiError {
  const { status } = res;
  const requestId = res.headers.get('x-request-id') ?? undefined;
  const extra = { status, ...(requestId ? { requestId } : {}) };
  if (status === 401) return new AiError('auth', detail, extra);
  if (status === 403) return new AiError('permission', detail, extra);
  if (status === 402) return new AiError('billing', detail, extra);
  if (status === 404) return new AiError('model-not-found', detail, extra);
  if (status === 413) return new AiError('too-large', detail, extra);
  if (status === 429) {
    return new AiError('rate-limit', detail, { ...extra, retryAfterMs: retryAfterMs(res.headers) });
  }
  if (status === 408) return new AiError('timeout', detail, extra);
  if (status >= 500) return new AiError('server', detail, extra);
  return new AiError('bad-request', detail, extra);
}

const chunkSchema = z.object({
  model: z.string().optional(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        delta: z
          .object({
            content: z.string().nullish(),
            refusal: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  index: z.number().optional(),
                  function: z
                    .object({ name: z.string().nullish(), arguments: z.string().nullish() })
                    .optional(),
                }),
              )
              .nullish(),
          })
          .nullish(),
      }),
    )
    .optional(),
  usage: z
    .object({
      prompt_tokens: z.number().optional(),
      completion_tokens: z.number().optional(),
      prompt_tokens_details: z.object({ cached_tokens: z.number().optional() }).nullish(),
    })
    .nullish(),
});

/**
 * Reads a streamed answer (SSE chunks with `delta`s), hands text pieces to `onToken` and returns the
 * same shape as a one-piece answer, so both go through `responseSchema`.
 */
export async function collectStream(
  res: Response,
  onToken: (piece: string) => void,
  onActivity?: () => void,
): Promise<unknown> {
  let model: string | undefined;
  let content = '';
  let refusal = '';
  let usage: z.infer<typeof chunkSchema>['usage'];
  let finishReason: string | undefined;
  const calls: { name: string; arguments: string }[] = [];
  await readSse(
    res,
    (data) => {
      let raw: unknown;
      try {
        raw = JSON.parse(data);
      } catch {
        throw new AiError('invalid-response', 'stream chunk is not JSON');
      }
      const chunk = chunkSchema.safeParse(raw);
      if (!chunk.success) throw new AiError('invalid-response', 'unexpected stream chunk');
      model ??= chunk.data.model;
      if (chunk.data.usage) usage = chunk.data.usage;
      finishReason = chunk.data.choices?.[0]?.finish_reason ?? finishReason;
      const delta = chunk.data.choices?.[0]?.delta;
      if (!delta) return;
      if (delta.content) {
        content += delta.content;
        onToken(delta.content);
      }
      if (delta.refusal) refusal += delta.refusal;
      for (const call of delta.tool_calls ?? []) {
        const slot = (calls[call.index ?? Math.max(0, calls.length - 1)] ??= {
          name: '',
          arguments: '',
        });
        if (call.function?.name) slot.name += call.function.name;
        if (call.function?.arguments) slot.arguments += call.function.arguments;
      }
    },
    onActivity,
  );
  return {
    ...(model ? { model } : {}),
    choices: [
      {
        ...(finishReason ? { finish_reason: finishReason } : {}),
        message: {
          content,
          ...(refusal ? { refusal } : {}),
          ...(calls.length > 0
            ? {
                tool_calls: calls
                  .filter((c) => c.name)
                  .map((c) => ({ function: { name: c.name, arguments: c.arguments } })),
              }
            : {}),
        },
      },
    ],
    usage,
  };
}

/**
 * Token figures of an answer. No `usage` object at all → `unreported` (0 placeholders, never shown
 * as real). `cached_tokens` is part of `prompt_tokens`, as our `inputTokens` includes cached ones.
 */
function usageOf(raw: z.infer<typeof responseSchema>['usage']): TokenUsage {
  if (!raw) return { inputTokens: 0, outputTokens: 0, unreported: true };
  const cached = raw.prompt_tokens_details?.cached_tokens;
  return {
    inputTokens: raw.prompt_tokens ?? 0,
    outputTokens: raw.completion_tokens ?? 0,
    ...(cached ? { cacheReadTokens: cached } : {}),
  };
}

export function createOpenAiCompatibleProvider(opts: OpenAiCompatibleOptions): AiProvider {
  const base = opts.baseUrl.replace(/\/+$/, '');
  const doFetch = opts.fetch ?? ((input, init) => getPlatform().fetch(input, init));
  const toolMode = opts.toolMode ?? 'native';
  return {
    id: opts.id,
    model: opts.model,
    async complete(req: CompletionRequest): Promise<CompletionResult> {
      if (!base || !opts.model) throw new AiError('not-configured');
      // Streaming may run long while pieces keep coming: only silence ends it, not the total time.
      const idle = req.onToken ? idleTimeout(TIMEOUT_MS) : undefined;
      const timeout = idle?.signal ?? AbortSignal.timeout(TIMEOUT_MS);
      const signal = req.signal ? AbortSignal.any([req.signal, timeout]) : timeout;
      /** The error behind a failed request or read: aborted by the caller, timed out, or the network. */
      const failure = (e: unknown): AiError => {
        if (req.signal?.aborted) return new AiError('aborted');
        if (timeout.aborted)
          return new AiError('timeout', `no answer within ${TIMEOUT_MS / 1000} s`);
        if (isBlocked(e)) return new AiError('blocked');
        return new AiError('network', e instanceof Error ? e.message : String(e));
      };
      try {
        const useTools = req.tools.length > 0;
        const body: Record<string, unknown> = {
          model: req.model || opts.model,
          [opts.maxTokensParam ?? 'max_tokens']: req.maxTokens ?? MAX_TOKENS,
          messages: [
            {
              role: 'system',
              content: useTools && toolMode === 'json' ? jsonModeSystem(req) : req.system,
            },
            ...(req.history ?? []),
            { role: 'user', content: req.user },
          ],
        };
        if (useTools && toolMode === 'native') {
          body.tools = req.tools.map((t) => ({
            type: 'function',
            function: { name: t.name, description: t.description, parameters: t.input_schema },
          }));
          body.tool_choice = 'auto';
        }

        const send = async (stream: boolean): Promise<Response> => {
          idle?.touch();
          try {
            return await doFetch(`${base}/chat/completions`, {
              method: 'POST',
              headers: {
                'content-type': 'application/json',
                ...(opts.apiKey ? { authorization: `Bearer ${opts.apiKey}` } : {}),
              },
              signal,
              body: JSON.stringify(
                stream ? { ...body, stream: true, stream_options: { include_usage: true } } : body,
              ),
            });
          } catch (e) {
            throw failure(e);
          }
        };

        // Streaming only for a caller that shows pieces; a server that rejects it (400) is asked once
        // more in one piece – the same provider, a rejected request is not billed.
        let res = await send(!!req.onToken);
        if (req.onToken && res.status === 400) res = await send(false);

        if (!res.ok) {
          let detail = `HTTP ${res.status}`;
          try {
            const parsed = errorBodySchema.safeParse(await res.json());
            const err = parsed.success ? parsed.data.error : undefined;
            const message = typeof err === 'string' ? err : err?.message;
            if (message) detail += `: ${message.slice(0, 200)}`;
          } catch {
            // no JSON body – the status code says enough
          }
          throw mapStatus(res, detail);
        }

        let json: unknown;
        if (req.onToken && (res.headers.get('content-type') ?? '').includes('text/event-stream')) {
          try {
            json = await collectStream(res, req.onToken, idle?.touch);
          } catch (e) {
            if (e instanceof AiError) throw e;
            throw failure(e);
          }
        } else {
          try {
            json = await res.json();
          } catch (e) {
            if (req.signal?.aborted || timeout.aborted) throw failure(e);
            throw new AiError('invalid-response', 'answer is not JSON');
          }
        }
        const parsed = responseSchema.safeParse(json);
        if (!parsed.success) throw new AiError('invalid-response', 'unexpected answer format');
        const { message, finish_reason: finishReason } = parsed.data.choices[0]!;
        if (message.refusal) throw new AiError('refusal');
        const truncated = finishReason === 'length' ? { truncated: true } : {};

        const usage = usageOf(parsed.data.usage);
        const model = parsed.data.model || opts.model;
        const content = textOf(message.content).trim();

        // Native tool calls.
        const rawCalls = message.tool_calls ?? [];
        if (rawCalls.length > 0) {
          const toolCalls: CompletionResult['toolCalls'] = [];
          for (const call of rawCalls) {
            const args = call.function.arguments;
            let input: unknown = args ?? {};
            if (typeof args === 'string') {
              try {
                input = args.trim() ? (JSON.parse(args) as unknown) : {};
              } catch {
                continue; // unparseable arguments: not a usable call
              }
            }
            toolCalls.push({ name: call.function.name, input });
          }
          if (toolCalls.length === 0)
            throw new AiError('invalid-response', 'tool arguments are not JSON');
          return { toolCalls, text: content, usage, model, ...truncated };
        }

        // JSON mode: the tool call is in the text.
        if (useTools && toolMode === 'json') {
          const answer = jsonToolAnswer.safeParse(extractJsonObject(content));
          if (answer.success) {
            return {
              toolCalls: [{ name: answer.data.tool, input: answer.data.input }],
              text: '',
              usage,
              model,
            };
          }
          // Empty, or a JSON attempt that is not a tool call: unusable. Plain prose is passed on as text.
          if (content === '' || content.includes('{')) {
            throw new AiError('invalid-response', 'no usable tool call in the answer');
          }
        }
        return { toolCalls: [], text: content, usage, model, ...truncated };
      } finally {
        idle?.stop();
      }
    },
  };
}
