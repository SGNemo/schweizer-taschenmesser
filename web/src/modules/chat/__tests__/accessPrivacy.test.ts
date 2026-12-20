// @vitest-environment jsdom
/**
 * Privacy contract of the chat on the access layer: a local result (a local lookup, or data an older question took
 * along) and the answer built on it never reach an API provider unseen; a local chat runs one lookup inside its
 * visible set on its own model and calls no provider; a router round with user data goes out only after `approve` said yes
 * (absent = no); a waiting round is checked again after a reload; a new question settles what is still open; a
 * proposal is only stored. Real loop, real lookups, a scripted provider that records every request.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { DECLINED, MAX_ROUNDS } from '@/core/ai/access/loop';
import type { AiProvider, CompletionRequest, CompletionResult } from '@/core/ai/providers/types';
import { clearAll, seed, useFixedClock } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { loadChatContext } from '@/core/modules/chatContext';
import type { LocalGenerateRequest } from '@/core/platform/localModel';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import { now, setNow } from '@/core/time/now';
import {
  addQuestion,
  generateReply,
  messagesOf,
  needsPreview,
  resumeReply,
  setProposalState,
  summarizeToNewChat,
  type PendingRound,
} from '../engine';
import { ANSWER_NOT_REPEATED, CONTEXT_NOT_REPEATED, toTurns } from '../logic';
import { messageRepo, threadRepo } from '../repo';
import { ANSWER_LOOKUPS_MAX, LOOKUPS_MAX, type Thread } from '../schema';

/** Seeded todo titles (`core/ai/testing.ts`): user data that must not leave unseen. */
const TODO_DATA = ['Geheimfirma', 'Milch kaufen'];
const TASKS = { name: 'run_query', input: { module: 'todos', collection: 'task' } };

const base: Thread = {
  title: 'Chat',
  autoTitle: true,
  pinned: false,
  archived: false,
  engine: 'router',
  contextModules: ['todos'],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
  providerId: 'p1',
};

type Step = Partial<Pick<CompletionResult, 'text' | 'toolCalls'>>;

/** A provider that answers `steps` in order (then plain text) and logs every request in `log`. */
function scripted(steps: Step[], log: string[] = []) {
  const requests: CompletionRequest[] = [];
  const bodies: string[] = [];
  let i = 0;
  const provider: AiProvider = {
    id: 'router',
    model: 'm',
    async complete(req) {
      requests.push(req);
      const body = JSON.stringify({ ...req, signal: undefined, onToken: undefined });
      bodies.push(body);
      log.push(`request:${body}`);
      const step = steps[i++] ?? { text: 'Fertig.' };
      return {
        toolCalls: step.toolCalls ?? [],
        text: step.text ?? '',
        usage: { inputTokens: 10, outputTokens: 5 },
        model: 'm',
        providerId: 'p1',
        costUsd: 0.001,
      };
    },
  };
  return { provider, requests, bodies, log };
}

let clock = 0;
beforeEach(async () => {
  useFixedClock();
  clock = now();
  // Distinct times: the order of the turns is by time.
  setNow(() => (clock += 1000));
  await clearAll();
  await seed();
  for (const name of ['chat_thread', 'chat_message']) await db.table(name).clear();
  localStorage.clear();
  for (const id of ['todos', 'calendar']) await enableModule(getManifest(id)!);
});
afterEach(() => {
  setPlatform(undefined);
  setNow();
});

/**
 * The chat's local model (fake platform): a grammar-bound step answers `plan(request)` (default: `none`), the answer
 * step `answer`. Every request is in `requests`.
 */
function localModel(
  answer: string,
  plan: (r: LocalGenerateRequest) => string = () => JSON.stringify({ tool: 'none' }),
) {
  const entry = LOCAL_MODELS[0]!;
  const fake = createFakeLocalModel({
    models: [{ file: entry.file, bytes: entry.bytes }],
    answer: (r) => (r.grammar ? plan(r) : answer),
  });
  setPlatform({ ...createWebPlatform(), localModel: fake });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
  return fake;
}

/** The call step's answer: all open tasks of the one visible query module. */
const TASK_CALL = JSON.stringify({ tool: 'run_query', input: { collection: 'task' } });

