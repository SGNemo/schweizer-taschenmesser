/**
 * Answers for the chat module. Two engines: the built-in local model (0 tokens, offline) and the
 * configured providers through the router (cost counted in the statistics like every other call).
 * Only the conversation of this chat leaves the device – and for a cloud engine only text the
 * user typed plus lookup results the person saw and sent (`access.ts`); a local chat looks up one module of its
 * visible set on the device (the access layer's two-step local flow, on the chat's own model). The chat never sees the password vault; modules without `aiSchema`
 * or `chatContext` do not exist for it.
 */
import { loadAiSchemas } from '@/core/ai/scope';
import { findModelByFile } from '@/core/ai/local/catalogue';
import type { LocalGenerate } from '@/core/ai/local/lookupPlanner';
import { chatModelOf, type LocalChatModel } from '@/core/ai/local/own';
import { getLocalPrefs, recordLocalSpeed } from '@/core/ai/local/prefs';
import { formatChatTurns } from '@/core/ai/local/prompts/chat';
import { formatChat } from '@/core/ai/local/prompts/v1';
import { withLocalModel } from '@/core/ai/local/state';
import { isAiOn } from '@/core/ai/switch';
import { recordUsage } from '@/core/ai/usage';
import { notDeleted } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import type { CompletionRequest } from '@/core/ai/providers/types';
import type { LocalSampling } from '@/core/platform/localModel';
import { assistantContent, autoTitle, byTime, inputCharsOf, toTurns } from './logic';
import type { Turn } from '@/core/ai/local/prompts/chat';
import { tChat } from '@/strings.chat';
import { loadModuleStates } from '@/core/modules/activation';
import { chatContextManifests, loadChatContext } from '@/core/modules/chatContext';
import { activeManifests } from '@/core/modules/contributions';
import {
  answerLocalWithAccess,
  answerWithAccess,
  bookSpent,
  resumeAnswer,
  RULES_MODEL,
  settleOpen,
  type AccessAnswer,
  type AccessExtras,
  type AccessReplyOptions,
  type LocalEngine,
} from './access';
import {
  bookCloud,
  cloudRequest,
  failureOf,
  sumsAfter,
  type EngineAnswer,
  type ReplyFailure,
  type ReplyResult,
} from './cloud';
import { MAX_TOKENS_LOCAL_CONTEXT } from './context';
import {
  baseModelOf,
  engineOf,
  fitProfile,
  profileGate,
  profileParamsError,
  samplingOf,
} from './profile';
import { messageRepo, threadRepo } from './repo';
import type { InputChars, Message, Profile, Thread } from './schema';

export {
  cloudMaxTokens,
  type ChatErrorCode,
  type ProfileErrorCode,
  type ReplyFailure,
  type ReplyResult,
} from './cloud';
export { needsPreview, setProposalState, type AccessReplyOptions } from './access';
export type { PendingRound, StoredLookup, StoredProposal } from './schema';

export const BASE_SYSTEM =
  'You are a helpful, concise assistant inside the personal organiser app Nemo. Answer in the language of the question (German by default). You cannot see the user\'s data except what is quoted in the question as "Daten aus der App"; never invent entries, amounts or dates. Use Markdown sparingly.';

const MAX_TOKENS_LOCAL = 800;
/**
 * `provider`: the configured providers as a router (undefined = none set up); `onToken`: pieces of the answer while
 * the model writes; `model`: "Mit anderem Modell neu generieren", a model of the chat's own provider for this one
 * answer; `approve` / `onRound`: router chats, see `AccessReplyOptions`.
 */
export type ReplyOptions = AccessReplyOptions;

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

/** The system prompt of a chat and whether an attached module asked for a longer answer format. */
interface ChatSystem {
  system: string;
  /** A module with answer instructions is attached (a local answer may then be longer). */
  instructed: boolean;
  /** The chat's profile (ready on this device): the engine is the built-in model, nothing else. */
  profile?: Profile;
}

/**
 * The system prompt of a chat: the base one, the answer instructions of attached `chatContext` modules (instructions
 * only, never data), then the chat's own instruction. The access layer adds its own part (what the chat sees).
 */
async function systemOf(
  thread: Pick<Thread, 'systemPrompt' | 'contextModules'>,
  profile?: Profile,
): Promise<ChatSystem> {
  const manifests = activeManifests(await loadModuleStates().catch(() => undefined));
  await loadAiSchemas(manifests);
  const parts = [BASE_SYSTEM];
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
      const target = await cloudRequest(thread, opts);
      if (!target.ok) return target;
      askedModel = target.askedModel;
      const response = await opts.provider!.complete({
        ...target.request,
        system,
        history: turns.slice(0, -1),
        user: last.content,
        tools: [],
      });
      answer = await bookCloud(thread, response, opts.provider!);
    }
  } catch (e) {
    return failureOf(e, thread, opts, askedModel);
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
  const entry = await profileEntry(profile);
  if ('ok' in entry) return entry;
  const fit = fitProfile(profile);
  const prompt = formatChatTurns(entry.template, system, turns, {
    prefix: fit.prefix,
    maxChars: fit.historyChars,
  });
  return generateLocal(entry, prompt, instructed, opts, samplingOf(profile));
}

