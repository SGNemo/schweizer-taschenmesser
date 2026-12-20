/**
 * The chat's side of the app access layer (`core/ai/access`, concept `docs/features/ai-app-access.md`).
 *
 * - Router chats: `answerWithAccess` runs `askWithAccess` with the chat's visible set; every round with user data
 *   is shown first (`approve`, fail closed: absent = not sent) and waits as `pendingRound` on the question, so it
 *   survives a reload (`resumeAnswer`). Nothing a lookup returned is sent again with a later question.
 * - Local chats: `answerLocalWithAccess` runs the layer's two-step local flow (`local: true`) on the chat's own model:
 *   one lookup inside the visible set, no preview (nothing leaves the device).
 * - Proposals are stored with their state; nothing here writes to a module.
 */
import {
  DECLINED,
  askWithAccess,
  buildAccessPrompt,
  dataBlock,
  type WriteIntent,
} from '@/core/ai/access/loop';
import type { Lookup } from '@/core/ai/access/lookups';
import { buildUpfront } from '@/core/ai/access/upfront';
import {
  CLOUD_CONTEXT_CHARS,
  LOCAL_CONTEXT_CHARS,
  visibleSet,
  type VisibleSet,
} from '@/core/ai/access/visible';
import { buildUserMessage, writableModules } from '@/core/ai/prompt';
import type { LocalGenerate } from '@/core/ai/local/lookupPlanner';
import type { ChatTurn, CompletionRequest, CompletionResult } from '@/core/ai/providers/types';
import { aiModules } from '@/core/ai/scope';
import { cloudAllowed, loadAiWriteSettings } from '@/core/ai/write/settings';
import type { Stored } from '@/core/db/types';
import { loadModuleStates } from '@/core/modules/activation';
import { activeManifests } from '@/core/modules/contributions';
import { today } from '@/core/time/now';
import {
  bookCloud,
  cloudRequest,
  failureOf,
  sumAnswers,
  sumsAfter,
  type CloudOptions,
  type EngineAnswer,
  type ReplyFailure,
} from './cloud';
import { carriesData } from './lookupView';
import { byTime, toTurns } from './logic';
import { engineOf } from './profile';
import { messageRepo, threadRepo } from './repo';
import {
  ANSWER_LOOKUPS_MAX,
  LOOKUP_TEXT_MAX,
  LOOKUPS_MAX,
  type Message,
  type PendingRound,
  type StoredLookup,
  type Thread,
} from './schema';

/** Options of an answer that may look data up (router chats). */
export interface AccessReplyOptions extends CloudOptions {
  /**
   * Shown to the person before a round with user data goes to the provider; `true` = send. Absent = not sent (fail
   * closed: nothing leaves the device unseen).
   */
  approve?: (round: PendingRound) => Promise<boolean>;
  /** A round of lookups ended: live text of that round (the model's words before its calls) is not the answer. */
  onRound?: () => void;
}

/** What an answer built through the access layer stores besides its text. */
export interface AccessExtras {
  lookups?: StoredLookup[];
  dataEngine?: Thread['engine'];
  proposal?: Message['proposal'];
  invalidProposal?: boolean;
  capped?: 'rounds' | 'chars';
  declined?: boolean;
}

export interface AccessAnswer {
  ok: true;
  answer: EngineAnswer;
  extras: AccessExtras;
  /** Turns of the stored chat that went along (for `inputChars`). */
  turns: ChatTurn[];
  /** Result characters of the lookups that were sent. */
  lookupChars: number;
}

/**
 * Whether a round must be shown before it is sent: `false` only when no lookup in it carries user data (help, a
 * link, a schema, failures). Pure.
 */
export function needsPreview(lookups: readonly { tool: string; failed?: boolean }[]): boolean {
  return lookups.some(carriesData);
}

/**
 * The assistant turn that stands for a round of tool calls. The same text as `roundTurn` in `core/ai/access/loop.ts`
 * (not exported there): duplicated so a round can be finished after a reload. Keep both in step.
 */
export function roundTurnOf(result: Pick<CompletionResult, 'text' | 'toolCalls'>): string {
  const named = result.toolCalls.map(
    (c) => `${c.name} ${JSON.stringify(c.input ?? {}).slice(0, 300)}`,
  );
  return [result.text.trim(), `Nachschlagen: ${named.join('; ')}`].filter(Boolean).join('\n');
}