describe('a local result does not reach an API provider unseen', () => {
  it('(a) a local answer built on a lookup stays behind the marker; the lookup text reaches no router request', async () => {
    const fake = localModel('LOKALE-ANTWORT', () => TASK_CALL);
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Was ist offen?');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    const local = (await messagesOf(thread.id)).at(-1)!;
    expect(local.dataEngine).toBe('local');
    expect(local.lookups?.[0]).toMatchObject({ tool: 'run_query', modules: ['todos'], sent: true });
    expect(local.lookups?.[0]?.text).toContain('Milch kaufen');
    // The result went to the local model (quoted in the answer request), on the device.
    expect(fake.requests.at(-1)!.prompt).toContain('Milch kaufen');

    await threadRepo.update(thread.id, { engine: 'router' });
    await addQuestion(thread.id, 'Und morgen?');
    const p = scripted([{ text: 'Cloud-Antwort' }]);
    expect((await generateReply(thread.id, { provider: p.provider })).ok).toBe(true);
    expect(p.bodies).toHaveLength(1);
    for (const secret of ['LOKALE-ANTWORT', ...TODO_DATA])
      expect(p.bodies[0], secret).not.toContain(secret);
    expect(p.bodies[0]).toContain(ANSWER_NOT_REPEATED);

    // „Neuer Chat mit Zusammenfassung“ keeps the marker too.
    const s = scripted([{ text: 'Zusammenfassung' }]);
    await summarizeToNewChat(thread.id, { provider: s.provider });
    expect(s.bodies).toHaveLength(1);
    for (const secret of ['LOKALE-ANTWORT', ...TODO_DATA])
      expect(s.bodies[0], secret).not.toContain(secret);
    expect(s.bodies[0]).toContain(ANSWER_NOT_REPEATED);
  });

  it('(a) data an older question took along and the local answer on it stay behind the markers', async () => {
    const thread = await threadRepo.create({ ...base, engine: 'router' });
    await addQuestion(thread.id, 'Was ist offen?', 'GEHEIM-KONTEXT Geheimfirma', 'local');
    await messageRepo.create({
      threadId: thread.id,
      role: 'assistant',
      content: 'LOKALE-ANTWORT',
      dataEngine: 'local',
    });
    await addQuestion(thread.id, 'Und morgen?');
    const p = scripted([{ text: 'Cloud-Antwort' }]);
    expect((await generateReply(thread.id, { provider: p.provider })).ok).toBe(true);
    for (const secret of ['GEHEIM-KONTEXT', 'LOKALE-ANTWORT', 'Geheimfirma'])
      expect(p.bodies[0], secret).not.toContain(secret);
    expect(p.bodies[0]).toContain(CONTEXT_NOT_REPEATED);
    expect(p.bodies[0]).toContain(ANSWER_NOT_REPEATED);
  });

  it('(b) a local chat runs exactly one lookup inside its visible set, stores it and calls no provider', async () => {
    const fake = localModel('Zwei offen.', () => TASK_CALL);
    await useLocalModel.getState().refresh();
    // Calendar is active but not visible in this chat.
    const thread = await threadRepo.create({ ...base, engine: 'local', contextModules: ['todos'] });
    await addQuestion(thread.id, 'Was ist offen?');
    const p = scripted([{ text: 'nie' }]);
    const approve = vi.fn(() => Promise.resolve(true));
    const res = await generateReply(thread.id, { provider: p.provider, approve });
    expect(res.ok).toBe(true);
    expect(p.requests).toHaveLength(0);
    // No preview on the device.
    expect(approve).not.toHaveBeenCalled();
    // One module visible: no pick step, one call step (its grammar spells todos only), then the answer.
    expect(fake.requests.map((r) => !!r.grammar)).toEqual([true, false]);
    expect(fake.requests[0]!.grammar).not.toContain('calendar');
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.content).toBe('Zwei offen.');
    expect(answer.stage).toBe('local');
    expect(answer.lookups).toHaveLength(1);
    expect(answer.lookups![0]).toMatchObject({
      round: 1,
      tool: 'run_query',
      modules: ['todos'],
      sent: true,
    });
    expect(answer.dataEngine).toBe('local');
  });

  it('(c) nothing visible: no plan step, no lookup, the answer still comes', async () => {
    const fake = localModel('Hallo.');
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local', contextModules: [] });
    await addQuestion(thread.id, 'Was ist offen?');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]!.grammar).toBeUndefined();
    expect(fake.requests[0]!.prompt).toContain('no module of the app is visible in this chat');
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.content).toBe('Hallo.');
    expect(answer.lookups).toBeUndefined();
    expect(answer.dataEngine).toBeUndefined();
  });

  it('a stop reaches the plan steps: nothing is stored', async () => {
    localModel('nie', () => TASK_CALL);
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Was ist offen?');
    const stop = new AbortController();
    stop.abort();
    const res = await generateReply(thread.id, { signal: stop.signal });
    expect(res.ok).toBe(false);
    expect((await messagesOf(thread.id)).filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('(a) toTurns: an answer built on data for another engine is the marker, also for a summary', () => {
    const at = 1;
    const messages = [
      { id: 'q', threadId: 't', role: 'user', content: 'Frage', createdAt: at },
      {
        id: 'a',
        threadId: 't',
        role: 'assistant',
        content: 'LOKAL',
        dataEngine: 'local',
        createdAt: at + 1,
      },
      { id: 'q2', threadId: 't', role: 'user', content: 'Weiter', createdAt: at + 2 },
    ] as unknown as Parameters<typeof toTurns>[0];
    expect(toTurns(messages, 'router')[1]!.content).toBe(ANSWER_NOT_REPEATED);
    expect(toTurns(messages, 'local')[1]!.content).toBe('LOKAL');
    expect(toTurns(messages, null, 'router')[1]!.content).toBe(ANSWER_NOT_REPEATED);
    expect(toTurns(messages, null)[1]!.content).toBe(ANSWER_NOT_REPEATED);
  });

  it('(b) approve says no: no request ever carries the result, the model gets declined', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was ist offen?');
    const p = scripted([{ toolCalls: [TASKS] }, { text: 'Ohne Daten.' }]);
    const res = await generateReply(thread.id, {
      provider: p.provider,
      approve: () => Promise.resolve(false),
    });
    expect(res.ok).toBe(true);
    for (const body of p.bodies)
      for (const secret of TODO_DATA) expect(body, secret).not.toContain(secret);
    expect(p.requests[1]!.user).toBe(DECLINED);
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.declined).toBe(true);
    expect(answer.dataEngine).toBeUndefined();
    expect(answer.lookups?.every((l) => !l.sent)).toBe(true);
    // Shown on the card, never sent: the result is stored for it.
    expect(answer.lookups?.[0]?.text).toContain('Milch kaufen');
  });

  it('(c) approve is asked before any request carries the result; the round waits on the question meanwhile', async () => {
    const log: string[] = [];
    const thread = await threadRepo.create(base);
    const question = await addQuestion(thread.id, 'Was ist offen?');
    const p = scripted(
      [{ toolCalls: [TASKS], text: 'Ich schaue nach.' }, { text: 'Zwei Aufgaben.' }],
      log,
    );
    let waiting: PendingRound | undefined;
    const res = await generateReply(thread.id, {
      provider: p.provider,
      approve: async (round) => {
        log.push('approve');
        waiting = (await messageRepo.get(question.id))?.pendingRound;
        expect(round.lookups.some((l) => l.text.includes('Milch kaufen'))).toBe(true);
        return true;
      },
    });
    expect(res.ok).toBe(true);
    const firstWithData = log.findIndex((e) => e.includes('Milch kaufen'));
    expect(firstWithData).toBeGreaterThan(log.indexOf('approve'));
    expect(log.indexOf('approve')).toBeGreaterThan(-1);
    expect(waiting?.engine).toBe('router');
    expect(waiting?.turn).toContain('Nachschlagen: run_query');
    expect((await messageRepo.get(question.id))?.pendingRound).toBeUndefined();
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.dataEngine).toBe('router');
    expect(answer.lookups?.[0]).toMatchObject({ round: 1, tool: 'run_query', sent: true });
    // Tokens of both calls are on the stored answer.
    expect(answer.tokensIn).toBe(20);

    // The result is not sent again with the next question.
    await addQuestion(thread.id, 'Und sonst?');
    const next = scripted([{ text: 'Nichts.' }]);
    await generateReply(thread.id, { provider: next.provider, approve: async () => true });
    for (const secret of TODO_DATA) expect(next.bodies[0], secret).not.toContain(secret);
  });

  it('(d) without approve a round with data is treated as declined', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was ist offen?');
    const p = scripted([{ toolCalls: [TASKS] }, { text: 'Ohne Daten.' }]);
    expect((await generateReply(thread.id, { provider: p.provider })).ok).toBe(true);
    for (const body of p.bodies)
      for (const secret of TODO_DATA) expect(body, secret).not.toContain(secret);
    expect(p.requests[1]!.user).toBe(DECLINED);
    expect((await messagesOf(thread.id)).at(-1)!.declined).toBe(true);
  });

  it('„Senden“ after the chat changed meanwhile (module hidden, engine switched): nothing is sent', async () => {
    for (const change of [{ contextModules: [] }, { engine: 'local' as const }]) {
      const thread = await threadRepo.create(base);
      await addQuestion(thread.id, 'Was ist offen?');
      const p = scripted([{ toolCalls: [TASKS] }, { text: 'Ohne Daten.' }]);
      const res = await generateReply(thread.id, {
        provider: p.provider,
        approve: async () => {
          await threadRepo.update(thread.id, change);
          return true;
        },
      });
      expect(res.ok).toBe(true);
      for (const body of p.bodies)
        for (const secret of TODO_DATA) expect(body, secret).not.toContain(secret);
      expect(p.requests[1]!.user).toBe(DECLINED);
      expect((await messagesOf(thread.id)).at(-1)!.lookups?.every((l) => !l.sent)).toBe(true);
    }
  });

  it('a round with more results than a card holds is not asked and not sent', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was ist offen?');
    const calls = Array.from({ length: LOOKUPS_MAX + 1 }, () => TASKS);
    const p = scripted([{ toolCalls: calls }, { text: 'Ohne Daten.' }]);
    let asked = false;
    const res = await generateReply(thread.id, {
      provider: p.provider,
      approve: async () => (asked = true),
    });
    expect(res.ok).toBe(true);
    expect(asked).toBe(false);
    for (const body of p.bodies)
      for (const secret of TODO_DATA) expect(body, secret).not.toContain(secret);
    expect(p.requests[1]!.user).toBe(DECLINED);
  });

  it('calls of a loop that fails or ends empty still count in the chat sums', async () => {
    const help = { toolCalls: [{ name: 'app_help', input: { topic: 'sync' } }] };
    // Fails on the second call: the first one is booked.
    const failing = await threadRepo.create(base);
    await addQuestion(failing.id, 'Wie geht Sync?');
    const p = scripted([help]);
    const complete = p.provider.complete.bind(p.provider);
    let n = 0;
    p.provider.complete = (req) => (++n === 2 ? Promise.reject(new Error('down')) : complete(req));
    expect((await generateReply(failing.id, { provider: p.provider })).ok).toBe(false);
    expect(await threadRepo.get(failing.id)).toMatchObject({
      tokensIn: 10,
      tokensOut: 5,
      costUsd: 0.001,
    });
    // Ends with an empty answer: both calls are booked, nothing is stored.
    const empty = await threadRepo.create(base);
    await addQuestion(empty.id, 'Wie geht Sync?');
    const q = scripted([help, { text: '' }]);
    expect((await generateReply(empty.id, { provider: q.provider })).ok).toBe(false);
    expect(await threadRepo.get(empty.id)).toMatchObject({ tokensIn: 20, tokensOut: 10 });
    expect((await messagesOf(empty.id)).filter((m) => m.role === 'assistant')).toHaveLength(0);
  });

  it('a booking that fails after a failed call does not replace the failure', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Wie geht Sync?');
    const p = scripted([{ toolCalls: [{ name: 'app_help', input: { topic: 'sync' } }] }]);
    const complete = p.provider.complete.bind(p.provider);
    let n = 0;
    p.provider.complete = (req) => {
      if (++n < 2) return complete(req);
      // From here on every write of the chat's sums fails.
      vi.spyOn(threadRepo, 'update').mockRejectedValue(new Error('disk'));
      return Promise.reject(new Error('down'));
    };
    const res = await generateReply(thread.id, { provider: p.provider });
    vi.restoreAllMocks();
    expect(res.ok).toBe(false);
  });

  it('two rounds store up to the cap of each round, not of the answer', async () => {
    expect(ANSWER_LOOKUPS_MAX).toBe(LOOKUPS_MAX * MAX_ROUNDS);
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was ist offen?');
    // Unknown tools fail without using the character budget, so a full round leaves room for a second one.
    const unknown = { name: 'nope', input: {} };
    const p = scripted([
      { toolCalls: Array.from({ length: LOOKUPS_MAX }, () => unknown) },
      { toolCalls: [TASKS] },
      { text: 'Fertig.' },
    ]);
    expect(
      (await generateReply(thread.id, { provider: p.provider, approve: async () => true })).ok,
    ).toBe(true);
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.lookups).toHaveLength(LOOKUPS_MAX + 1);
    expect(answer.lookups?.at(-1)).toMatchObject({ round: 2, tool: 'run_query', sent: true });
  });

  it('a second round waits with the first round it follows (for a reload)', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const question = await addQuestion(thread.id, 'Was steht an?');
    const agenda = { name: 'show_agenda', input: { from: '2026-01-01', to: '2026-12-31' } };
    const p = scripted([{ toolCalls: [TASKS], text: 'Erst Aufgaben.' }, { toolCalls: [agenda] }]);
    const waiting: PendingRound[] = [];
    await generateReply(thread.id, {
      provider: p.provider,
      approve: async () => {
        waiting.push((await messageRepo.get(question.id))!.pendingRound!);
        return waiting.length === 1;
      },
    });
    expect(waiting[0]?.earlier).toBeUndefined();
    expect(waiting[1]?.round).toBe(2);
    expect(waiting[1]?.earlier).toHaveLength(1);
    expect(waiting[1]?.earlier?.[0]?.turn).toContain('Nachschlagen: run_query');
    expect(waiting[1]?.earlier?.[0]?.lookups[0]).toMatchObject({ round: 1, sent: true });
    expect(waiting[1]?.earlier?.[0]?.lookups[0]?.text).toContain('Milch kaufen');
  });

  it('a round without user data (help, a link) goes on without asking', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Wie geht Sync?');
    const p = scripted([
      { toolCalls: [{ name: 'app_help', input: { topic: 'sync' } }] },
      { text: 'So.' },
    ]);
    let asked = false;
    await generateReply(thread.id, {
      provider: p.provider,
      approve: async () => (asked = true),
    });
    expect(asked).toBe(false);
    expect(p.requests[1]!.user).not.toBe(DECLINED);
    expect((await messagesOf(thread.id)).at(-1)!.dataEngine).toBeUndefined();
  });
});