/** A profile's base model, checked first (parameters in range, model installed): never another model. */
async function profileEntry(profile: Profile): Promise<LocalChatModel | ReplyFailure> {
  const bad = profileParamsError(profile);
  if (bad) return { ok: false, error: 'profile-params', detail: bad };
  const entry = baseModelOf(profile);
  const status = await getPlatform()
    .localModel.status()
    .catch(() => undefined);
  if (!entry || !status?.models.some((m) => m.file === entry.file)) {
    return { ok: false, error: 'profile-model-missing', model: entry?.label ?? profile.baseModel };
  }
  return entry;
}

/**
 * The planner's grammar-bound steps on `entry` (like `generateLocal` in `core/ai/local/lookupPlanner.ts`, but on the
 * chat's own model): greedy, in the model's own section, `undefined` on any trouble.
 */
function planOn(entry: LocalChatModel): LocalGenerate {
  return async (req, signal) => {
    if (signal?.aborted) return undefined;
    try {
      return await withLocalModel(
        entry.file,
        async () => {
          if (signal?.aborted) return undefined;
          const result = await getPlatform().localModel.generate(
            {
              prompt: formatChat(entry.template, req.system, req.user),
              grammar: req.grammar,
              maxTokens: req.maxTokens,
            },
            { signal },
          );
          return result.stop === 'done' ? result.text : undefined;
        },
        signal,
      );
    } catch {
      return undefined;
    }
  };
}

/** The turns of an access-layer request (its history, then the user turn). */
const turnsOf = (req: CompletionRequest): Turn[] => [
  ...(req.history ?? []).map((t) => ({ role: t.role, content: t.content })),
  { role: 'user', content: req.user },
];

/**
 * A local chat's engine for the access layer: the chat's own model (its profile's base model with prefix, history
 * budget and sampling, else `localModelOf`) answers and runs the plan steps.
 */
