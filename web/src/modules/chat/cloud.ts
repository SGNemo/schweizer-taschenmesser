/**
 * The chat's provider calls, shared by the plain answer (`engine.ts`) and the access loop (`access.ts`): where a
 * request may go (the pin, AI1), which model it asks for, how a response is booked (statistics, pin) and how a throw
 * becomes a failure the chat shows. Nothing here builds turns or stores a message.
 */
import { recordAttempts } from '@/core/ai/assistant';
import { loadAiConfig, providerRef, routerEntries } from '@/core/ai/config';
import {
  AiError,
  type AiErrorCode,
  type AiProvider,
  type CompletionRequest,
  type CompletionResult,
  type TokenUsage,
} from '@/core/ai/providers/types';
import { recordUsage } from '@/core/ai/usage';
import type { Stored } from '@/core/db/types';
import { defaultChatEntry, entryOfThread, fittingModel } from './providerChoice';
import { messageRepo, threadRepo } from './repo';
import type { Message, Thread } from './schema';

export type ChatErrorCode =
  AiErrorCode | 'no-engine' | 'local-unavailable' | 'no-thread' | 'ai-off' | ProfileErrorCode;

/**
 * A chat with a profile that cannot answer here. Never a fallback to another engine: `profile-no-runtime` (browser,
 * phone, build without the runtime), `profile-missing` (not on this device), `profile-model-missing` (its base model
 * is not installed; `model` names it), `profile-params` (a parameter out of range; `detail` names it, nothing sent).
 */
export type ProfileErrorCode =
  'profile-no-runtime' | 'profile-missing' | 'profile-model-missing' | 'profile-params';

/** A failed answer: the code, the provider's message and what identifies the call (never content). */
export interface ReplyFailure {
  ok: false;
  error: ChatErrorCode;
  detail?: string;
  /** HTTP status of the provider's answer. */
  status?: number;
  /** The provider's request id. */
  requestId?: string;
  /** `Retry-After` of a rate limit, in ms. */
  retryAfterMs?: number;
  /** The model the request asked for. */
  model?: string;
}

export type ReplyResult = { ok: true; message: Stored<Message> } | ReplyFailure;

/** What one engine call (or the calls of one access loop, summed) produced (before anything is stored). */
export interface EngineAnswer {
  text: string;
  usage: TokenUsage;
  model: string;
  stage: 'local' | 'cloud';
  costUsd?: number;
  providerLabel?: string;
  thinking?: string;
  effort?: Thread['effort'];
  truncated: boolean;
}

/**
 * Default output limit of a cloud answer (streamed, so no HTTP timeout). Current Claude models always
 * think, and thinking counts against this limit: a small one ends in an empty, cut-off answer.
 */
const MAX_TOKENS_CLOUD = 16_000;
/** Thinking eats into the output limit; below this a thinking answer would be cut short. */
const MIN_TOKENS_THINKING = 8192;

/** Output limit of a cloud turn from the chat's agent options. */
export function cloudMaxTokens(thread: Pick<Thread, 'maxTokens' | 'thinking'>): number {
  const base = thread.maxTokens ?? MAX_TOKENS_CLOUD;
  return thread.thinking ? Math.max(base, MIN_TOKENS_THINKING) : base;
}

/**
 * Where a cloud turn may go (AI1): the provider the chat first went to; `unknown` for chats from
 * before the pin that already have cloud answers; a new chat has no pin yet.
 */
async function pinOf(
  thread: Stored<Thread>,
): Promise<{ providerId: string; ref?: string } | 'unknown' | undefined> {
  if (thread.providerId) return { providerId: thread.providerId, ref: thread.providerRef };
  // Deleted answers count too: "Neu generieren" or editing must not turn an older chat into a new one.
  const cloudBefore = await messageRepo.table
    .where('threadId')
    .equals(thread.id)
    .filter((m: Message) => m.role === 'assistant' && m.stage === 'cloud')
    .count();
  return cloudBefore > 0 ? 'unknown' : undefined;
}

/** Everything of a provider request but the conversation and the tools. */
export type CloudRequest = Omit<CompletionRequest, 'system' | 'history' | 'user' | 'tools'>;

export interface CloudOptions {
  provider?: AiProvider;
  signal?: AbortSignal;
  onToken?: (piece: string) => void;
  model?: string;
}

/**
 * The request options of one cloud turn of `thread`: pin, the model its provider serves, agent options, signal,
 * streaming, cache. Provider and model must belong together: a model the provider cannot serve is never sent.
 */
export async function cloudRequest(
  thread: Stored<Thread>,
  opts: CloudOptions,
): Promise<{ ok: true; request: CloudRequest; askedModel?: string } | ReplyFailure> {
  if (!opts.provider) return { ok: false, error: 'no-engine' };
  const pin = await pinOf(thread);
  // An older chat with cloud answers but no pin: which provider has its history is unknown, so
  // the user picks one (never a guess).
  if (pin === 'unknown') return { ok: false, error: 'provider-paused', detail: 'not-set-up' };
  const entries = await routerEntries(await loadAiConfig());
  const target = pin === undefined ? defaultChatEntry(entries) : entryOfThread(thread, entries);
  const chosen = opts.model?.trim();
  if (chosen && !fittingModel(chosen, target?.entry)) {
    return { ok: false, error: 'model-not-found', model: chosen };
  }
  // The chat's own model only where its provider serves it (else the entry's, as the start repair leaves it).
  const askedModel = chosen || fittingModel(thread.model, target?.entry);
  // A new chat goes to the provider with a stored key before a keyless one (Ollama): see defaultChatEntry.
  const chatPin =
    pin ??
    (target && target !== entries[0]
      ? { providerId: target.entry.id, ref: providerRef(target.entry) }
      : undefined);
  return {
    ok: true,
    ...(askedModel ? { askedModel } : {}),
    request: {
      pin: chatPin,
      signal: opts.signal,
      ...(opts.onToken ? { onToken: opts.onToken } : {}),
      maxTokens: cloudMaxTokens(thread),
      // Agent options of this chat; a provider ignores what it does not support.
      ...(askedModel ? { model: askedModel } : {}),
      ...(thread.effort ? { effort: thread.effort } : {}),
      ...(thread.thinking ? { thinking: true } : {}),
      cache: true,
    },
  };
}