/** Lookups as stored (capped like the schema). */
function stored(lookups: readonly Lookup[], round: number, sent: boolean): StoredLookup[] {
  return lookups.slice(0, LOOKUPS_MAX).map((l) => ({
    round,
    tool: l.tool,
    modules: [...l.modules],
    text: l.text.slice(0, LOOKUP_TEXT_MAX),
    ...(l.more !== undefined ? { more: l.more } : {}),
    ...(l.link ? { link: l.link } : {}),
    ...(l.failed ? { failed: true } : {}),
    sent,
  }));
}

/** Stored lookups in the layer's shape for `dataBlock` (`failed` is `true` or absent there). */
const failedAsLayer = (lookups: readonly StoredLookup[]) =>
  lookups.map((l) => ({ ...l, failed: l.failed ? (true as const) : undefined }));

/** Characters of the sent lookups that carry data. */
const sentChars = (lookups: readonly StoredLookup[]) =>
  lookups.filter((l) => l.sent).reduce((n, l) => n + l.text.length, 0);

/** A proposal as stored on its answer: the validated intent as JSON, nothing resolved or written. */
const storedProposal = (intent: WriteIntent): NonNullable<Message['proposal']> => ({
  intent: JSON.parse(JSON.stringify(intent)) as unknown,
  state: 'open',
});

/** Model name of an answer the rule parser made (a local chat's writing sentence): no model ran. */
export const RULES_MODEL = 'rules';

/** The answer that carries a rule proposal: no text, no tokens. */
const RULES_ANSWER: EngineAnswer = {
  text: '',
  usage: { inputTokens: 0, outputTokens: 0 },
  model: RULES_MODEL,
  stage: 'local',
  truncated: false,
};

/** The answer was built on data that went to `engine`. */
const dataEngineOf = (lookups: readonly StoredLookup[], engine: Thread['engine']) =>
  lookups.some((l) => l.sent && carriesData(l)) ? { dataEngine: engine } : {};

/** The chat's visible set now (active modules ∩ `contextModules`, never the vault). */
async function visibleOf(thread: Pick<Thread, 'contextModules'>): Promise<VisibleSet> {
  const states = await loadModuleStates().catch(() => undefined);
  return visibleSet(activeManifests(states), thread.contextModules);
}

/** A waiting lookup may still go: every module it read is still in the chat's visible set. */
const stillIn =
  (set: VisibleSet) =>
  (l: Pick<StoredLookup, 'modules'>): boolean =>
    l.modules.every((id) => set.ids.includes(id));

/**
 * A round the person chose to send, checked again on the chat as it is now (the rule of `resumeAnswer`): the engine
 * is still the router and every lookup with data still reads only visible modules. Else nothing is sent.
 */
async function sendableNow(threadId: string, lookups: readonly StoredLookup[]): Promise<boolean> {
  const fresh = await threadRepo.get(threadId);
  if (!fresh || engineOf(fresh) !== 'router') return false;
  const still = stillIn(await visibleOf(fresh));
  return lookups.filter(carriesData).every(still);
}

/**
 * Provider calls of a loop that ended without a stored answer (failure, stop, empty): their tokens and cost still
 * count in the chat's sums, as they do in the statistics (`bookCloud`).
 */
export async function bookSpent(
  thread: Stored<Thread>,
  answers: readonly EngineAnswer[],
): Promise<void> {
  if (answers.length === 0) return;
  const fresh = (await threadRepo.get(thread.id)) ?? thread;
  await threadRepo.update(thread.id, sumsAfter(fresh, sumAnswers(answers, answers.at(-1)!.text)));
}

/** Writing through this provider: AI writing on and the cloud allowed for it. */
async function writeOf(): Promise<{ write: boolean; writeOff: readonly string[] }> {
  const settings = await loadAiWriteSettings();
  return {
    write: settings.enabled && cloudAllowed(settings, false),
    writeOff: settings.modulesOff,
  };
}

/** The last question (the one a request answers). */
const lastQuestionOf = (messages: readonly Stored<Message>[]) =>
  [...messages]
    .sort(byTime)
    .filter((m) => m.role === 'user')
    .at(-1);

/** `false` once the signal fires; `done` removes the listener when the other side wins. */
function untilAborted(
  signal: AbortSignal | undefined,
): { promise: Promise<false>; done: () => void } | undefined {
  if (!signal) return undefined;
  let done = () => {};
  const promise = new Promise<false>((resolve) => {
    if (signal.aborted) return resolve(false);
    const onAbort = () => resolve(false);
    signal.addEventListener('abort', onAbort, { once: true });
    done = () => signal.removeEventListener('abort', onAbort);
  });
  return { promise, done };
}

