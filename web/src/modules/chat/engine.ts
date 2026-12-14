/**
 * Answers for the chat module. Two engines: the built-in local model (0 tokens, offline) and the
 * configured providers through the router (cost counted in the statistics like every other call).
 * Only the conversation of this chat leaves the device – and for a cloud engine only text the
 * user typed plus data they explicitly attached (`context.ts`, shown before sending). The chat
 * never sees the password vault; modules without `aiSchema` do not exist for it.
 */
import { loadAiSchemas } from '@/core/ai/scope';
import { recordAttempts } from '@/core/ai/assistant';
import { findModelByFile } from '@/core/ai/local/catalogue';
import { chatModelOf, type LocalChatModel } from '@/core/ai/local/own';
import { getLocalPrefs, recordLocalSpeed } from '@/core/ai/local/prefs';
import { formatChatTurns } from '@/core/ai/local/prompts/chat';
import { withLocalModel } from '@/core/ai/local/state';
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
import type { LocalSampling } from '@/core/platform/localModel';
import { autoTitle, byTime, inputCharsOf, toTurns } from './logic';
import type { Turn } from '@/core/ai/local/prompts/chat';
import { tChat } from '@/strings.chat';
import { loadAiConfig, providerRef, routerEntries } from '@/core/ai/config';
import { loadModuleStates } from '@/core/modules/activation';
import { chatContextManifests, loadChatContext } from '@/core/modules/chatContext';
import { activeManifests } from '@/core/modules/contributions';
import { contextModules, MAX_TOKENS_LOCAL_CONTEXT } from './context';
import {
  baseModelOf,
  engineOf,
  fitProfile,
  profileGate,
  profileParamsError,
  samplingOf,
} from './profile';
import { defaultChatEntry, entryOfThread, fittingModel } from './providerChoice';
import { messageRepo, threadRepo } from './repo';
import type { Message, Profile, Thread } from './schema';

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

export const BASE_SYSTEM =
  'You are a helpful, concise assistant inside the personal organiser app Nemo. Answer in the language of the question (German by default). You cannot see the user\'s data except what is quoted in the question as "Daten aus der App"; never invent entries, amounts or dates. Use Markdown sparingly.';

/**
 * When no data is quoted and the user asks about or wants to change their app data: how to attach it (never ask
 * them to paste it). Built at call time from the UI's own words (the settings button's name, the settings section and the
 * composer switch, in the
 * current language); `names` = the modules this chat could attach (names only, no data).
 */
export function attachHint(names: readonly string[]): string {
  const c = tChat.context;
  return `If no "Daten aus der App" are quoted and the user asks about their app data or wants to change it, do not ask them to paste data in. Tell them how to attach it: open this chat's settings with the button „${tChat.systemPrompt}“ at the top, tick the module under „${c.title}“, make sure „${c.attach}“ is switched on below the message field, then ask again.${
    names.length ? ` Modules that can be attached: ${names.join(', ')}.` : ''
  }`;
}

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