async function localEngineOf(
  thread: Stored<Thread>,
  { instructed, profile }: ChatSystem,
  opts: ReplyOptions,
): Promise<{ ok: true; engine: LocalEngine } | ReplyFailure> {
  if (profile) {
    const entry = await profileEntry(profile);
    if ('ok' in entry) return entry;
    const fit = fitProfile(profile);
    const sampling = samplingOf(profile);
    return {
      ok: true,
      engine: {
        generate: planOn(entry),
        label: entry.label,
        answer: (req) =>
          generateLocal(
            entry,
            formatChatTurns(entry.template, req.system, turnsOf(req), {
              prefix: fit.prefix,
              maxChars: fit.historyChars,
            }),
            instructed,
            opts,
            sampling,
          ),
      },
    };
  }
  const entry = await localModelOf(thread);
  if (!entry) return { ok: false, error: 'local-unavailable' };
  return {
    ok: true,
    engine: {
      generate: planOn(entry),
      label: entry.label,
      answer: (req) =>
        generateLocal(
          entry,
          formatChatTurns(entry.template, req.system, turnsOf(req)),
          instructed,
          opts,
        ),
    },
  };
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

/** An answer with neither text nor a proposal is an error (cut off, or unreadable). */
function emptyAnswer(answer: EngineAnswer, model: string | undefined): ReplyFailure {
  // Cut off before any answer text (e.g. thinking used the whole limit): say so, not "unreadable".
  return {
    ok: false,
    error: answer.truncated ? 'truncated' : 'invalid-response',
    ...(answer.stage === 'cloud' ? { model: model ?? answer.model } : {}),
  };
}

/** Stores an answer with its figures and books it on the chat (sums, automatic title). */
async function storeAnswer(
  thread: Stored<Thread>,
  stored: readonly Stored<Message>[],
  answer: EngineAnswer,
  inputChars: InputChars,
  extras: AccessExtras,
): Promise<Stored<Message>> {
  const { usage } = answer;
  // No figures from the provider: store "unknown", never 0 tokens (and no cost).
  const missing = !!usage.unreported;
  const cacheRead = usage.cacheReadTokens ?? 0;
  const cacheWrite = usage.cacheWriteTokens ?? 0;
  const message = await messageRepo.create({
    threadId: thread.id,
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
    inputChars,
    ...(answer.effort ? { effort: answer.effort } : {}),
    ...(answer.thinking ? { thinking: answer.thinking } : {}),
    ...(answer.truncated ? { truncated: true } : {}),
    ...extras,
  });
  const first = stored.find((m) => m.role === 'user');
  await threadRepo.update(thread.id, {
    ...sumsAfter(thread, answer),
    ...(thread.autoTitle && first ? { title: autoTitle(first.content) } : {}),
  });
  return message;
}

/** Stores an answer of the access layer (router or local), or the failure it ended in. */
async function storeAccess(
  thread: Stored<Thread>,
  setup: ChatSystem,
  stored: readonly Stored<Message>[],
  result: AccessAnswer | ReplyFailure,
  opts: ReplyOptions,
): Promise<ReplyResult> {
  if (!result.ok) return result;
  const { answer, extras } = result;
  const stopped = !!opts.signal?.aborted;
  const empty = !answer.text && !extras.proposal;
  // Nothing is stored, but the provider calls were made: they still count in the chat's sums (`bookSpent`).
  if ((stopped || empty) && answer.stage !== 'local') await bookSpent(thread, [answer]);
  if (stopped) return { ok: false, error: 'aborted' };
  if (empty) return emptyAnswer(answer, opts.model?.trim() || thread.model || undefined);
  const inputChars = inputCharsOf(setup.system, stored, result.turns, null, result.lookupChars);
  if (answer.stage === 'local') {
    // A rule proposal (a local chat's writing sentence) is booked like the palette's stage 0, a proposal of the
    // model's write step like any local answer (0 tokens: the grammar step reports none).
    const rules = answer.model === RULES_MODEL;
    await recordUsage({
      provider: rules ? 'rules' : 'local-model',
      model: answer.model,
      inputTokens: answer.usage.inputTokens,
      outputTokens: answer.usage.outputTokens,
      cacheHit: false,
      outcome: 'ok',
      stage: rules ? 'rule' : 'local',
    });
  }
  return { ok: true, message: await storeAnswer(thread, stored, answer, inputChars, extras) };
}

/**
 * Answers the last user message of the chat and stores the answer. A failure stores nothing, so
 * "try again" is the same call. The first user message gives an automatic title. A router chat looks data up
 * through the access layer (`access.ts`, every round with user data shown first via `opts.approve`); a local chat
 * (or one with a profile) takes the layer's local flow on its own model (one lookup, no preview).
 */
export async function generateReply(threadId: string, opts: ReplyOptions): Promise<ReplyResult> {
  // "KI abschalten": no model, no provider, no matter which engine the chat has.
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const thread = await threadRepo.get(threadId);
  if (!thread) return { ok: false, error: 'no-thread' };
  const setup = await setupOf(thread);
  if ('ok' in setup) return setup;
  const stored = await messagesOf(threadId);
  const engine = engineOf(thread);
  if (engine === 'router') {
    const result = await answerWithAccess(thread, setup.system, stored, opts);
    return storeAccess(thread, setup, stored, result, opts);
  }
  const local = await localEngineOf(thread, setup, opts);
  if (!local.ok) return local;
  const result = await answerLocalWithAccess(thread, setup.system, stored, local.engine, opts);
  return storeAccess(thread, setup, stored, result, opts);
}

/**
 * Finishes a round of lookups that waited for the person when its loop is gone (after a reload): `send` is their
 * „Senden“ / „Nicht senden“. Checked again first (same engine, modules still visible; see `resumeAnswer`); the
 * answer is stored like `generateReply`'s.
 */
export async function resumeReply(
  threadId: string,
  send: boolean,
  opts: ReplyOptions,
): Promise<ReplyResult> {
  if (!(await isAiOn())) return { ok: false, error: 'ai-off' };
  const thread = await threadRepo.get(threadId);
  if (!thread) return { ok: false, error: 'no-thread' };
  const setup = await setupOf(thread);
  if ('ok' in setup) return setup;
  const stored = await messagesOf(threadId);
  const result = await resumeAnswer(thread, setup.system, stored, engineOf(thread), send, opts);
  return storeAccess(thread, setup, stored, result, opts);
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
  // its attached data (only the marker): it was shown for that question, not for a summary. Answers built on app data
  // for another engine than the chat's keep their marker too.
  const target = engineOf(thread);
  const turns = toTurns(stored, null, target);
  const tail = stored.filter((m) => m.role === 'assistant').at(-1);
  const lastQuestion = stored.filter((m) => m.role === 'user').at(-1);
  if (tail && (!lastQuestion || byTime(lastQuestion, tail) < 0)) {
    turns.push({ role: 'assistant', content: assistantContent(tail, target) });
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
 * Stores a question and returns it. `context` / `contextEngine`: data attached as sent, as older questions carry it
 * (new questions take none: the access layer looks data up); absent `contextEngine` counts as `local`.
 */
export async function addQuestion(
  threadId: string,
  content: string,
  context?: string,
  contextEngine?: Thread['engine'],
): Promise<Stored<Message>> {
  // A new message: a round still waiting is not sent, an open proposal is cancelled.
  await settleOpen(threadId);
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
 * shown for the old question. A waiting round is not sent, an open proposal is cancelled.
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
  await settleOpen(threadId);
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