/**
 * A router answer through the access layer: no attached data is sent; the model looks data up in the chat's visible
 * modules, each round with user data is shown first. Every provider call is booked; nothing is stored in the chat
 * but the question's `pendingRound` while a preview waits.
 */
export async function answerWithAccess(
  thread: Stored<Thread>,
  system: string,
  messages: readonly Stored<Message>[],
  opts: AccessReplyOptions,
): Promise<AccessAnswer | ReplyFailure> {
  const question = lastQuestionOf(messages);
  if (!question) return { ok: false, error: 'no-engine', detail: 'no question' };
  const target = await cloudRequest(thread, opts);
  if (!target.ok) return target;
  const provider = opts.provider!;
  // No question carries attached data here (the layer looks it up); answers are checked against the router.
  const turns = toTurns(messages, null, 'router');
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'user')
    return { ok: false, error: 'no-engine', detail: 'no question' };
  const set = await visibleOf(thread);
  const { write, writeOff } = await writeOf();

  const answers: EngineAnswer[] = [];
  const lookups: StoredLookup[] = [];
  // Rounds already sent, for a later round's `pendingRound` (finished after a reload, they go along again).
  const earlier: NonNullable<PendingRound['earlier']> = [];
  let latest: CompletionResult | undefined;
  let round = 0;
  try {
    const output = await askWithAccess({
      question: last.content,
      history: turns.slice(0, -1),
      set,
      today: today(),
      system,
      options: thread.contextOptions,
      budget: CLOUD_CONTEXT_CHARS,
      write,
      writeOff,
      request: target.request,
      complete: async (req) => {
        // After the first response the chat is pinned: later calls of this question go to the same provider.
        const pin = thread.providerId
          ? { providerId: thread.providerId, ref: thread.providerRef }
          : req.pin;
        const response = await provider.complete({ ...req, pin });
        answers.push(await bookCloud(thread, response, provider));
        latest = response;
        if (req.tools && req.tools.length > 0 && response.toolCalls.length > 0) opts.onRound?.();
        return response;
      },
      approve: async (results) => {
        round += 1;
        // More than a card can hold: part of it would go unseen, so nothing goes (fail closed).
        if (results.length > LOOKUPS_MAX) {
          lookups.push(...stored(results, round, false));
          return false;
        }
        const turn = roundTurnOf(latest ?? { text: '', toolCalls: [] });
        if (!needsPreview(results)) {
          lookups.push(...stored(results, round, true));
          earlier.push({ turn, lookups: stored(results, round, true) });
          return true;
        }
        if (!opts.approve) {
          lookups.push(...stored(results, round, false));
          return false;
        }
        const pending: PendingRound = {
          engine: 'router',
          turn,
          lookups: stored(results, round, false),
          round,
          ...(earlier.length > 0 ? { earlier: [...earlier] } : {}),
        };
        // Before the person decides: stored on the question, so a reload still shows it (and never sends it).
        await messageRepo.update(question.id, { pendingRound: pending });
        let send: boolean;
        const aborted = untilAborted(opts.signal);
        try {
          const answer = await (aborted
            ? Promise.race([opts.approve(pending), aborted.promise])
            : opts.approve(pending));
          // A stop while the preview was open is „Nicht senden“; the chat may have changed while it was open.
          send =
            answer === true &&
            !opts.signal?.aborted &&
            (await sendableNow(thread.id, pending.lookups));
        } finally {
          aborted?.done();
          await messageRepo.update(question.id, { pendingRound: undefined });
        }
        lookups.push(...stored(results, round, send));
        if (send) earlier.push({ turn, lookups: stored(results, round, true) });
        return send;
      },
    });
    if (answers.length === 0) return { ok: false, error: 'no-engine', detail: 'no answer' };
    const answer = sumAnswers(answers, output.text);
    const capped = lookups.slice(0, ANSWER_LOOKUPS_MAX);
    return {
      ok: true,
      answer,
      turns,
      lookupChars: sentChars(capped),
      extras: {
        ...(capped.length > 0 ? { lookups: capped } : {}),
        ...dataEngineOf(capped, 'router'),
        ...(output.proposal ? { proposal: storedProposal(output.proposal) } : {}),
        ...(output.invalidProposal ? { invalidProposal: true } : {}),
        ...(output.capped ? { capped: output.capped } : {}),
        ...(output.declined ? { declined: true } : {}),
      },
    };
  } catch (e) {
    // The failure is what the person must see: a booking that fails too must not replace it.
    await bookSpent(thread, answers).catch(() => undefined);
    return failureOf(e, thread, opts, target.askedModel);
  }
}