/**
 * Books one provider response: fallback attempts, the pin (the chat stays with the provider that answered, AI1;
 * `thread` is updated in place so a later call of the same question goes there too) and the usage statistics.
 */
export async function bookCloud(
  thread: Stored<Thread>,
  response: CompletionResult,
  provider: AiProvider,
): Promise<EngineAnswer> {
  await recordAttempts(response.attempts);
  const answer: EngineAnswer = {
    text: response.text.trim(),
    usage: response.usage,
    model: response.model,
    stage: 'cloud',
    costUsd: response.costUsd,
    providerLabel: response.providerLabel,
    thinking: response.thinking,
    effort: thread.effort,
    truncated: !!response.truncated,
  };
  if (
    response.providerId &&
    (response.providerId !== thread.providerId || response.providerRef !== thread.providerRef)
  ) {
    const pin = {
      providerId: response.providerId,
      providerLabel: response.providerLabel,
      providerRef: response.providerRef,
    };
    await threadRepo.update(thread.id, pin);
    Object.assign(thread, pin);
  }
  await recordUsage({
    provider: response.providerId ?? provider.id,
    model: answer.model,
    inputTokens: answer.usage.inputTokens,
    outputTokens: answer.usage.outputTokens,
    cacheHit: false,
    outcome: 'ok',
    viaFallback: (response.attempts?.length ?? 0) > 0,
    costUsd: answer.costUsd,
    stage: 'cloud',
    ...(answer.usage.unreported ? { unmetered: true as const } : {}),
  });
  return answer;
}

/** The answers of one access loop as one: tokens and cost add up; unknown figures stay unknown. */
export function sumAnswers(answers: readonly EngineAnswer[], text: string): EngineAnswer {
  const last = answers[answers.length - 1]!;
  const unreported = answers.some((a) => a.usage.unreported);
  const sum = (pick: (u: TokenUsage) => number | undefined) =>
    answers.reduce((n, a) => n + (pick(a.usage) ?? 0), 0);
  const cacheRead = sum((u) => u.cacheReadTokens);
  const cacheWrite = sum((u) => u.cacheWriteTokens);
  const priced = answers.some((a) => a.costUsd !== undefined);
  return {
    ...last,
    text: text.trim(),
    usage: {
      inputTokens: sum((u) => u.inputTokens),
      outputTokens: sum((u) => u.outputTokens),
      ...(cacheRead ? { cacheReadTokens: cacheRead } : {}),
      ...(cacheWrite ? { cacheWriteTokens: cacheWrite } : {}),
      ...(unreported ? { unreported: true as const } : {}),
    },
    ...(priced ? { costUsd: answers.reduce((n, a) => n + (a.costUsd ?? 0), 0) } : {}),
    thinking: answers.map((a) => a.thinking).find(Boolean),
    truncated: last.truncated,
  };
}

/** A throw of an engine call as the failure the chat shows (and the pin it leaves, AI1). */
export async function failureOf(
  e: unknown,
  thread: Stored<Thread>,
  opts: Pick<CloudOptions, 'signal'>,
  askedModel: string | undefined,
): Promise<ReplyFailure> {
  if (e instanceof AiError) {
    await recordAttempts(e.attempts);
    // The chat was handed to this provider (even without an answer, also when stopped): it stays
    // there, so "try again" cannot hand the history and attached data to another one. Fails safe
    // when nothing went out (notice declined): the user is only asked to choose.
    const { reached } = e;
    if (thread.engine !== 'local' && !thread.providerId && reached) {
      await threadRepo.update(thread.id, {
        providerId: reached.providerId,
        providerLabel: reached.label,
        providerRef: reached.ref,
      });
    }
    return {
      ok: false,
      error: e.code,
      detail: e.message,
      ...(e.status !== undefined ? { status: e.status } : {}),
      ...(e.requestId ? { requestId: e.requestId } : {}),
      ...(e.retryAfterMs !== undefined ? { retryAfterMs: e.retryAfterMs } : {}),
      ...(askedModel ? { model: askedModel } : {}),
    };
  }
  if (opts.signal?.aborted) return { ok: false, error: 'aborted' };
  return { ok: false, error: 'unavailable', detail: e instanceof Error ? e.message : String(e) };
}

/** The chat's sums after one more answer: the provider's figures are added; without figures it counts as unmetered. */
export function sumsAfter(thread: Stored<Thread>, answer: EngineAnswer): Partial<Thread> {
  const { usage } = answer;
  if (usage.unreported) return { unmeteredAnswers: (thread.unmeteredAnswers ?? 0) + 1 };
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  return {
    tokensIn: thread.tokensIn + usage.inputTokens,
    tokensOut: thread.tokensOut + usage.outputTokens,
    ...(cacheRead ? { tokensCached: (thread.tokensCached ?? 0) + cacheRead } : {}),
    ...(cacheWrite ? { tokensCacheWrite: (thread.tokensCacheWrite ?? 0) + cacheWrite } : {}),
    costUsd: thread.costUsd + (answer.costUsd ?? 0),
  };
}