describe('needsPreview', () => {
  it('help, links, schemas and failures alone need none; any data lookup does', () => {
    expect(
      needsPreview([
        { tool: 'app_help' },
        { tool: 'open' },
        { tool: 'describe_module' },
        { tool: 'run_query', failed: true },
      ]),
    ).toBe(false);
    expect(needsPreview([])).toBe(false);
    for (const tool of ['run_query', 'show_agenda', 'run_computed', 'search', 'module_context'])
      expect(needsPreview([{ tool: 'app_help' }, { tool }]), tool).toBe(true);
  });
});

describe('resumeReply (a round that waited across a reload)', () => {
  const pending = (engine: Thread['engine']): PendingRound => ({
    engine,
    turn: 'Nachschlagen: run_query {}; show_agenda {}',
    round: 1,
    lookups: [
      { round: 1, tool: 'run_query', modules: ['todos'], text: 'TODO-DATEN', sent: false },
      { round: 1, tool: 'show_agenda', modules: ['calendar'], text: 'KALENDER-DATEN', sent: false },
    ],
  });

  it('a module switched off meanwhile: its lookup is not sent, the rest is', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const q = await addQuestion(thread.id, 'Was steht an?');
    await messageRepo.update(q.id, { pendingRound: pending('router') });
    await threadRepo.update(thread.id, { contextModules: ['calendar'] });
    const p = scripted([{ text: 'Morgen ist frei.' }]);
    expect((await resumeReply(thread.id, true, { provider: p.provider })).ok).toBe(true);
    expect(p.bodies).toHaveLength(1);
    expect(p.bodies[0]).toContain('KALENDER-DATEN');
    expect(p.bodies[0]).not.toContain('TODO-DATEN');
    expect(p.requests[0]!.tools).toEqual([]);
    expect((await messageRepo.get(q.id))?.pendingRound).toBeUndefined();
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.lookups?.map((l) => [l.tool, l.sent])).toEqual([
      ['run_query', false],
      ['show_agenda', true],
    ]);
    expect(answer.dataEngine).toBe('router');
  });

  it('every module switched off, or „Nicht senden“: the model gets declined', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const q = await addQuestion(thread.id, 'Was steht an?');
    await messageRepo.update(q.id, { pendingRound: pending('router') });
    await threadRepo.update(thread.id, { contextModules: [] });
    const p = scripted([{ text: 'Ohne Daten.' }]);
    expect((await resumeReply(thread.id, true, { provider: p.provider })).ok).toBe(true);
    expect(p.requests[0]!.user).toBe(DECLINED);
    expect(p.bodies[0]).not.toContain('DATEN');
    expect((await messagesOf(thread.id)).at(-1)!.declined).toBe(true);
  });

  /** Round 2 waiting, round 1 (todos) already sent. */
  const second = (): PendingRound => ({
    engine: 'router',
    turn: 'Nachschlagen: show_agenda {}',
    round: 2,
    lookups: [
      { round: 2, tool: 'show_agenda', modules: ['calendar'], text: 'KALENDER-DATEN', sent: false },
    ],
    earlier: [
      {
        turn: 'Nachschlagen: run_query {}',
        lookups: [
          { round: 1, tool: 'run_query', modules: ['todos'], text: 'TODO-DATEN', sent: true },
        ],
      },
    ],
  });

  it("a second round finished after a reload still carries the first round's data", async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const q = await addQuestion(thread.id, 'Was steht an?');
    await messageRepo.update(q.id, { pendingRound: second() });
    const p = scripted([{ text: 'Alles klar.' }]);
    expect((await resumeReply(thread.id, true, { provider: p.provider })).ok).toBe(true);
    const history = p.requests[0]!.history!.map((t) => t.content);
    expect(history.slice(-3)).toEqual([
      'Nachschlagen: run_query {}',
      expect.stringContaining('TODO-DATEN'),
      'Nachschlagen: show_agenda {}',
    ]);
    expect(p.requests[0]!.user).toContain('KALENDER-DATEN');
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.lookups?.map((l) => [l.round, l.sent])).toEqual([
      [1, true],
      [2, true],
    ]);
  });

  it("the first round's module switched off meanwhile: its data is not sent again", async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const q = await addQuestion(thread.id, 'Was steht an?');
    await messageRepo.update(q.id, { pendingRound: second() });
    await threadRepo.update(thread.id, { contextModules: ['calendar'] });
    const p = scripted([{ text: 'Alles klar.' }]);
    expect((await resumeReply(thread.id, true, { provider: p.provider })).ok).toBe(true);
    expect(p.bodies[0]).not.toContain('TODO-DATEN');
    expect(p.requests[0]!.history!.map((t) => t.content)).toContain(DECLINED);
    expect(p.bodies[0]).toContain('KALENDER-DATEN');
    // Its card stays: that data did go out in round 1.
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.lookups?.map((l) => [l.round, l.tool, l.sent])).toEqual([
      [1, 'run_query', true],
      [2, 'show_agenda', true],
    ]);
  });

  it('the engine changed: nothing is sent and the round is dropped', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['todos', 'calendar'] });
    const q = await addQuestion(thread.id, 'Was steht an?');
    await messageRepo.update(q.id, { pendingRound: pending('local') });
    const p = scripted([{ text: 'x' }]);
    const res = await resumeReply(thread.id, true, { provider: p.provider });
    expect(res.ok).toBe(false);
    expect(p.requests).toHaveLength(0);
    expect((await messageRepo.get(q.id))?.pendingRound).toBeUndefined();
  });
});