/**
 * Finishes a round that waited for the person when its loop is gone (a reload): checked again first. The engine
 * must still be the one the preview was for (else nothing is sent and the round is dropped), and a lookup goes only
 * while all its modules are still visible; with none left, or `send: false`, the model gets `declined`. One
 * provider call without tools.
 */
export async function resumeAnswer(
  thread: Stored<Thread>,
  system: string,
  messages: readonly Stored<Message>[],
  engine: Thread['engine'],
  send: boolean,
  opts: AccessReplyOptions,
): Promise<AccessAnswer | ReplyFailure> {
  const question = lastQuestionOf(messages);
  const pending = question?.pendingRound;
  if (!question || !pending) return { ok: false, error: 'no-engine', detail: 'no pending round' };
  if (pending.engine !== engine || engine !== 'router') {
    await messageRepo.update(question.id, { pendingRound: undefined });
    return { ok: false, error: 'no-engine', detail: 'engine-changed' };
  }
  const target = await cloudRequest(thread, opts);
  if (!target.ok) return target;
  const provider = opts.provider!;
  const set = await visibleOf(thread);
  const still = stillIn(set);
  const kept = pending.lookups.filter(still);
  const go = send && kept.some(carriesData);
  const { write, writeOff } = await writeOf();
  const writable = write ? aiModules(writableModules(set.query, writeOff)) : [];
  const upfront = buildUpfront(set, { writable });
  const fullSystem = [
    system.trim(),
    buildAccessPrompt(set, upfront, { write: writable.length > 0 }),
  ]
    .filter(Boolean)
    .join('\n\n');
  const turns = toTurns(messages, null, 'router');
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'user')
    return { ok: false, error: 'no-engine', detail: 'no question' };
  // The rounds sent before this one go along again (same question, same engine), without what is no longer visible;
  // a round with nothing left goes as `declined`.
  const before = (pending.earlier ?? []).map((e) => ({
    turn: e.turn,
    kept: e.lookups.filter(still),
  }));
  const history: ChatTurn[] = [
    ...turns.slice(0, -1),
    { role: 'user', content: buildUserMessage(last.content, today()) },
    ...before.flatMap((e): ChatTurn[] => [
      { role: 'assistant', content: e.turn },
      {
        role: 'user',
        content: e.kept.length > 0 ? dataBlock(failedAsLayer(e.kept), false) : DECLINED,
      },
    ]),
    { role: 'assistant', content: pending.turn },
  ];
  const current = pending.lookups.map((l) => ({ ...l, sent: go && kept.includes(l) }));
  // Every earlier lookup stays on the card (`sent`: it went out in its round); only the kept ones went again now.
  const lookups = [...(pending.earlier ?? []).flatMap((e) => e.lookups), ...current].slice(
    0,
    ANSWER_LOOKUPS_MAX,
  );
  const resent = [...before.flatMap((e) => e.kept), ...current];
  // Cleared before the call on purpose: a failed call means a fresh lookup and a new preview on retry.
  await messageRepo.update(question.id, { pendingRound: undefined });
  try {
    const response = await provider.complete({
      ...target.request,
      system: fullSystem,
      history,
      user: go ? dataBlock(failedAsLayer(kept), true) : DECLINED,
      tools: [],
    });
    const answer = await bookCloud(thread, response, provider);
    return {
      ok: true,
      answer,
      turns,
      lookupChars: sentChars(resent),
      extras: {
        lookups,
        ...dataEngineOf(lookups, 'router'),
        ...(go ? {} : { declined: true }),
      },
    };
  } catch (e) {
    return failureOf(e, thread, opts, target.askedModel);
  }
}

/** A new or edited question: a waiting round is not sent and an open proposal is cancelled. */
export async function settleOpen(threadId: string): Promise<void> {
  const rows = await messageRepo.table.where('threadId').equals(threadId).toArray();
  for (const m of rows) {
    if (m.deletedAt) continue;
    if (m.pendingRound) await messageRepo.update(m.id, { pendingRound: undefined });
    if (m.proposal?.state === 'open') {
      await messageRepo.update(m.id, { proposal: { ...m.proposal, state: 'cancelled' } });
    }
  }
}

