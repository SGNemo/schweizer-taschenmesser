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
import { tChat } from '@/strings.chat';
import { MAX_TOKENS_LOCAL_CONTEXT } from '../context';
import { addQuestion, attachHint, generateReply } from '../engine';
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

function localFake() {
  const entry = LOCAL_MODELS[0]!;
  const fake = createFakeLocalModel({
    models: [{ file: entry.file, bytes: entry.bytes }],
    answer: () => 'Lokale Antwort',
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

describe('attachHint', () => {
  it('names the modules, nothing else', () => {
    expect(attachHint(['Kalender', 'Planer'])).toContain(
      'Modules that can be attached: Kalender, Planer.',
    );
    expect(attachHint([])).not.toContain('Modules that can be attached');
  });

  it('points at the real labels: the settings section and the composer switch', () => {
    const hint = attachHint([]);
    expect(hint).toContain(`under „${tChat.context.title}“`);
    expect(hint).toContain(`„${tChat.context.attach}“ is switched on`);
    expect(tChat.context.title).toBe('Daten aus Modulen');
  });
});

describe('system prompt with the planner attached', () => {
  it('cloud: the plan instructions are in, no user data, tools stay empty, the answer limit is the cloud one', async () => {
    const thread = await threadRepo.create({ ...base, contextModules: ['planner'] });
    await addQuestion(thread.id, 'Plane meine Woche', 'Heute: Montag 2026-12-07.', 'router');
    const p = provider();
    expect((await generateReply(thread.id, { provider: p })).ok).toBe(true);
    const req = p.seen[0]!;
    expect(req.system).toContain(PLAN_INSTRUCTIONS);
    for (const secret of USER_DATA) expect(req.system).not.toContain(secret);
    expect(req.system).not.toContain('Heute: Montag');
    // The attach hint is for chats without a module only.
    expect(req.system).not.toContain(tChat.context.title);
    expect(req.system).not.toContain('Modules that can be attached');
    expect(req.user).toContain('Heute: Montag 2026-12-07.');
    expect(req.tools).toEqual([]);
    expect(req.maxTokens).toBe(16_000);
  });

  it('local: the plan instructions are in the prompt and the answer may be longer', async () => {
    const fake = localFake();
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({
      ...base,
      engine: 'local',
      contextModules: ['planner'],
    });
    await addQuestion(thread.id, 'Plane meine Woche', 'Heute: Montag 2026-12-07.');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    const req = fake.requests[0]!;
    expect(req.prompt).toContain(PLAN_INSTRUCTIONS);
    expect(req.maxTokens).toBe(MAX_TOKENS_LOCAL_CONTEXT);
    for (const secret of USER_DATA) expect(req.prompt).not.toContain(secret);
    expect(req.prompt).not.toContain('Modules that can be attached');
  });
});

describe('system prompt without an attachment', () => {
  it('cloud: the attach hint names the modules (including the planner) and carries no plan text', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Was steht diese Woche an?');
    const p = provider();
    await generateReply(thread.id, { provider: p });
    const { system, tools } = p.seen[0]!;
    expect(system).toContain(`tick the module under „${tChat.context.title}“`);
    expect(system).toContain(`„${tChat.context.attach}“`);
    expect(system).toMatch(/Modules that can be attached: [^.]*Planer/);
    expect(system).not.toContain(PLAN_INSTRUCTIONS);
    expect(system).not.toMatch(/frei: \d+ Min|Heute: /);
    expect(tools).toEqual([]);
  });

  it('local: the same hint, the short answer limit', async () => {
    const fake = localFake();
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Was steht diese Woche an?');
    await generateReply(thread.id, {});
    const req = fake.requests[0]!;
    expect(req.prompt).toMatch(/Modules that can be attached: [^.]*Planer/);
    expect(req.prompt).not.toContain(PLAN_INSTRUCTIONS);
    expect(req.maxTokens).toBe(800);
  });

  it('a chat that lists the planner while the module is switched off gets neither the instructions nor the name', async () => {
    await disableModule(plannerManifest, 'keep');
    const thread = await threadRepo.create({ ...base, contextModules: ['planner'] });
    await addQuestion(thread.id, 'Plane meine Woche');
    const p = provider();
    await generateReply(thread.id, { provider: p });
    expect(p.seen[0]!.system).not.toContain(PLAN_INSTRUCTIONS);
    expect(p.seen[0]!.system).not.toMatch(/Modules that can be attached: [^.]*Planer/);
  });
});