/** What one engine call produced (before anything is stored). */
interface EngineAnswer {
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

/** The system prompt of a chat and whether an attached module asked for a longer answer format. */
interface ChatSystem {
  system: string;
  /** A module with answer instructions is attached (a local answer may then be longer). */
  instructed: boolean;
  /** The chat's profile (ready on this device): the engine is the built-in model, nothing else. */
  profile?: Profile;
}

/**
 * The system prompt of a chat: the base one, how to attach data (the attachable modules' names only), the answer
 * instructions of attached `chatContext` modules (instructions only, never data), then the chat's own instruction.
 */
async function systemOf(
  thread: Pick<Thread, 'systemPrompt' | 'contextModules'>,
  profile?: Profile,
): Promise<ChatSystem> {
  const manifests = activeManifests(await loadModuleStates().catch(() => undefined));
  await loadAiSchemas(manifests);
  // How to attach data only while nothing is attached to this chat.
  const parts = [
    BASE_SYSTEM,
    ...(thread.contextModules.length === 0
      ? [attachHint(contextModules(manifests).map((m) => m.name))]
      : []),
  ];
  let instructed = false;
  for (const m of chatContextManifests(manifests)) {
    if (!thread.contextModules.includes(m.id)) continue;
    const text = (await loadChatContext(m))?.instructions?.().trim();
    if (!text) continue;
    parts.push(text);
    instructed = true;
  }
  // A profile's instructions take the place of the chat's own instruction.
  const own = profile ? profile.instructions.trim() : thread.systemPrompt?.trim();
  if (own) parts.push(own);
  return { system: parts.join('\n\n'), instructed, ...(profile ? { profile } : {}) };
}

/**
 * The built-in model that answers `thread`: its own (`localModel`, a catalogue model or an own GGUF
 * file with a template) when that one is installed on this device, else the device's chosen model.
 */
async function localModelOf(thread: Stored<Thread>): Promise<LocalChatModel | undefined> {
  if (thread.localModel) {
    const status = await getPlatform()
      .localModel.status()
      .catch(() => undefined);
    const own = chatModelOf(thread.localModel, status);
    if (own && status?.models.some((m) => m.file === own.file)) return own;
  }
  return findModelByFile(getLocalPrefs().file);
}

/**
 * Asks the chat's own engine (local model, or the router with the chat's provider pin and agent
 * options) for an answer to `turns` (ending with the user's turn). Books the provider call in the
 * usage statistics; stores nothing in the chat.
 */
async function askEngine(
  thread: Stored<Thread>,
  { system, instructed, profile }: ChatSystem,
  turns: Turn[],
  opts: ReplyOptions,
): Promise<{ ok: true; answer: EngineAnswer } | ReplyFailure> {
  const last = turns[turns.length - 1];
  if (!last) return { ok: false, error: 'no-engine', detail: 'no question' };
  // The model this turn asks for (named in "model not found"); the entry's own when unset.
  let askedModel = opts.model?.trim() || thread.model || undefined;
  let answer: EngineAnswer;
  try {
    if (profile) {
      const result = await askProfile(profile, system, instructed, turns, opts);
      if (!result.ok) return result;
      answer = result.answer;
    } else if (thread.engine === 'local') {
      const entry = await localModelOf(thread);
      if (!entry) return { ok: false, error: 'local-unavailable' };
      const result = await generateLocal(
        entry,
        formatChatTurns(entry.template, system, turns),
        instructed,
        opts,
      );
      if (!result.ok) return result;
      answer = result.answer;
    } else {
      if (!opts.provider) return { ok: false, error: 'no-engine' };
      const pin = await pinOf(thread);
      // An older chat with cloud answers but no pin: which provider has its history is unknown, so
      // the user picks one (never a guess).
      if (pin === 'unknown') return { ok: false, error: 'provider-paused', detail: 'not-set-up' };
      // Provider and model must belong together: a model the provider cannot serve is never sent (providerChoice.ts).
      const entries = await routerEntries(await loadAiConfig());
      const target = pin === undefined ? defaultChatEntry(entries) : entryOfThread(thread, entries);
      const chosen = opts.model?.trim();
      if (chosen && !fittingModel(chosen, target?.entry)) {
        return { ok: false, error: 'model-not-found', model: chosen };
      }
      // The chat's own model only where its provider serves it (else the entry's, as the start repair leaves it).
      askedModel = chosen || fittingModel(thread.model, target?.entry);
      // A new chat goes to the provider with a stored key before a keyless one (Ollama): see defaultChatEntry.
      const chatPin =
        pin ??
        (target && target !== entries[0]
          ? { providerId: target.entry.id, ref: providerRef(target.entry) }
          : undefined);
      const response = await opts.provider.complete({
        system,
        history: turns.slice(0, -1),
        pin: chatPin,
        user: last.content,
        tools: [],
        signal: opts.signal,
        ...(opts.onToken ? { onToken: opts.onToken } : {}),
        maxTokens: cloudMaxTokens(thread),
        // Agent options of this chat; a provider ignores what it does not support.
        ...(askedModel ? { model: askedModel } : {}),
        ...(thread.effort ? { effort: thread.effort } : {}),
        ...(thread.thinking ? { thinking: true } : {}),
        cache: true,
      });
      await recordAttempts(response.attempts);
      answer = {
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
        await threadRepo.update(thread.id, {
          providerId: response.providerId,
          providerLabel: response.providerLabel,
          providerRef: response.providerRef,
        });
      }
      await recordUsage({
        provider: response.providerId ?? opts.provider.id,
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
    }
  } catch (e) {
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
  if (!answer.text) {
    // Cut off before any answer text (e.g. thinking used the whole limit): say so, not "unreadable".
    return {
      ok: false,
      error: answer.truncated ? 'truncated' : 'invalid-response',
      ...(answer.stage === 'cloud' ? { model: askedModel ?? answer.model } : {}),
    };
  }
  if (answer.stage === 'local') {
    await recordUsage({
      provider: 'local-model',
      model: answer.model,
      inputTokens: answer.usage.inputTokens,
      outputTokens: answer.usage.outputTokens,
      cacheHit: false,
      outcome: 'ok',
      stage: 'local',
    });
  }
  return { ok: true, answer };
}

/**
 * A profile answers: always the built-in model, its base model, its examples before the history (never trimmed) and
 * its parameters, checked before anything is sent. Never the router, never the device's other model.
 */
async function askProfile(
  profile: Profile,
  system: string,
  instructed: boolean,
  turns: Turn[],
  opts: ReplyOptions,
): Promise<{ ok: true; answer: EngineAnswer } | ReplyFailure> {
  const bad = profileParamsError(profile);
  if (bad) return { ok: false, error: 'profile-params', detail: bad };
  const entry = baseModelOf(profile);
  const status = await getPlatform()
    .localModel.status()
    .catch(() => undefined);
  if (!entry || !status?.models.some((m) => m.file === entry.file)) {
    return { ok: false, error: 'profile-model-missing', model: entry?.label ?? profile.baseModel };
  }
  const fit = fitProfile(profile);
  const prompt = formatChatTurns(entry.template, system, turns, {
    prefix: fit.prefix,
    maxChars: fit.historyChars,
  });
  return generateLocal(entry, prompt, instructed, opts, samplingOf(profile));
}

/**
 * One answer of the built-in model: load, generate and speed record in one section (another caller cannot swap the
 * model in between). `sampling` only for a profile; left out, the request stays greedy as before.
 */
async function generateLocal(
  entry: LocalChatModel,
  prompt: string,
  instructed: boolean,
  opts: ReplyOptions,
  sampling?: LocalSampling,
): Promise<{ ok: true; answer: EngineAnswer } | ReplyFailure> {
  const result = await withLocalModel(
    entry.file,
    async () => {
      if (opts.signal?.aborted) return 'aborted' as const;
      const generated = await getPlatform().localModel.generate(
        {
          prompt,
          // A module's answer format (a plan over many days) needs more room; the context window still holds it.
          maxTokens: instructed ? MAX_TOKENS_LOCAL_CONTEXT : MAX_TOKENS_LOCAL,
          // „Genau“ and every chat without a profile: no `sampling` key at all (today's greedy answer).
          ...(sampling ? { sampling } : {}),
        },
        { signal: opts.signal, onToken: opts.onToken },
      );
      if (generated.stop === 'cancelled') return 'aborted' as const;
      recordLocalSpeed(entry.file, generated);
      return generated;
    },
    opts.signal,
  );
  if (!result && opts.signal?.aborted) return { ok: false, error: 'aborted' };
  if (!result) return { ok: false, error: 'local-unavailable' };
  if (result === 'aborted') return { ok: false, error: 'aborted' };
  return {
    ok: true,
    answer: {
      text: result.text.trim(),
      usage: { inputTokens: result.promptTokens, outputTokens: result.generatedTokens },
      model: entry.label,
      stage: 'local',
      truncated: false,
    },
  };
}

/**
 * The chat's setup for one engine call: its system prompt, and for a chat with a profile the profile itself – or the
 * reason it cannot answer here. A chat with `profileId` never gets a setup without its profile (no other engine).
 */
async function setupOf(thread: Stored<Thread>): Promise<ChatSystem | ReplyFailure> {
  const gate = await profileGate(thread);
  if (gate.kind === 'no-runtime') return { ok: false, error: 'profile-no-runtime' };
  if (gate.kind === 'missing') return { ok: false, error: 'profile-missing' };
  return systemOf(thread, gate.kind === 'ready' ? gate.profile : undefined);
}

/**
 * The chat's sums after one more answer: the provider's figures are added; without figures the
 * answer is counted as unmetered (never as 0 tokens).
 */
function sumsAfter(thread: Stored<Thread>, answer: EngineAnswer): Partial<Thread> {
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

/**
 * Answers the last user message of the chat and stores the answer. A failure stores nothing, so
 * "try again" is the same call. The first user message gives an automatic title.
 */
export async function generateReply(threadId: string, opts: ReplyOptions): Promise<ReplyResult> {
  // "KI abschalten": no model, no provider, no matter which engine the chat has.
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const thread = await threadRepo.get(threadId);
  if (!thread) return { ok: false, error: 'no-thread' };
  const setup = await setupOf(thread);
  if ('ok' in setup) return setup;
  const stored = await messagesOf(threadId);
  // Attached data only to the engine its preview was for (this request's engine).
  const engine = engineOf(thread);
  const turns = toTurns(stored, engine);
  const system = setup;
  const asked = await askEngine(thread, system, turns, opts);
  if (!asked.ok) return asked;
  // Stopped while the engine was still working (a provider that ignores the signal): nothing is stored, so a
  // late answer never lands in the chat after the user has moved on.
  if (opts.signal?.aborted) return { ok: false, error: 'aborted' };
  const { answer } = asked;
  const { usage } = answer;

  // No figures from the provider: store "unknown", never 0 tokens (and no cost).
  const missing = !!usage.unreported;
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  const message = await messageRepo.create({
    threadId,
    role: 'assistant',
    content: answer.text,
    stage: answer.stage,
    model: answer.model,
    ...(answer.providerLabel ? { providerLabel: answer.providerLabel } : {}),
    ...(missing
      ? { usageMissing: true }
      : {
          tokensIn: usage.inputTokens,
          tokensOut: usage.outputTokens,
          ...(cacheRead ? { tokensCached: cacheRead } : {}),
          ...(cacheWrite ? { tokensCacheWrite: cacheWrite } : {}),
          ...(answer.costUsd !== undefined ? { costUsd: answer.costUsd } : {}),
        }),
    inputChars: inputCharsOf(system.system, stored, turns, engine),
    ...(answer.effort ? { effort: answer.effort } : {}),
    ...(answer.thinking ? { thinking: answer.thinking } : {}),
    ...(answer.truncated ? { truncated: true } : {}),
  });
  const first = stored.find((m) => m.role === 'user');
  await threadRepo.update(threadId, {
    ...sumsAfter(thread, answer),
    ...(thread.autoTitle && first ? { title: autoTitle(first.content) } : {}),
  });
  return { ok: true, message };
}

/** One try-out answer of the playground: text and figures, nothing is stored. */
export type TryResult =
  { ok: true; text: string; tokensIn: number; tokensOut: number } | ReplyFailure;

/**
 * The playground's try-out (`/chat/playground`): one question to the profile as it stands in the form (saved or not),
 * or – `side: 'base'` – to its base model without instructions, examples or parameters (the comparison). The same way
 * a chat with this profile answers: the built-in model and its base model only, checked before sending, never the
 * router and never the device's other model. Nothing is stored, no chat is created; usage counts as a local answer.
 */
export async function tryProfile(
  profile: Profile,
  question: string,
  side: 'profile' | 'base',
  opts: Pick<ReplyOptions, 'signal' | 'onToken'>,
): Promise<TryResult> {
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const turns: Turn[] = [{ role: 'user', content: question.trim() }];
  const empty = { contextModules: [] };
  let result: { ok: true; answer: EngineAnswer } | ReplyFailure;
  if (side === 'profile') {
    const { system, instructed } = await systemOf(empty, profile);
    result = await askProfile(profile, system, instructed, turns, opts);
  } else {
    const entry = baseModelOf(profile);
    const status = await getPlatform()
      .localModel.status()
      .catch(() => undefined);
    if (!entry || !status?.models.some((m) => m.file === entry.file)) {
      return {
        ok: false,
        error: 'profile-model-missing',
        model: entry?.label ?? profile.baseModel,
      };
    }
    const { system, instructed } = await systemOf(empty);
    result = await generateLocal(
      entry,
      formatChatTurns(entry.template, system, turns),
      instructed,
      opts,
    );
  }
  if (!result.ok) return result;
  const { answer } = result;
  if (!answer.text) return { ok: false, error: 'invalid-response' };
  await recordUsage({
    provider: 'local-model',
    model: answer.model,
    inputTokens: answer.usage.inputTokens,
    outputTokens: answer.usage.outputTokens,
    cacheHit: false,
    outcome: 'ok',
    stage: 'local',
  });
  return {
    ok: true,
    text: answer.text,
    tokensIn: answer.usage.inputTokens,
    tokensOut: answer.usage.outputTokens,
  };
}

/** What the engine is asked for when a long chat continues in a new one (English, like the system prompt). */
export const SUMMARY_INSTRUCTION =
  'Summarise this conversation so it can be continued in a new chat: goals, facts and figures given, decisions, open questions. At most 250 words. Write in the language of the conversation.';

export type SummaryResult = { ok: true; threadId: string } | ReplyFailure;

/**
 * Saving tip "Neuer Chat mit Zusammenfassung": the chat's own engine (same provider pin, model and
 * options) summarises the whole conversation once. The call is booked on this chat like an answer
 * (sums, statistics), but no message is stored here. A new chat with the same setup starts with the
 * summary as its first (user) message; this one stays as it is.
 */
export async function summarizeToNewChat(
  threadId: string,
  opts: Pick<ReplyOptions, 'provider' | 'signal'>,
): Promise<SummaryResult> {
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const thread = await threadRepo.get(threadId);
  if (!thread) return { ok: false, error: 'no-thread' };
  const setup = await setupOf(thread);
  if ('ok' in setup) return setup;
  const stored = await messagesOf(threadId);
  // The whole conversation (a trailing answer included), then the instruction as the user's turn. No question carries
  // its attached data (only the marker): it was shown for that question, not for a summary.
  const turns = toTurns(stored, null);
  const tail = stored.filter((m) => m.role === 'assistant').at(-1);
  const lastQuestion = stored.filter((m) => m.role === 'user').at(-1);
  if (tail && (!lastQuestion || byTime(lastQuestion, tail) < 0)) {
    turns.push({ role: 'assistant', content: tail.content });
  }
  if (turns.length === 0) return { ok: false, error: 'no-engine', detail: 'no question' };
  const end = turns[turns.length - 1]!;
  if (end.role === 'user') end.content += `\n\n${SUMMARY_INSTRUCTION}`;
  else turns.push({ role: 'user', content: SUMMARY_INSTRUCTION });

  // Streamed (pieces discarded), so the chat's own output limit applies: no HTTP timeout on long
  // histories, and thinking does not eat a small extra cap.
  const asked = await askEngine(thread, setup, turns, {
    ...opts,
    onToken: () => {},
  });
  if (!asked.ok) return asked;
  const { answer } = asked;
  await threadRepo.update(threadId, sumsAfter(thread, answer));
  // A cut-off summary would carry only part of the chat: the call stays booked, no new chat starts.
  if (answer.truncated) {
    return {
      ok: false,
      error: 'truncated',
      ...(answer.stage === 'cloud' ? { model: thread.model || answer.model } : {}),
    };
  }
  // The pin the engine may have set during the call: the new chat stays with the provider that wrote
  // the summary (AI1).
  const pinned = (await threadRepo.get(threadId)) ?? thread;

  const created = await threadRepo.create({
    title: tChat.tips.summaryThreadTitle(thread.title),
    autoTitle: false,
    pinned: false,
    archived: false,
    engine: engineOf(thread),
    // The profile goes along: the new chat stays on the built-in model.
    ...(thread.profileId ? { profileId: thread.profileId } : {}),
    contextModules: [...thread.contextModules],
    ...(thread.contextOptions ? { contextOptions: { ...thread.contextOptions } } : {}),
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    ...(pinned.providerId
      ? {
          providerId: pinned.providerId,
          providerLabel: pinned.providerLabel,
          providerRef: pinned.providerRef,
        }
      : {}),
    ...(thread.model ? { model: thread.model } : {}),
    ...(thread.effort ? { effort: thread.effort } : {}),
    ...(thread.thinking ? { thinking: thread.thinking } : {}),
    ...(thread.maxTokens ? { maxTokens: thread.maxTokens } : {}),
    ...(thread.systemPrompt ? { systemPrompt: thread.systemPrompt } : {}),
  });
  await messageRepo.create({
    threadId: created.id,
    role: 'user',
    content: `${tChat.tips.summaryPrefix}\n\n${answer.text}`,
  });
  return { ok: true, threadId: created.id };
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
    // The chat's own model belonged to the old provider: the new one answers with its own default.
    model: undefined,
  });
}

/**
 * Stores a question (with the data attached to it, as sent) and returns it. `contextEngine`: the engine the preview
 * of `context` was shown for (the data goes only there); absent counts as `local`.
 */
export async function addQuestion(
  threadId: string,
  content: string,
  context?: string,
  contextEngine?: Thread['engine'],
): Promise<Stored<Message>> {
  return messageRepo.create({
    threadId,
    role: 'user',
    content: content.trim(),
    ...(context ? { context, ...(contextEngine ? { contextEngine } : {}) } : {}),
  });
}

/** "Neu generieren": drops the last answer, the caller asks again. */
export async function dropLastAnswer(threadId: string): Promise<void> {
  const all = await messagesOf(threadId);
  const last = all[all.length - 1];
  if (last?.role === 'assistant') await messageRepo.remove(last.id);
}

/**
 * Edits a question and drops everything after it (the answers no longer fit). Its attached data goes too: it was
 * shown for the old question.
 */
export async function editQuestion(
  threadId: string,
  messageId: string,
  content: string,
  at: number,
): Promise<void> {
  const all = await messagesOf(threadId);
  const index = all.findIndex((m) => m.id === messageId);
  if (index < 0 || all[index]!.role !== 'user') return;
  await messageRepo.update(messageId, {
    content: content.trim(),
    editedAt: at,
    context: undefined,
    contextEngine: undefined,
  });
  await messageRepo.removeMany(all.slice(index + 1).map((m) => m.id));
}

export async function deleteThread(threadId: string): Promise<void> {
  const all = await messagesOf(threadId);
  await messageRepo.removeMany(all.map((m) => m.id));
  await threadRepo.remove(threadId);
}