/** What the person did with a proposal's card (`confirmed`: operations written). */
export async function setProposalState(
  messageId: string,
  state: 'confirmed' | 'cancelled',
  confirmed?: number,
): Promise<void> {
  const m = await messageRepo.get(messageId);
  if (!m?.proposal) return;
  await messageRepo.update(messageId, {
    proposal: {
      intent: m.proposal.intent,
      state,
      ...(state === 'confirmed' && confirmed !== undefined ? { confirmed } : {}),
    },
  });
}

/** A local chat's engine: its answer step and the plan's grammar-bound steps, both on the chat's own model. */
export interface LocalEngine {
  /** One answer of the chat's model to the request's system, history and user turn (streams via the reply options). */
  answer: (req: CompletionRequest) => Promise<{ ok: true; answer: EngineAnswer } | ReplyFailure>;
  /** The planner's steps (`pick`, `call`) and the write step on the same model, so a question never swaps models. */
  generate: LocalGenerate;
  /** The model's name as answers carry it (`EngineAnswer.model`); a proposal of the write step is booked on it. */
  label: string;
}

/** A failed local answer step, carried out of the loop. */
class LocalFailure extends Error {
  constructor(readonly failure: ReplyFailure) {
    super(failure.error);
  }
}

/**
 * A local answer through the access layer's two-step flow (`local: true`): at most one lookup inside the chat's
 * visible set, run on the device and sent to the local model without a preview (nothing leaves the device). The
 * lookup is stored on the answer (`sent: true`); an answer built on data is tagged `dataEngine: 'local'`, so it never
 * goes to the router with a later question (`toTurns`). A stop reaches the plan steps through `request.signal`.
 */
export async function answerLocalWithAccess(
  thread: Stored<Thread>,
  system: string,
  messages: readonly Stored<Message>[],
  engine: LocalEngine,
  opts: AccessReplyOptions,
): Promise<AccessAnswer | ReplyFailure> {
  // No question carries attached data (the layer looks it up); answers built for the router keep their marker.
  const turns = toTurns(messages, null, 'local');
  const last = turns[turns.length - 1];
  if (!last || last.role !== 'user')
    return { ok: false, error: 'no-engine', detail: 'no question' };
  const set = await visibleOf(thread);
  // On the device the cloud switch does not apply: AI writing on is enough (as `writeAllowedNow` for a local card).
  const settings = await loadAiWriteSettings();
  const answers: EngineAnswer[] = [];
  const lookups: StoredLookup[] = [];
  try {
    const output = await askWithAccess({
      question: last.content,
      history: turns.slice(0, -1),
      set,
      today: today(),
      system,
      options: thread.contextOptions,
      budget: LOCAL_CONTEXT_CHARS,
      local: true,
      write: settings.enabled,
      writeOff: settings.modulesOff,
      localGenerate: engine.generate,
      ...(opts.signal ? { request: { signal: opts.signal } } : {}),
      complete: async (req) => {
        const result = await engine.answer(req);
        if (!result.ok) throw new LocalFailure(result);
        answers.push(result.answer);
        return {
          text: result.answer.text,
          toolCalls: [],
          usage: result.answer.usage,
          model: result.answer.model,
        };
      },
      // On the device: no preview, the lookup goes to the local model at once.
      approve: async (results) => {
        lookups.push(...stored(results, 1, true));
        return true;
      },
    });
    // A writing sentence the rules read (0 tokens) or the model's write step read: the proposal alone, no text.
    if (output.proposal && answers.length === 0) {
      return {
        ok: true,
        answer:
          output.proposalBy === 'model' ? { ...RULES_ANSWER, model: engine.label } : RULES_ANSWER,
        turns,
        lookupChars: 0,
        extras: { proposal: storedProposal(output.proposal) },
      };
    }
    if (answers.length === 0) return { ok: false, error: 'no-engine', detail: 'no answer' };
    const capped = lookups.slice(0, ANSWER_LOOKUPS_MAX);
    return {
      ok: true,
      answer: sumAnswers(answers, output.text),
      turns,
      lookupChars: sentChars(capped),
      extras: {
        ...(capped.length > 0 ? { lookups: capped } : {}),
        ...dataEngineOf(capped, 'local'),
      },
    };
  } catch (e) {
    if (e instanceof LocalFailure) return e.failure;
    return failureOf(e, thread, opts, undefined);
  }
}