describe('a new question settles what is open', () => {
  it('clears a waiting round (not sent) and cancels an open proposal', async () => {
    const thread = await threadRepo.create(base);
    const q = await addQuestion(thread.id, 'Was ist offen?');
    await messageRepo.update(q.id, {
      pendingRound: {
        engine: 'router',
        turn: 't',
        round: 1,
        lookups: [{ round: 1, tool: 'run_query', modules: ['todos'], text: 'x', sent: false }],
      },
    });
    const a = await messageRepo.create({
      threadId: thread.id,
      role: 'assistant',
      content: '',
      proposal: { intent: { type: 'write', ops: [] }, state: 'open' },
    });
    await addQuestion(thread.id, 'Lieber was anderes.');
    expect((await messageRepo.get(q.id))?.pendingRound).toBeUndefined();
    expect((await messageRepo.get(a.id))?.proposal?.state).toBe('cancelled');
  });
});

describe('a proposal', () => {
  it('is stored open, nothing is written to any module table, and its state reaches the history as one line', async () => {
    const before = await db.table('todos_task').count();
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Leg Brot kaufen an');
    const call = {
      name: 'propose_actions',
      input: { ops: [{ module: 'todos', action: 'create', data: { title: 'NEU-BROT' } }] },
    };
    const p = scripted([{ toolCalls: [call] }]);
    const res = await generateReply(thread.id, { provider: p.provider });
    expect(res.ok).toBe(true);
    const answer = (await messagesOf(thread.id)).at(-1)!;
    // An answer with a proposal may have no text.
    expect(answer.content).toBe('');
    expect(answer.proposal?.state).toBe('open');
    expect(answer.proposal?.intent).toMatchObject({ type: 'write', ops: [{ module: 'todos' }] });
    expect(await db.table('todos_task').count()).toBe(before);
    expect(
      (await db.table('todos_task').toArray()).some(
        (r: { title?: string }) => r.title === 'NEU-BROT',
      ),
    ).toBe(false);

    await setProposalState(answer.id, 'confirmed', 1);
    expect((await messageRepo.get(answer.id))?.proposal).toMatchObject({
      state: 'confirmed',
      confirmed: 1,
    });
    await addQuestion(thread.id, 'Danke');
    const next = scripted([{ text: 'Gern.' }]);
    await generateReply(thread.id, { provider: next.provider });
    expect(next.requests[0]!.history?.[1]?.content).toBe('[propose_actions: confirmed 1]');
    expect(next.bodies[0]).not.toContain('NEU-BROT');
  });

  it('a local chat turns a writing sentence into a proposal by the rules: no model call, nothing written', async () => {
    const fake = localModel('MODELL-ANTWORT');
    await useLocalModel.getState().refresh();
    const before = await db.table('todos_task').count();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Aufgabe Zahnarzt anrufen');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    expect(fake.requests).toHaveLength(0);
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.content).toBe('');
    expect(answer).toMatchObject({ stage: 'local', model: 'rules', tokensIn: 0, tokensOut: 0 });
    expect(answer.proposal?.state).toBe('open');
    expect(answer.proposal?.intent).toMatchObject({
      type: 'write',
      ops: [{ module: 'todos', action: 'create' }],
    });
    expect(await db.table('todos_task').count()).toBe(before);
  });

  it('a local chat turns an instruction the rules miss into a proposal of its own model: one write step, nothing written', async () => {
    const reply = JSON.stringify({
      ops: [{ module: 'todos', action: 'create', data: { title: 'Reifenwechsel' } }],
      confidence: 0.8,
      question: '',
    });
    const fake = localModel('MODELL-ANTWORT', (r) =>
      r.grammar?.includes('confidence') ? reply : JSON.stringify({ tool: 'none' }),
    );
    await useLocalModel.getState().refresh();
    const before = await db.table('todos_task').count();
    const thread = await threadRepo.create({ ...base, engine: 'local', contextModules: ['todos'] });
    await addQuestion(thread.id, 'Notiere Reifenwechsel');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    expect(fake.requests).toHaveLength(1);
    expect(fake.requests[0]!.grammar).toContain('confidence');
    const answer = (await messagesOf(thread.id)).at(-1)!;
    expect(answer.content).toBe('');
    expect(answer).toMatchObject({ stage: 'local', model: LOCAL_MODELS[0]!.label });
    expect(answer.proposal?.state).toBe('open');
    expect(answer.proposal?.intent).toMatchObject({
      type: 'write',
      ops: [{ module: 'todos', action: 'create', data: { title: 'Reifenwechsel' } }],
    });
    expect(await db.table('todos_task').count()).toBe(before);
  });

  it('a local chat does not write by the rules when AI writing is off, the module is hidden or the sentence asks', async () => {
    const fake = localModel('MODELL-ANTWORT');
    await useLocalModel.getState().refresh();
    const cases: [string, Thread['contextModules'], boolean][] = [
      ['Aufgabe Zahnarzt anrufen', ['todos'], false],
      ['Aufgabe Zahnarzt anrufen', ['calendar'], true],
      ['Was ist offen?', ['todos'], true],
    ];
    for (const [question, contextModules, writeOn] of cases) {
      await setSettings('ai.write', { enabled: writeOn });
      const thread = await threadRepo.create({ ...base, engine: 'local', contextModules });
      await addQuestion(thread.id, question);
      const asked = fake.requests.length;
      expect((await generateReply(thread.id, {})).ok, question).toBe(true);
      const answer = (await messagesOf(thread.id)).at(-1)!;
      expect(answer.proposal, `${question} ${contextModules.join()}`).toBeUndefined();
      expect(answer.content).toBe('MODELL-ANTWORT');
      expect(fake.requests.length).toBeGreaterThan(asked);
    }
  });
});

