/**
 * Answers for the chat module. Two engines: the built-in local model (0 tokens, offline) and the
 * configured providers through the router (cost counted in the statistics like every other call).
 * Only the conversation of this chat leaves the device – and for a cloud engine only text the
 * user typed plus data they explicitly attached (`context.ts`, shown before sending). The chat
 * never sees the password vault; modules without `aiSchema` do not exist for it.
 */
import { recordAttempts } from '@/core/ai/assistant';
import { findModelByFile } from '@/core/ai/local/catalogue';
import { getLocalPrefs } from '@/core/ai/local/prefs';
import { formatChatTurns } from '@/core/ai/local/prompts/chat';
import { ensureLoaded } from '@/core/ai/local/state';
import {
  AiError,
  type AiErrorCode,
  type AiProvider,
  type TokenUsage,
} from '@/core/ai/providers/types';
import { isAiOn } from '@/core/ai/switch';
import { recordUsage } from '@/core/ai/usage';
import { notDeleted } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import { autoTitle, byTime, inputCharsOf, toTurns } from './logic';
import { messageRepo, threadRepo } from './repo';
import type { Message, Thread } from './schema';

export type ChatErrorCode =
  AiErrorCode | 'no-engine' | 'local-unavailable' | 'no-thread' | 'ai-off';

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

export const BASE_SYSTEM =
  'You are a helpful, concise assistant inside the personal organiser app Nemo. Answer in the language of the question (German by default). You cannot see the user\'s data except what is quoted in the question as "Daten aus der App"; never invent entries, amounts or dates. Use Markdown sparingly.';

const MAX_TOKENS_LOCAL = 800;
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

export interface ReplyOptions {
  /** The configured providers as a router; undefined = none set up. */
  provider?: AiProvider;
  signal?: AbortSignal;
  /** Pieces of the answer while the model writes (local model, and providers that stream). */
  onToken?: (piece: string) => void;
  /**
   * "Mit anderem Modell neu generieren": model for this one answer instead of the chat's. The chat
   * stays with its provider (pin) – only a model of that provider is asked.
   */
  model?: string;
}

/** Messages of a chat in order. */
export async function messagesOf(threadId: string): Promise<Stored<Message>[]> {
  // Index `threadId`: only this chat's messages are read, not every message of every chat.
  const rows = await messageRepo.table
    .where('threadId')
    .equals(threadId)
    .filter(notDeleted)
    .toArray();
  return rows.sort(byTime);
}

/**
 * Answers the last user message of the chat and stores the answer. A failure stores nothing, so
 * "try again" is the same call. The first user message gives an automatic title.
 */
