// @vitest-environment jsdom
/**
 * Privacy contract of the chat on the access layer: a local result (attached data or a lookup) and the answer built
 * on it never reach an API provider unseen; a router round with user data goes out only after `approve` said yes
 * (absent = no); a waiting round is checked again after a reload; a new question settles what is still open; a
 * proposal is only stored. Real loop, real lookups, a scripted provider that records every request.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { DECLINED } from '@/core/ai/access/loop';
import type { AiProvider, CompletionRequest, CompletionResult } from '@/core/ai/providers/types';
import { clearAll, seed, TODAY, useFixedClock } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import type { ChatContextSource, ModuleManifest } from '@/core/modules/types';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { now, setNow } from '@/core/time/now';
import { buildAttachment } from '../context';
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
import type { Thread } from '../schema';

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

describe('a local result does not reach an API provider unseen', () => {
  it('(a) data a local question took along and the local answer built on it stay behind the markers', async () => {
    const entry = LOCAL_MODELS[0]!;
    setPlatform({
      ...createWebPlatform(),
      localModel: createFakeLocalModel({
        models: [{ file: entry.file, bytes: entry.bytes }],
        answer: () => 'LOKALE-ANTWORT Milch kaufen',
      }),
    });
    writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Was ist offen?', 'GEHEIM-KONTEXT Geheimfirma', 'local');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    const local = (await messagesOf(thread.id)).at(-1)!;
    expect(local.dataEngine).toBe('local');

    await threadRepo.update(thread.id, { engine: 'router' });
    await addQuestion(thread.id, 'Und morgen?');
    const p = scripted([{ text: 'Cloud-Antwort' }]);
    expect((await generateReply(thread.id, { provider: p.provider })).ok).toBe(true);
    expect(p.bodies).toHaveLength(1);
    const body = p.bodies[0]!;
    for (const secret of ['GEHEIM-KONTEXT', 'LOKALE-ANTWORT', ...TODO_DATA])
      expect(body, secret).not.toContain(secret);
    expect(body).toContain(CONTEXT_NOT_REPEATED);
    expect(body).toContain(ANSWER_NOT_REPEATED);

    // „Neuer Chat mit Zusammenfassung“ keeps the markers too.
    const s = scripted([{ text: 'Zusammenfassung' }]);
    await summarizeToNewChat(thread.id, { provider: s.provider });
    expect(s.bodies).toHaveLength(1);
    for (const secret of ['GEHEIM-KONTEXT', 'LOKALE-ANTWORT'])
      expect(s.bodies[0], secret).not.toContain(secret);
    expect(s.bodies[0]).toContain(ANSWER_NOT_REPEATED);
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
});

describe('visible reaches the readers of a local attachment', () => {
  it('the planner-style source and the finance computed view get the visible ids only', async () => {
    const seen: (readonly string[] | undefined)[] = [];
    const source: ChatContextSource = {
      async build({ visible }) {
        seen.push(visible);
        return { text: 'Kontext.' };
      },
    };
    const planner = getManifest('planner')!;
    const ctx = {
      ...planner,
      id: 'ctxvisible',
      name: 'ctxvisible',
      contributions: { chatContext: () => Promise.resolve({ default: source }) },
    } as unknown as ModuleManifest;
    const computedSeen: (readonly string[] | undefined)[] = [];
    const real = getManifest('finance')!;
    const finance = {
      ...real,
      contributions: {
        ...real.contributions,
        aiComputed: () =>
          Promise.resolve({
            default: async (_name: string, c: { visible?: readonly string[] }) => {
              computedSeen.push(c.visible);
              return { title: 'Kontostand', lines: [{ label: 'Giro', value: '1 €' }] };
            },
          }),
      },
    } as unknown as ModuleManifest;
    const todos = getManifest('todos')!;
    const got = await buildAttachment('Kontostand', ['finance', 'ctxvisible'], {
      manifests: [todos, finance, ctx],
      known: [todos, finance, ctx],
      today: TODAY,
      engine: 'local',
    });
    expect(got?.text).toContain('Kontostand');
    expect(seen).toEqual([['finance', 'ctxvisible']]);
    expect(computedSeen).toEqual([['finance', 'ctxvisible']]);
  });
});