describe('visible reaches the readers of a local lookup', () => {
  it("the planner source and the finance computed view get the chat's visible ids only", async () => {
    const planner = getManifest('planner')!;
    const finance = getManifest('finance')!;
    for (const m of [planner, finance]) await enableModule(m);
    const source = (await loadChatContext(planner))!;
    const seen: (readonly string[] | undefined)[] = [];
    const build = vi.spyOn(source, 'build').mockImplementation(async ({ visible }) => {
      seen.push(visible);
      return { text: 'Plan-Kontext.' };
    });
    const computedSeen: (readonly string[] | undefined)[] = [];
    const computed = vi.spyOn(finance.contributions!, 'aiComputed').mockImplementation(() =>
      Promise.resolve({
        default: async (_name: string, c: { visible?: readonly string[] }) => {
          computedSeen.push(c.visible);
          return { title: 'Kontostand', lines: [{ label: 'Giro', value: '1 €' }] };
        },
      } as never),
    );
    let pick = 'planner';
    localModel('Antwort.', (r) =>
      r.grammar?.includes('run_computed')
        ? JSON.stringify({ tool: 'run_computed', input: { name: 'balance' } })
        : JSON.stringify({ module: pick }),
    );
    await useLocalModel.getState().refresh();
    try {
      const thread = await threadRepo.create({
        ...base,
        engine: 'local',
        contextModules: ['finance', 'planner'],
      });
      await addQuestion(thread.id, 'Plane meine Woche');
      expect((await generateReply(thread.id, {})).ok).toBe(true);
      pick = 'finance';
      await addQuestion(thread.id, 'Kontostand?');
      expect((await generateReply(thread.id, {})).ok).toBe(true);
      const visible = [...seen[0]!].sort();
      expect(visible).toEqual(['finance', 'planner']);
      expect(seen).toHaveLength(1);
      expect([...computedSeen[0]!].sort()).toEqual(['finance', 'planner']);
      const answer = (await messagesOf(thread.id)).at(-1)!;
      expect(answer.lookups?.[0]).toMatchObject({ tool: 'run_computed', modules: ['finance'] });
    } finally {
      build.mockRestore();
      computed.mockRestore();
    }
  });
});