export async function generateReply(threadId: string, opts: ReplyOptions): Promise<ReplyResult> {
  // "KI abschalten": no model, no provider, no matter which engine the chat has.
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const thread = await threadRepo.get(threadId);
  if (!thread) return { ok: false, error: 'no-thread' };
  const stored = await messagesOf(threadId);
  const turns = toTurns(stored);
  const last = turns[turns.length - 1];
  if (!last) return { ok: false, error: 'no-engine', detail: 'no question' };
  const system = thread.systemPrompt?.trim()
    ? `${BASE_SYSTEM}\n\n${thread.systemPrompt.trim()}`
    : BASE_SYSTEM;

  let text: string;
  let usage: TokenUsage;
  let model: string;
  let stage: 'local' | 'cloud';
  let costUsd: number | undefined;
  let providerLabel: string | undefined;
  let thinking: string | undefined;
  let effort: Thread['effort'];
  let truncated = false;
  // The model this turn asks for (named in "model not found"); the entry's own when unset.
  const askedModel = opts.model?.trim() || thread.model || undefined;

  try {
    if (thread.engine === 'local') {
      const entry = findModelByFile(getLocalPrefs().file);
      if (!entry || !(await ensureLoaded())) {
        return { ok: false, error: 'local-unavailable' };
      }
      const result = await getPlatform().localModel.generate(
        {
          prompt: formatChatTurns(entry.template, system, turns),
          maxTokens: MAX_TOKENS_LOCAL,
        },
        { signal: opts.signal, onToken: opts.onToken },
      );
      if (result.stop === 'cancelled') return { ok: false, error: 'aborted' };
      text = result.text.trim();
      usage = { inputTokens: result.promptTokens, outputTokens: result.generatedTokens };
      model = entry.label;
      stage = 'local';
    } else {
      if (!opts.provider) return { ok: false, error: 'no-engine' };
      const pin = await pinOf(thread);
      // An older chat with cloud answers but no pin: which provider has its history is unknown, so
      // the user picks one (never a guess).
      if (pin === 'unknown') return { ok: false, error: 'provider-paused', detail: 'not-set-up' };
      const response = await opts.provider.complete({
        system,
        history: turns.slice(0, -1),
        pin,
        user: last.content,
        tools: [],
        signal: opts.signal,
        ...(opts.onToken ? { onToken: opts.onToken } : {}),
        maxTokens: cloudMaxTokens(thread),
        // Agent options of this chat; a provider ignores what it does not support.
        ...(opts.model?.trim() || thread.model
          ? { model: opts.model?.trim() || thread.model }
          : {}),
        ...(thread.effort ? { effort: thread.effort } : {}),
        ...(thread.thinking ? { thinking: true } : {}),
        cache: true,
      });
      await recordAttempts(response.attempts);
      text = response.text.trim();
      usage = response.usage;
      model = response.model;
      stage = 'cloud';
      costUsd = response.costUsd;
      providerLabel = response.providerLabel;
      thinking = response.thinking;
      effort = thread.effort;
      truncated = !!response.truncated;
      if (
        response.providerId &&
        (response.providerId !== thread.providerId || response.providerRef !== thread.providerRef)
      ) {
        await threadRepo.update(threadId, {
          providerId: response.providerId,
          providerLabel: response.providerLabel,
          providerRef: response.providerRef,
        });
      }
      await recordUsage({
        provider: response.providerId ?? opts.provider.id,
        model,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cacheHit: false,
        outcome: 'ok',
        viaFallback: (response.attempts?.length ?? 0) > 0,
        costUsd,
        stage: 'cloud',
        ...(usage.unreported ? { unmetered: true as const } : {}),
      });
    }
  } catch (e) {
    if (e instanceof AiError) {
      await recordAttempts(e.attempts);
      // The chat was handed to this provider (even without an answer, also when stopped): it stays
      // there, so "try again" cannot hand the history and attached data to another one. Fails safe
      // when nothing went out (notice declined): the user is only asked to choose.
      const { reached } = e;
      if (thread.engine !== 'local' && !thread.providerId && reached) {
        await threadRepo.update(threadId, {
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
  if (!text) {
    // Cut off before any answer text (e.g. thinking used the whole limit): say so, not "unreadable".
    return {
      ok: false,
      error: truncated ? 'truncated' : 'invalid-response',
      ...(stage === 'cloud' ? { model: askedModel ?? model } : {}),
    };
  }

  if (stage === 'local') {
    await recordUsage({
      provider: 'local-model',
      model,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cacheHit: false,
      outcome: 'ok',
      stage: 'local',
    });
  }
  // No figures from the provider: store "unknown", never 0 tokens (and no cost).
  const missing = !!usage.unreported;
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  const message = await messageRepo.create({
    threadId,
    role: 'assistant',
    content: text,
    stage,
    model,
    ...(providerLabel ? { providerLabel } : {}),
    ...(missing
      ? { usageMissing: true }
      : {
          tokensIn: usage.inputTokens,
          tokensOut: usage.outputTokens,
          ...(cacheRead ? { tokensCached: cacheRead } : {}),
          ...(cacheWrite ? { tokensCacheWrite: cacheWrite } : {}),
          ...(costUsd !== undefined ? { costUsd } : {}),
        }),
    inputChars: inputCharsOf(system, stored, turns),
    ...(effort ? { effort } : {}),
    ...(thinking ? { thinking } : {}),
    ...(truncated ? { truncated: true } : {}),
  });
  const first = stored.find((m) => m.role === 'user');
  await threadRepo.update(threadId, {
    ...(missing
      ? { unmeteredAnswers: (thread.unmeteredAnswers ?? 0) + 1 }
      : {
          tokensIn: thread.tokensIn + usage.inputTokens,
          tokensOut: thread.tokensOut + usage.outputTokens,
          ...(cacheRead ? { tokensCached: (thread.tokensCached ?? 0) + cacheRead } : {}),
          ...(cacheWrite ? { tokensCacheWrite: (thread.tokensCacheWrite ?? 0) + cacheWrite } : {}),
          costUsd: thread.costUsd + (costUsd ?? 0),
        }),
    ...(thread.autoTitle && first ? { title: autoTitle(first.content) } : {}),
  });
  return { ok: true, message };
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

/** "Anderen Anbieter wählen": the user moves the chat (with its history) to another provider. */
export async function chooseProvider(
  threadId: string,
  provider: { id: string; label: string; ref?: string },
): Promise<void> {
  await threadRepo.update(threadId, {
    providerId: provider.id,
    providerLabel: provider.label,
    providerRef: provider.ref,
  });
}

/** Stores a question (with the data attached to it, as sent) and returns it. */
export async function addQuestion(
  threadId: string,
  content: string,
  context?: string,
): Promise<Stored<Message>> {
  return messageRepo.create({
    threadId,
    role: 'user',
    content: content.trim(),
    ...(context ? { context } : {}),
  });
}

/** "Neu generieren": drops the last answer, the caller asks again. */
export async function dropLastAnswer(threadId: string): Promise<void> {
  const all = await messagesOf(threadId);
  const last = all[all.length - 1];
  if (last?.role === 'assistant') await messageRepo.remove(last.id);
}

/** Edits a question and drops everything after it (the answers no longer fit). */
export async function editQuestion(
  threadId: string,
  messageId: string,
  content: string,
  at: number,
): Promise<void> {
  const all = await messagesOf(threadId);
  const index = all.findIndex((m) => m.id === messageId);
  if (index < 0 || all[index]!.role !== 'user') return;
  await messageRepo.update(messageId, { content: content.trim(), editedAt: at });
  await messageRepo.removeMany(all.slice(index + 1).map((m) => m.id));
}

export async function deleteThread(threadId: string): Promise<void> {
  const all = await messagesOf(threadId);
  await messageRepo.removeMany(all.map((m) => m.id));
  await threadRepo.remove(threadId);
}
