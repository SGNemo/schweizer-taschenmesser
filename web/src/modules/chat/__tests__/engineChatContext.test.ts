// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import type { AiProvider, CompletionRequest } from '@/core/ai/providers/types';
import { disableModule, enableModule } from '@/core/modules/activation';
import { loadChatContext } from '@/core/modules/chatContext';
import { getManifest } from '@/core/modules/registry';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { MAX_TOKENS_LOCAL_CONTEXT } from '../context';
import { addQuestion, generateReply } from '../engine';
import { threadRepo } from '../repo';
import type { Thread } from '../schema';

const plannerManifest = getManifest('planner')!;
/** The planner's answer-format instructions, read through its own chat context (no import of the module). */
let PLAN_INSTRUCTIONS = '';

const base: Thread = {
  title: 'Neuer Chat',
  autoTitle: true,
  pinned: false,
  archived: false,
  engine: 'router',
  contextModules: [],
  tokensIn: 0,
  tokensOut: 0,
  costUsd: 0,
};

/** Recognisable user data that must never be part of a system prompt. */
const USER_DATA = ['Dachboden entrümpeln', 'Zahnarzt Dr. Fuchsbauer'];

function provider(): AiProvider & { seen: CompletionRequest[] } {
  const seen: CompletionRequest[] = [];
  return {
    id: 'router',
    model: 'test-model',
    seen,
    async complete(req) {
      seen.push(req);
      return {
        toolCalls: [],
        text: 'Antwort',
        usage: { inputTokens: 10, outputTokens: 5 },
        model: 'test-model',
        providerId: 'p1',
        costUsd: 0,
      };
    },
  };
}

/** The chat's local model: the pick step names `pick` (when given), the answer is plain text. */
function localFake(pick?: string) {
  const entry = LOCAL_MODELS[0]!;
  const fake = createFakeLocalModel({
    models: [{ file: entry.file, bytes: entry.bytes }],
    answer: (r) => (r.grammar ? JSON.stringify({ module: pick ?? 'none' }) : 'Lokale Antwort'),
  });
  setPlatform({ ...createWebPlatform(), localModel: fake });
  writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
  return fake;
}

beforeEach(async () => {
  PLAN_INSTRUCTIONS = (await loadChatContext(plannerManifest))!.instructions!();
  expect(PLAN_INSTRUCTIONS.length).toBeGreaterThan(50);
  for (const name of ['chat_thread', 'chat_message', '_aiUsage', '_modules'])
    await db.table(name).clear();
  localStorage.clear();
  await enableModule(plannerManifest);
});
afterEach(() => setPlatform(undefined));

describe('system prompt with the planner attached', () => {
  it('cloud: the plan instructions are in, no user data, attached data is not sent, the planner is a lookup, the answer limit is the cloud one', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['planner'] });
    await addQuestion(thread.id, 'Plane meine Woche', 'Heute: Montag 2026-12-07.', 'router');
    const p = provider();
    expect((await generateReply(thread.id, { provider: p })).ok).toBe(true);
    const req = p.seen[0]!;
    expect(req.system).toContain(PLAN_INSTRUCTIONS);
    for (const secret of USER_DATA) expect(req.system).not.toContain(secret);
    expect(req.system).not.toContain('Heute: Montag');
    expect(req.system).not.toContain('Modules that can be attached');
    // A router chat looks data up itself: data attached to a question never goes along.
    expect(req.user).not.toContain('Heute: Montag 2026-12-07.');
    expect(req.user).toContain('Frage: Plane meine Woche');
    expect(req.tools.map((t) => t.name)).toContain('module_context');
    expect(req.maxTokens).toBe(16_000);
  });

  it('local: the pick step reads the planner on the device; the plan instructions are in the answer prompt, which may be longer', async () => {
    const fake = localFake('planner');
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({
      ...base,
      engine: 'local',
      contextModules: ['planner'],
    });
    await addQuestion(thread.id, 'Plane meine Woche');
    const reply = await generateReply(thread.id, {});
    expect(reply.ok).toBe(true);
    // One grammar-bound pick step (a chatContext-only module needs no call step), then the answer.
    expect(fake.requests.map((r) => !!r.grammar)).toEqual([true, false]);
    const req = fake.requests[1]!;
    expect(req.prompt).toContain(PLAN_INSTRUCTIONS);
    expect(req.maxTokens).toBe(MAX_TOKENS_LOCAL_CONTEXT);
    for (const secret of USER_DATA) expect(req.prompt).not.toContain(secret);
    if (reply.ok) {
      expect(reply.message.lookups?.map((l) => [l.tool, l.modules, l.sent])).toEqual([
        ['module_context', ['planner'], true],
      ]);
    }
  });
});

describe('system prompt without an attachment', () => {
  it('cloud: the access layer says no module is visible; no attach hint, no plan text, no data tools', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was steht diese Woche an?');
    const p = provider();
    await generateReply(thread.id, { provider: p });
    const { system, tools } = p.seen[0]!;
    expect(system).toContain('no module of the app is visible in this chat');
    expect(system).not.toContain('Modules this chat can see');
    expect(system).not.toContain(PLAN_INSTRUCTIONS);
    expect(system).not.toMatch(/frei: \d+ Min|Heute: /);
    expect(tools.map((t) => t.name).sort()).toEqual(['app_help', 'open']);
  });

  it('local: the same line from the layer, no plan step, the short answer limit', async () => {
    const fake = localFake();
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Was steht diese Woche an?');
    const reply = await generateReply(thread.id, {});
    expect(reply.ok).toBe(true);
    expect(fake.requests).toHaveLength(1);
    const req = fake.requests[0]!;
    expect(req.grammar).toBeUndefined();
    expect(req.prompt).toContain('no module of the app is visible in this chat');
    expect(req.prompt).not.toContain(PLAN_INSTRUCTIONS);
    expect(req.maxTokens).toBe(800);
    if (reply.ok) expect(reply.message.lookups).toBeUndefined();
  });

  it('a chat that lists the planner while the module is switched off gets neither the instructions, the name nor its tool', async () => {
    await disableModule(plannerManifest, 'keep');
    const thread = await threadRepo.create({ ...base, contextModules: ['planner'] });
    await addQuestion(thread.id, 'Plane meine Woche');
    const p = provider();
    await generateReply(thread.id, { provider: p });
    expect(p.seen[0]!.system).not.toContain(PLAN_INSTRUCTIONS);
    expect(p.seen[0]!.system).not.toMatch(/Planer/);
    expect(p.seen[0]!.tools.map((t) => t.name)).not.toContain('module_context');
  });
});
