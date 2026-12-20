/**
 * Privacy contract for EVERY adapter: what leaves the device is the question, today's date and the
 * compact module schemas (plus the API key in its header) – never user data. Runs the real assistant
 * pipeline against the real adapters with a recording fetch and a database full of recognisable data.
 */
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { enableModule } from '@/core/modules/activation';
import {
  CHAT_CONTEXT_NEVER,
  chatContextManifests,
  loadChatContext,
} from '@/core/modules/chatContext';
import { visibleManifests } from '@/core/modules/registry';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { setNow } from '@/core/time/now';
import { buildAttachment, contextModules, MAX_TOKENS_LOCAL_CONTEXT } from '@/modules/chat/context';
import {
  addQuestion,
  chooseProvider,
  dropLastAnswer,
  generateReply,
  messagesOf,
  resumeReply,
  summarizeToNewChat,
} from '@/modules/chat/engine';
import { CONTEXT_NOT_REPEATED } from '@/modules/chat/logic';
import { messageRepo, profileRepo, threadRepo } from '@/modules/chat/repo';
import { PLAN_INSTRUCTIONS } from '@/modules/planner/chatContext';
import plannerManifest from '@/modules/planner/manifest';
import { assignmentRepo, dayRepo, itemRepo } from '@/modules/planner/repo';
import { DATA_HEADER, DECLINED } from './access/loop';
import { ask } from './assistant';
import type { AiProvider, CompletionRequest } from './providers/types';
import { createProviderFor, entryFromPreset, type ProviderEntry } from './config';
import { findModel } from './local/catalogue';
import { createLocalStage } from './local/stage';
import { trainingRepo } from './training/store';
import { writeLocalPrefs } from './local/prefs';
import { useLocalModel } from './local/state';
import { getPreset, PRESETS, type PresetId } from './providers/presets';
import { buildSystemPrompt, schemaHash, writableModules } from './prompt';
import { clearCooldown, createRouter } from './router';
import { aiModules } from './scope';
import { clearAll, ctxFor, seed, TODAY, useFixedClock } from './testing';
import { testConnection } from './testConnection';

const QUESTION = 'Wie viel habe ich im September für Lebensmittel ausgegeben?';
const KEY = 'sk-test-privacy-key-123'; // gitleaks:allow (test fixture)
const DATA = [
  'Geheimfirma',
  'Sonnenschein',
  'Supermarkt',
  'Netflix',
  'Stadtwerke',
  'Vodafone',
  'Telekom',
  'Arbeitgeber',
  'Milch kaufen',
  'Miete überweisen',
  'Girokonto',
  '8990',
  '250000',
];

/**
 * Planner fixtures (docs/design/plan/CONCEPT.md §6b, pins 3 and 4): a blocker label, a day note, an
 * item title and planning dates away from today and from the question. The planner has no
 * `aiSchema`, so none of it is ever in the assistant's request body (pin 3); in a chat it goes only when the
 * person attached the planner to that chat (pin 4, decision of 2026-12-07), and blocker label and day note
 * only with their own switches.
 */
const PLANNER_DATA = [
  'Zahnarzt Dr. Fuchsbauer',
  'Nachmittags Werkstatt aufräumen',
  'Dachboden entrümpeln',
  '2026-10-07',
];

async function seedPlanner(): Promise<void> {
  await dayRepo.upsert('2026-10-07', {
    date: '2026-10-07',
    blockers: [{ id: 'b1', label: 'Zahnarzt Dr. Fuchsbauer', min: 60 }],
    note: 'Nachmittags Werkstatt aufräumen',
  });
  await itemRepo.upsert('todos:attic', {
    source: { module: 'todos', id: 'attic' },
    title: 'Dachboden entrümpeln',
    pinned: '2026-10-07',
    order: 0,
  });
  await assignmentRepo.upsert('todos:attic#0', {
    itemKey: 'todos:attic',
    k: 0,
    of: 1,
    date: '2026-10-07',
    minutes: 45,
    order: 0,
    reason: 'pinned',
  });
}

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  await seed();
  await seedPlanner();
  clearCooldown();
});
afterAll(() => setNow());

const INTENT = {
  module: 'finance',
  collection: 'transaction',
  filters: [{ field: 'kind', op: 'eq', value: 'expense' }],
  range: { relative: 'this_month' },
  aggregate: 'sum:amountMinor',
};

interface ToolCall {
  name: string;
  input: unknown;
}
const QUERY_CALL: ToolCall = { name: 'run_query', input: INTENT };

interface Sent {
  url: string;
  headers: Record<string, string>;
  body: string;
}

/** Each adapter kind with the answer shape its API really uses (`call` = the tool call it reports). */
const CASES: {
  name: string;
  preset: PresetId;
  patch?: Partial<ProviderEntry>;
  answer: (call?: ToolCall) => unknown;
  keyHeader: string;
}[] = [
  {
    name: 'Anthropic (SDK)',
    preset: 'anthropic',
    keyHeader: 'authorization',
    answer: (call = QUERY_CALL) => ({
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-haiku-4-5-20251001',
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'tu_1', name: call.name, input: call.input }],
      usage: { input_tokens: 400, output_tokens: 20 },
    }),
  },
  {
    name: 'Ollama',
    preset: 'ollama',
    keyHeader: '',
    answer: (call = QUERY_CALL) => ({
      model: 'qwen2.5:7b',
      message: { tool_calls: [{ function: { name: call.name, arguments: call.input } }] },
      prompt_eval_count: 300,
      eval_count: 15,
    }),
  },
  ...(['openai', 'gemini', 'groq', 'openrouter', 'mistral', 'custom'] as const).map((preset) => ({
    name: `OpenAI-compatible: ${preset}`,
    preset,
    patch: preset === 'custom' ? { baseUrl: 'https://llm.example.org/v1', model: 'my-model' } : {},
    keyHeader: 'authorization',
    answer: (call: ToolCall = QUERY_CALL) => ({
      model: 'm',
      choices: [
        {
          message: {
            tool_calls: [{ function: { name: call.name, arguments: JSON.stringify(call.input) } }],
          },
        },
      ],
      usage: { prompt_tokens: 350, completion_tokens: 18 },
    }),
  })),
  {
    name: 'OpenAI-compatible in JSON tool mode',
    preset: 'openrouter',
    patch: { toolMode: 'json' },
    keyHeader: 'authorization',
    answer: (call = QUERY_CALL) => ({
      choices: [{ message: { content: JSON.stringify({ tool: call.name, input: call.input }) } }],
      usage: { prompt_tokens: 500, completion_tokens: 30 },
    }),
  },
];

/** A text answer of the adapter (the chat): the same shapes with a sentence instead of a tool call. */
const textAnswer = (answer: () => unknown) => () => ({
  ...(answer() as object),
  stop_reason: 'end_turn',
  choices: [{ message: { content: 'Dazu weiß ich nichts.' } }],
  content: [{ type: 'text', text: 'Dazu weiß ich nichts.' }],
  message: { content: 'Dazu weiß ich nichts.' },
});

function recording(answer: () => unknown) {
  const sent: Sent[] = [];
  const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => (headers[key.toLowerCase()] = value));
    sent.push({ url: String(input), headers, body: String(init?.body ?? '') });
    return new Response(JSON.stringify(answer()), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { sent, fetchFn };
}

describe.each(CASES)('$name', ({ preset, patch, answer, keyHeader }) => {
  const entry = (): ProviderEntry => ({ ...entryFromPreset(preset), ...patch, keySet: true });

  it('sends only question, date and schemas – no user data – and the key only in its header', async () => {
    const { sent, fetchFn } = recording(answer);
    const e = entry();
    const provider = createRouter({
      members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
    });
    const { manifests, known } = ctxFor();
    const res = await ask(QUESTION, { manifests, known, today: TODAY, provider, database: db });
    expect(res).toMatchObject({ ok: true, tier: 'model', result: { kind: 'aggregate' } });

    expect(sent).toHaveLength(1);
    const { body, headers, url } = sent[0]!;
    expect(url).toContain(
      preset === 'anthropic' ? 'anthropic' : preset === 'ollama' ? '11434' : '/',
    );
    // what is sent: question, date, schema
    expect(body).toContain(QUESTION);
    expect(body).toContain('2026-09-29');
    expect(body).toContain('invoice[Rechnung]');
    // what is NOT sent
    for (const secret of DATA) expect(body, secret).not.toContain(secret);
    expect(body).not.toContain(KEY);
    if (keyHeader) expect(Object.values(headers).join(' ')).toContain(KEY);
    else expect(Object.values(headers).join(' ')).not.toContain(KEY);
    expect(JSON.stringify(headers)).not.toMatch(/Geheimfirma|Supermarkt/);
  });

  it.each([
    ['a query', { name: 'run_query', input: { ...INTENT, module: 'planner', collection: 'day' } }],
    [
      'a proposed write',
      { name: 'propose_actions', input: { ops: [{ module: 'planner', action: 'pin', data: {} }] } },
    ],
  ])(
    'pin (3): the planner does not exist for the cloud – %s naming it is unknown-module, the body carries no planner data (stages 2 and 3)',
    async (_what, call) => {
      const { sent, fetchFn } = recording(() => answer(call));
      const e = entry();
      const provider = createRouter({
        members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
      });
      const { manifests, known } = ctxFor();
      const res = await ask(QUESTION, {
        manifests: [...manifests, plannerManifest],
        known,
        today: TODAY,
        provider,
        database: db,
        // Cloud writes allowed (stage 2 offered), no local stage: the cloud is asked (tier 3).
        write: { enabled: true, modulesOff: [], cloud: true },
      });
      expect(res).toMatchObject({ ok: false, error: 'unknown-module' });
      expect(sent).toHaveLength(1);
      const { body } = sent[0]!;
      expect(body).toContain(QUESTION);
      expect(body).toContain('propose_actions');
      // The `module_context` tool's fixed description names the planner as an example (weather is visible): no data.
      expect(body.replaceAll("(e.g. the planner's next days)", '')).not.toMatch(/planner/);
      for (const secret of [...DATA, ...PLANNER_DATA]) expect(body, secret).not.toContain(secret);
    },
  );

  it('training examples (training ground) never reach a provider, also when the sentence was taught', async () => {
    const canary = 'Kanarienvogel Ottokar';
    await trainingRepo().create({
      input: `${QUESTION} ${canary}`,
      today: TODAY,
      ops: [{ module: 'finance', action: 'create', data: { title: `${canary} Futter` } }],
      active: true,
      source: 'manual',
    });
    const { sent, fetchFn } = recording(answer);
    const e = entry();
    const provider = createRouter({
      members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
    });
    const { manifests, known } = ctxFor();
    await ask(QUESTION, {
      manifests,
      known,
      today: TODAY,
      provider,
      database: db,
      // Local stage present but without a model: the cloud is asked for the write.
      write: { enabled: true, modulesOff: [], cloud: true, local: createLocalStage() },
    });
    expect(sent.length).toBeGreaterThan(0);
    for (const { body } of sent) {
      expect(body).not.toContain('Kanarienvogel');
      expect(body).not.toContain('Ottokar');
    }
  });

  it('the connection test carries nothing but "ping"', async () => {
    const { sent, fetchFn } = recording(() => ({
      ...(answer() as object),
      choices: [{ message: { content: 'ok' } }],
      content: [{ type: 'text', text: 'ok' }],
      message: { content: 'ok' },
    }));
    const result = await testConnection(entry(), KEY, fetchFn);
    expect(result.ok).toBe(true);
    const body = sent[0]!.body;
    expect(body).toContain('ping');
    for (const secret of DATA) expect(body).not.toContain(secret);
    expect(body).not.toContain('invoice[Rechnung]'); // not even the schemas
    expect(body).not.toContain(KEY);
  });
});

describe('pin (3): schemaHash and prompt with the planner enabled', () => {
  it('are the same as without it – it is not in the schemas, the tools or the text', () => {
    const { manifests } = ctxFor();
    const withPlanner = [...manifests, plannerManifest];
    expect(aiModules(withPlanner).map((m) => m.id)).not.toContain('planner');
    const modes = (list: typeof manifests) => [
      { writable: [] },
      { writable: writableModules(aiModules(list)) },
      { writable: [], off: true },
    ];
    const [a, b] = [modes(withPlanner), modes(manifests)];
    for (let i = 0; i < a.length; i++) {
      expect(schemaHash(aiModules(withPlanner), a[i])).toBe(schemaHash(aiModules(manifests), b[i]));
      expect(buildSystemPrompt(aiModules(withPlanner), a[i])).not.toMatch(/planner/);
    }
  });
});

/**
 * Pin (4), decision of 2026-12-07 (docs/decisions/plan-contract.md): the planner is still not an `aiSchema` module, but
 * a chat may attach it as context (`contributions.chatContext`). The guarantee: without that choice a chat carries no
 * planner text on either engine; with it the text is part of the question the person saw and confirmed (user message
 * only, never the system prompt), blocker labels and day notes only with their own switches; the vault never takes part.
 */
describe('pin (4): the planner in a chat is an opt-in per chat, shown text, no extras', () => {
  const MODEL = findModel('qwen3.5-4b')!;
  const NO_PLANNER = () =>
    contextModules(visibleManifests)
      .map((m) => m.id)
      .filter((id) => id !== 'planner');
  /** Planner text is recognisable by its own format lines. */
  const PLAN_SHAPE = /frei: \d+ Min|Heute: \w+ \d{4}-|Noch offen:|Nächste Wochen:/;
  const planAttached = async (options: string[], engine: 'local' | 'router') => {
    const attachment = await buildAttachment('Plane meine Woche', ['planner'], {
      manifests: [...visibleManifests],
      known: visibleManifests,
      today: TODAY,
      engine,
      options: { planner: options },
    });
    return attachment!.text;
  };
  const newThread = (engine: 'local' | 'router', contextModulesOf: string[]) =>
    threadRepo.create({
      title: 'Plan',
      autoTitle: true,
      pinned: false,
      archived: false,
      engine,
      contextModules: contextModulesOf,
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });

  afterEach(async () => {
    setPlatform(undefined);
    writeLocalPrefs({ file: '', first: true, autoLoad: true, gpu: true });
    await useLocalModel.getState().refresh();
  });

  /** The chat's local model: its grammar-bound pick step names `pick` (default `none`), its answer is fixed. */
  /** A distinct string only the fake local answer carries (built on looked-up data). */
  const LOCAL_ANSWER_SECRET = 'Lokalgeheimnis Kranichfeder-7';

  async function useFakeLocal(pick = 'none', answer = 'Das weiß ich nicht.') {
    const fake = createFakeLocalModel({
      models: [{ file: MODEL.file, bytes: MODEL.bytes }],
      answer: (r) => (r.grammar ? JSON.stringify({ module: pick }) : answer),
    });
    setPlatform({ ...createWebPlatform(), localModel: fake });
    writeLocalPrefs({ file: MODEL.file, first: true, autoLoad: true, gpu: true });
    await useLocalModel.getState().refresh();
    await db.table('chat_thread').clear();
    await db.table('chat_message').clear();
    return fake;
  }

  it('(a) a chat without the planner carries no planner data or text on either engine, also after the switch to the router', async () => {
    const fake = await useFakeLocal();
    const allowed = NO_PLANNER();
    expect(allowed).not.toContain('planner');
    const thread = await newThread('local', allowed);
    const question = 'Was steht diese Woche im Plan und was blockt den Donnerstag?';
    const attachment = await buildAttachment(question, allowed, {
      manifests: [...visibleManifests],
      known: visibleManifests,
      today: TODAY,
      engine: 'local',
      // Even switches stored for the planner open nothing while it is not attached.
      options: { planner: ['blockers', 'notes'] },
    });
    for (const secret of PLANNER_DATA) expect(attachment?.text ?? '', secret).not.toContain(secret);
    expect(attachment?.text ?? '').not.toMatch(PLAN_SHAPE);
    await addQuestion(thread.id, question, attachment?.text);
    const local = await generateReply(thread.id, {});
    expect(local.ok).toBe(true);
    // The local flow: the pick step (the visible modules' index, no planner) and one answer.
    const answers = fake.requests.filter((r) => !r.grammar);
    expect(answers).toHaveLength(1);
    for (const { prompt } of fake.requests) {
      for (const secret of [...DATA, ...PLANNER_DATA]) expect(prompt, secret).not.toContain(secret);
      expect(prompt).not.toMatch(/planner/);
      expect(prompt).not.toMatch(PLAN_SHAPE);
      expect(prompt).not.toContain(PLAN_INSTRUCTIONS);
    }
    expect(answers[0]!.maxTokens).not.toBe(MAX_TOKENS_LOCAL_CONTEXT);

    // The same chat, switched to the router: every adapter gets the conversation and nothing else.
    await threadRepo.update(thread.id, { engine: 'router' });
    for (const c of CASES) {
      const { sent, fetchFn } = recording(textAnswer(c.answer));
      const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
      const provider = createRouter({
        members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
      });
      // A chat stays with its provider (AI1); here the user moves it on purpose for each adapter.
      await chooseProvider(thread.id, { id: e.id, label: e.label });
      await addQuestion(thread.id, 'Und morgen?');
      const res = await generateReply(thread.id, { provider });
      expect(res.ok, c.name).toBe(true);
      expect(sent, c.name).toHaveLength(1);
      const { body } = sent[0]!;
      expect(body).toContain('Und morgen?');
      // The `module_context` tool's fixed description names the planner as an example (weather is visible): no data.
      expect(body.replaceAll("(e.g. the planner's next days)", '')).not.toMatch(/planner/);
      expect(body, c.name).not.toMatch(PLAN_SHAPE);
      expect(body, c.name).not.toContain(JSON.stringify(PLAN_INSTRUCTIONS).slice(1, -1));
      for (const secret of [...DATA, ...PLANNER_DATA])
        expect(body, `${c.name}: ${secret}`).not.toContain(secret);
    }
  });

  /** The model asks the planner once (`module_context`), then answers in prose. */
  const PLANNER_CALL = { name: 'module_context', input: { module: 'planner' } };

  it('(b) with the planner visible its text reaches the router only after approve said yes, in the quoted data block of a user turn, never in system; blocker labels and day notes only with their switches', async () => {
    const [off, on] = [
      await planAttached([], 'router'),
      await planAttached(['blockers', 'notes'], 'router'),
    ];
    // The fixture really reaches the plan (else the absence checks below would prove nothing).
    expect(off).toMatch(PLAN_SHAPE);
    expect(on).toContain('Zahnarzt Dr. Fuchsbauer');
    expect(on).toContain('Nachmittags Werkstatt aufräumen');
    expect(off).not.toContain('Zahnarzt Dr. Fuchsbauer');
    expect(off).not.toContain('Nachmittags Werkstatt aufräumen');
    const only = await planAttached(['blockers'], 'router');
    expect(only).toContain('Zahnarzt Dr. Fuchsbauer');
    expect(only).not.toContain('Nachmittags Werkstatt aufräumen');
    const firstLine = off.split('\n')[0]!;

    // Cloud: a recording provider shows what is system and what is user, and when approve was asked.
    await enableModule(plannerManifest);
    const run = async (options: string[] | undefined, answer: boolean) => {
      const seen: CompletionRequest[] = [];
      const asked: number[] = [];
      const recorder: AiProvider = {
        id: 'router',
        model: 'm',
        async complete(req) {
          seen.push(req);
          return {
            toolCalls: seen.length === 1 ? [PLANNER_CALL] : [],
            text: seen.length === 1 ? '' : 'ok',
            usage: { inputTokens: 1, outputTokens: 1 },
            model: 'm',
            providerId: 'p1',
            costUsd: 0,
          };
        },
      };
      await db.table('chat_message').clear();
      const cloud = await newThread('router', ['planner']);
      if (options) await threadRepo.update(cloud.id, { contextOptions: { planner: options } });
      await chooseProvider(cloud.id, { id: 'p1', label: 'P1' });
      // Data attached to the question never goes to the router: the layer looks it up.
      await addQuestion(cloud.id, 'Plane meine Woche', off, 'router');
      const res = await generateReply(cloud.id, {
        provider: recorder,
        approve: (round) => {
          asked.push(seen.length);
          expect(round.lookups.map((l) => l.text).join('\n')).toContain(firstLine);
          return Promise.resolve(answer);
        },
      });
      expect(res.ok).toBe(true);
      return { seen, asked };
    };

    const sent = await run(undefined, true);
    expect(sent.seen).toHaveLength(2);
    // Asked once, after the first request (the model's call) and before the second one.
    expect(sent.asked).toEqual([1]);
    const [first, second] = sent.seen as [CompletionRequest, CompletionRequest];
    // Before the person said yes nothing of the plan went out (the attached copy neither).
    for (const req of [first]) {
      const all = JSON.stringify([req.system, req.history ?? [], req.user]);
      expect(all).not.toContain(firstLine);
      expect(all.replace(JSON.stringify(PLAN_INSTRUCTIONS).slice(1, -1), '')).not.toMatch(
        PLAN_SHAPE,
      );
    }
    expect(first.tools.map((t) => t.name)).toContain('module_context');
    // After approve: in the quoted data block of the user turn only, never in system or an earlier turn.
    expect(second.user.startsWith(DATA_HEADER)).toBe(true);
    expect(second.user).toContain(firstLine);
    expect(second.system).toContain(PLAN_INSTRUCTIONS); // instructions only, no data
    expect(second.system.replace(PLAN_INSTRUCTIONS, '')).not.toMatch(PLAN_SHAPE);
    expect(second.system).not.toContain(firstLine);
    for (const turn of second.history ?? []) expect(turn.content).not.toContain(firstLine);
    for (const secret of PLANNER_DATA) {
      expect(first.system, secret).not.toContain(secret);
      expect(second.system, secret).not.toContain(secret);
    }
    expect(second.user).not.toContain('Zahnarzt Dr. Fuchsbauer');
    expect(second.user).not.toContain('Nachmittags Werkstatt aufräumen');

    // Declined: nothing of the plan ever goes, the model only hears „declined“.
    const declined = await run(undefined, false);
    expect(declined.asked).toEqual([1]);
    expect(declined.seen).toHaveLength(2);
    expect(declined.seen[1]!.user).toBe(DECLINED);
    for (const req of declined.seen) {
      const all = JSON.stringify([req.system, req.history ?? [], req.user]);
      expect(all).not.toContain(firstLine);
      for (const secret of PLANNER_DATA) expect(all, secret).not.toContain(secret);
    }

    // The switches hold for the lookup too: blocker labels and day notes only when switched on.
    const withSwitches = await run(['blockers', 'notes'], true);
    expect(withSwitches.seen[1]!.user).toContain('Zahnarzt Dr. Fuchsbauer');
    expect(withSwitches.seen[1]!.user).toContain('Nachmittags Werkstatt aufräumen');
    expect(withSwitches.seen[1]!.system).not.toContain('Zahnarzt Dr. Fuchsbauer');
    expect(withSwitches.seen[1]!.system).not.toContain('Nachmittags Werkstatt aufräumen');

    // Local: the looked-up text is in the answer prompt once (its quoted data block), and the switches hold there too.
    const fake = await useFakeLocal('planner');
    const local = await newThread('local', ['planner']);
    await addQuestion(local.id, 'Plane meine Woche');
    expect((await generateReply(local.id, {})).ok).toBe(true);
    const answer = fake.requests.find((r) => !r.grammar)!;
    expect(answer.prompt.split(firstLine)).toHaveLength(2);
    expect(answer.prompt.indexOf(firstLine)).toBeGreaterThan(answer.prompt.indexOf(DATA_HEADER));
    for (const { prompt } of fake.requests) {
      expect(prompt).not.toContain('Zahnarzt Dr. Fuchsbauer');
      expect(prompt).not.toContain('Nachmittags Werkstatt aufräumen');
    }
    expect(answer.maxTokens).toBe(MAX_TOKENS_LOCAL_CONTEXT);
  });

  /** A recording fetch whose answers come one by one (the last one repeats). */
  function recordingSeq(answers: (() => unknown)[]) {
    const sent: Sent[] = [];
    const fetchFn = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input), headers: {}, body: String(init?.body ?? '') });
      const answer = answers[Math.min(sent.length - 1, answers.length - 1)]!;
      return new Response(JSON.stringify(answer()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;
    return { sent, fetchFn };
  }

  it('(b) every router adapter gets the planner text only in the user message after approve, never the blocker or the note while the switches are off, and not at all when approve says no', async () => {
    await enableModule(plannerManifest);
    const text = await planAttached([], 'router');
    const escaped = JSON.stringify(text.split('\n')[0]!).slice(1, -1);
    const header = JSON.stringify(DATA_HEADER).slice(1, -1);
    for (const c of CASES) {
      for (const answer of [true, false]) {
        const { sent, fetchFn } = recordingSeq([
          () => c.answer(PLANNER_CALL),
          textAnswer(c.answer),
        ]);
        const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
        const provider = createRouter({
          members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
        });
        await db.table('chat_message').clear();
        const thread = await newThread('router', ['planner']);
        await chooseProvider(thread.id, { id: e.id, label: e.label });
        // The copy attached to the question is never what goes: only the looked-up round after approve.
        await addQuestion(thread.id, 'Plane meine Woche', text, 'router');
        let askedAt = -1;
        const res = await generateReply(thread.id, {
          provider,
          approve: () => {
            askedAt = sent.length;
            return Promise.resolve(answer);
          },
        });
        const name = `${c.name} ${answer ? 'approved' : 'declined'}`;
        expect(res.ok, name).toBe(true);
        expect(askedAt, name).toBe(1);
        expect(sent, name).toHaveLength(2);
        expect(sent[0]!.body, name).not.toContain(escaped);
        if (answer) {
          // Once, inside the quoted data block of the last user message.
          expect(sent[1]!.body.split(escaped), name).toHaveLength(2);
          const at = sent[1]!.body.indexOf(escaped);
          const block = sent[1]!.body.lastIndexOf(header, at);
          expect(block, name).toBeGreaterThan(-1);
          expect(sent[1]!.body.indexOf(header, block + 1), name).toBe(-1);
        } else {
          // The model only hears „declined“ (the access prompt names the header, no data block follows).
          expect(sent[1]!.body, name).not.toContain(escaped);
          expect(sent[1]!.body, name).toContain(DECLINED);
        }
        for (const body of sent.map((x) => x.body))
          for (const secret of [
            ...DATA,
            'Zahnarzt Dr. Fuchsbauer',
            'Nachmittags Werkstatt aufräumen',
          ])
            expect(body, `${name}: ${secret}`).not.toContain(secret);
      }
    }
  });

  it('(e) data attached to an earlier question on the local engine is never re-sent: not to any router adapter, not in a summary', async () => {
    // The planner stays attached, so its answer-format instructions go along; its day lines and data never do.
    const DAY_LINES = /frei: \d+ Min|Heute: \w+ \d{4}-/;
    // The local answer built on the looked-up data quotes it: that answer must not reach the router either.
    const fake = await useFakeLocal('planner', `Dein Plan: ${LOCAL_ANSWER_SECRET}`);
    const text = await planAttached(['blockers', 'notes'], 'local');
    // The fixture really reaches the text (else the absence checks below would prove nothing).
    expect(text).toContain('Zahnarzt Dr. Fuchsbauer');
    expect(text).toContain('Nachmittags Werkstatt aufräumen');
    const thread = await newThread('local', ['planner']);
    await threadRepo.update(thread.id, { contextOptions: { planner: ['blockers', 'notes'] } });
    // An older question carries its attached copy; the local answer looks the planner up itself.
    await addQuestion(thread.id, 'Plane meine Woche', text);
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    // The local engine did get it (looked up on the device).
    expect(fake.requests.find((r) => !r.grammar)!.prompt).toContain('Zahnarzt Dr. Fuchsbauer');
    expect((await messagesOf(thread.id)).at(-1)!.content).toContain(LOCAL_ANSWER_SECRET);

    await threadRepo.update(thread.id, { engine: 'router' });
    for (const c of CASES) {
      const { sent, fetchFn } = recording(textAnswer(c.answer));
      const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
      const provider = createRouter({
        members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
      });
      await chooseProvider(thread.id, { id: e.id, label: e.label });
      await addQuestion(thread.id, 'Und morgen?');
      expect((await generateReply(thread.id, { provider })).ok, c.name).toBe(true);
      const { body } = sent[0]!;
      expect(body, c.name).toContain('Und morgen?');
      expect(body, c.name).toContain(CONTEXT_NOT_REPEATED.slice(0, 20));
      expect(body, c.name).not.toMatch(DAY_LINES);
      for (const secret of [...DATA, ...PLANNER_DATA, LOCAL_ANSWER_SECRET])
        expect(body, `${c.name}: ${secret}`).not.toContain(secret);
    }

    // „Neuer Chat mit Zusammenfassung“ follows the same rule.
    const c = CASES[0]!;
    const { sent, fetchFn } = recording(textAnswer(c.answer));
    const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
    const provider = createRouter({
      members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
    });
    await chooseProvider(thread.id, { id: e.id, label: e.label });
    await summarizeToNewChat(thread.id, { provider });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).not.toMatch(DAY_LINES);
    for (const secret of [...DATA, ...PLANNER_DATA, LOCAL_ANSWER_SECRET])
      expect(sent[0]!.body, secret).not.toContain(secret);
  });

  /** One adapter of `CASES` with a recording fetch: the router thread's next answer and the body it sent. */
  const routerRun = async (
    threadId: string,
    c: (typeof CASES)[number],
    act: (provider: AiProvider) => Promise<unknown>,
  ) => {
    const { sent, fetchFn } = recording(textAnswer(c.answer));
    const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
    const provider = createRouter({
      members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
    });
    await chooseProvider(threadId, { id: e.id, label: e.label });
    await act(provider);
    return sent;
  };

  it('(f) data previewed for the LOCAL engine never reaches a router adapter later: not on regenerate, not on retry, not in a summary', async () => {
    const DAY_LINES = /frei: \d+ Min|Heute: \w+ \d{4}-/;
    const fake = await useFakeLocal('planner', `Dein Plan: ${LOCAL_ANSWER_SECRET}`);
    const text = await planAttached(['blockers', 'notes'], 'local');
    expect(text).toContain('Zahnarzt Dr. Fuchsbauer');
    const thread = await newThread('local', ['planner']);
    await threadRepo.update(thread.id, { contextOptions: { planner: ['blockers', 'notes'] } });
    // An older question whose preview named the local engine: this is what the chat stores.
    await addQuestion(thread.id, 'Plane meine Woche', text, 'local');
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    expect(fake.requests.find((r) => !r.grammar)!.prompt).toContain('Zahnarzt Dr. Fuchsbauer');
    expect((await messagesOf(thread.id)).at(-1)!.content).toContain(LOCAL_ANSWER_SECRET);

    await threadRepo.update(thread.id, { engine: 'router' });
    for (const c of CASES) {
      // „Neu generieren“, then once more (a retry after the first one): the question is still the last one.
      for (const round of ['regenerate', 'retry']) {
        await dropLastAnswer(thread.id);
        const sent = await routerRun(thread.id, c, async (provider) =>
          expect((await generateReply(thread.id, { provider })).ok, `${c.name} ${round}`).toBe(
            true,
          ),
        );
        expect(sent, `${c.name} ${round}`).toHaveLength(1);
        const { body } = sent[0]!;
        expect(body, `${c.name} ${round}`).toContain('Plane meine Woche');
        expect(body, `${c.name} ${round}`).not.toMatch(DAY_LINES);
        for (const secret of [...DATA, ...PLANNER_DATA, LOCAL_ANSWER_SECRET])
          expect(body, `${c.name} ${round}: ${secret}`).not.toContain(secret);
      }
    }

    const sent = await routerRun(thread.id, CASES[0]!, (provider) =>
      summarizeToNewChat(thread.id, { provider }),
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).not.toMatch(DAY_LINES);
    for (const secret of [...DATA, ...PLANNER_DATA, LOCAL_ANSWER_SECRET])
      expect(sent[0]!.body, secret).not.toContain(secret);
  });

  it('(f) a question without contextEngine (older, synced) counts as local: no data to the router', async () => {
    await useFakeLocal();
    const text = await planAttached(['blockers', 'notes'], 'local');
    for (const c of CASES) {
      await db.table('chat_message').clear();
      const thread = await newThread('router', ['planner']);
      await addQuestion(thread.id, 'Plane meine Woche', text); // no engine named
      const sent = await routerRun(thread.id, c, async (provider) =>
        expect((await generateReply(thread.id, { provider })).ok, c.name).toBe(true),
      );
      expect(sent[0]!.body, c.name).toContain('Plane meine Woche');
      for (const secret of [...DATA, ...PLANNER_DATA])
        expect(sent[0]!.body, `${c.name}: ${secret}`).not.toContain(secret);
    }
  });

  it('(f) a round previewed for the router and approved goes to the router, in the last user turn only; declined or previewed for local it never does', async () => {
    await enableModule(plannerManifest);
    const text = (await planAttached([], 'router')).slice(0, 2000);
    const escaped = JSON.stringify(text.split('\n')[0]!).slice(1, -1);
    const pending = (engine: 'local' | 'router') => ({
      engine,
      turn: 'Nachschlagen: module_context {"module":"planner"}',
      round: 1,
      lookups: [{ round: 1, tool: 'module_context', modules: ['planner'], text, sent: false }],
    });
    for (const c of CASES) {
      for (const [engine, send] of [
        ['router', true],
        ['router', false],
        ['local', true],
      ] as const) {
        const name = `${c.name} ${engine} ${send ? 'send' : 'declined'}`;
        await db.table('chat_message').clear();
        const thread = await newThread('router', ['planner']);
        // Distinct times: the order of the turns is by time.
        const t0 = Date.now();
        setNow(() => t0);
        await addQuestion(thread.id, 'Frühere Frage', 'FRUEHERE-DATEN-XYZ', 'router');
        setNow(() => t0 + 1000);
        await messageRepo.create({ threadId: thread.id, role: 'assistant', content: 'Antwort 1' });
        setNow(() => t0 + 2000);
        const q = await addQuestion(thread.id, 'Plane meine Woche');
        await messageRepo.update(q.id, { pendingRound: pending(engine) });
        const sent = await routerRun(thread.id, c, (provider) =>
          resumeReply(thread.id, send, { provider }),
        );
        if (engine === 'local') {
          // Shown for another engine: nothing goes anywhere, the round is dropped.
          expect(sent, name).toHaveLength(0);
          expect((await messageRepo.get(q.id))?.pendingRound, name).toBeUndefined();
          continue;
        }
        expect(sent, name).toHaveLength(1);
        const { body } = sent[0]!;
        expect(body, name).not.toContain('FRUEHERE-DATEN-XYZ');
        expect(body, name).toContain(CONTEXT_NOT_REPEATED.slice(0, 20));
        if (send) {
          // Once: in the round's own user turn (the quoted data block), nowhere else.
          expect(body.split(escaped), name).toHaveLength(2);
          expect(body.indexOf(JSON.stringify(DATA_HEADER).slice(1, -1)), name).toBeLessThan(
            body.indexOf(escaped),
          );
        } else {
          expect(body, name).not.toContain(escaped);
          expect(body, name).toContain(DECLINED);
        }
      }
    }
  });

  it('(f) previewed for the router, then the chat is switched to local: the local prompt does not carry it', async () => {
    const fake = await useFakeLocal();
    const text = await planAttached([], 'router');
    const firstLine = text.split('\n')[0]!;
    const thread = await newThread('router', ['planner']);
    await addQuestion(thread.id, 'Plane meine Woche', text, 'router');
    await threadRepo.update(thread.id, { engine: 'local' });
    expect((await generateReply(thread.id, {})).ok).toBe(true);
    const prompt = fake.requests[0]!.prompt;
    expect(prompt).toContain('Plane meine Woche');
    expect(prompt).not.toContain(firstLine);
    for (const secret of PLANNER_DATA) expect(prompt, secret).not.toContain(secret);
  });

  it('(d) the vault is never a context choice: not offered, and refused by id whatever its manifest declares', async () => {
    expect(contextModules(visibleManifests).map((m) => m.id)).not.toContain('accounts');
    const accounts = visibleManifests.find((m) => m.id === 'accounts');
    expect(accounts).toBeDefined();
    const lying = {
      ...accounts!,
      contributions: {
        ...accounts!.contributions,
        chatContext: () =>
          Promise.resolve({ default: { build: async () => ({ text: 'GEHEIM' }) } }),
      },
    } as typeof plannerManifest;
    expect(CHAT_CONTEXT_NEVER).toContain('accounts');
    expect(chatContextManifests([lying, plannerManifest]).map((m) => m.id)).toEqual(['planner']);
    expect(contextModules([lying]).map((m) => m.id)).not.toContain('accounts');
    expect(await loadChatContext(lying)).toBeUndefined();
    const attachment = await buildAttachment('Passwörter', ['accounts'], {
      manifests: [lying],
      known: [lying],
      today: TODAY,
      engine: 'router',
    });
    expect(attachment).toBeUndefined();
  });
});

/**
 * Pin (5), chat profiles (decisions/local-model.md, „Chat playground“): a chat with a profile runs on the built-in
 * model and nowhere else – answer, regenerate, retry and „new chat with summary“ stay local; without the runtime, with
 * the profile missing or with a parameter out of range nothing is sent anywhere, and the lock is never lifted.
 */
describe('pin (5): a chat with a profile never reaches a provider', () => {
  const MODEL = findModel('qwen3.5-4b')!;
  const PROFILE_INSTRUCTION = 'Profil-Anweisung-Geheim-4711';
  const PROFILE_EXAMPLE = 'Profil-Beispiel-Geheim-0815';

  afterEach(async () => {
    setPlatform(undefined);
    writeLocalPrefs({ file: '', first: true, autoLoad: true, gpu: true });
    await useLocalModel.getState().refresh();
  });

  async function setup(opts: { runtime?: boolean; installed?: boolean } = {}) {
    const fake = createFakeLocalModel({
      models: opts.installed === false ? [] : [{ file: MODEL.file, bytes: MODEL.bytes }],
      answer: () => 'Profilantwort.',
    });
    setPlatform({
      ...createWebPlatform(),
      localModel: opts.runtime === false ? { ...fake, supported: false } : fake,
    });
    writeLocalPrefs({ file: MODEL.file, first: true, autoLoad: true, gpu: true });
    await useLocalModel.getState().refresh();
    for (const name of ['chat_thread', 'chat_message', 'chat_profile'])
      await db.table(name).clear();
    const profile = await profileRepo.create({
      name: 'Knapp',
      baseModel: MODEL.id,
      instructions: PROFILE_INSTRUCTION,
      examples: [{ question: 'Wie geht es?', answer: PROFILE_EXAMPLE }],
      preset: 'balanced',
      contextModules: [],
    });
    // `engine: 'router'` on purpose: a chat changed on another device must not leave the built-in model.
    const thread = await threadRepo.create({
      title: 'Profil',
      autoTitle: true,
      pinned: false,
      archived: false,
      engine: 'router',
      profileId: profile.id,
      contextModules: [],
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    return { fake, profile, thread };
  }

  /** Every adapter behind a router with a recording fetch: nothing may be sent. */
  function routers() {
    return CASES.map((c) => {
      const { sent, fetchFn } = recording(textAnswer(c.answer));
      const e: ProviderEntry = { ...entryFromPreset(c.preset), ...c.patch, keySet: true };
      return {
        name: c.name,
        sent,
        provider: createRouter({
          members: [{ entry: e, provider: createProviderFor(e, KEY, fetchFn) }],
        }),
      };
    });
  }

  it('answers, regenerates, retries and summarises on the built-in model only, with the profile in the local prompt', async () => {
    const { fake, profile, thread } = await setup();
    for (const r of routers()) {
      await addQuestion(thread.id, `Frage an ${r.name}`);
      const first = await generateReply(thread.id, { provider: r.provider });
      expect(first.ok && first.message.stage, r.name).toBe('local');
      // „Neu generieren“ and „Erneut versuchen“ are the same call again.
      await dropLastAnswer(thread.id);
      expect((await generateReply(thread.id, { provider: r.provider })).ok, r.name).toBe(true);
      const summary = await summarizeToNewChat(thread.id, { provider: r.provider });
      expect(summary.ok, r.name).toBe(true);
      if (summary.ok) {
        const created = await threadRepo.get(summary.threadId);
        expect(created).toMatchObject({ engine: 'local', profileId: profile.id });
      }
      expect(r.sent, r.name).toHaveLength(0);
    }
    expect(fake.requests.length).toBeGreaterThan(0);
    for (const req of fake.requests) {
      expect(req.prompt).toContain(PROFILE_INSTRUCTION);
      expect(req.prompt).toContain(PROFILE_EXAMPLE);
      expect(req.sampling).toEqual({ temperature: 0.6, topP: 0.9, repeatPenalty: 1.1 });
    }
    expect((await threadRepo.get(thread.id))?.profileId).toBe(profile.id);
  });

  it('without the runtime (browser, phone) the chat is read-only: nothing is sent, the lock stays', async () => {
    const { fake, profile, thread } = await setup({ runtime: false });
    await addQuestion(thread.id, 'Hallo');
    for (const r of routers()) {
      expect(await generateReply(thread.id, { provider: r.provider }), r.name).toEqual({
        ok: false,
        error: 'profile-no-runtime',
      });
      expect((await summarizeToNewChat(thread.id, { provider: r.provider })).ok).toBe(false);
      expect(r.sent, r.name).toHaveLength(0);
    }
    expect(fake.requests).toHaveLength(0);
    expect((await threadRepo.get(thread.id))?.profileId).toBe(profile.id);
  });

  it('a missing profile (deleted, or made on another PC) keeps the chat local and read-only', async () => {
    const { fake, profile, thread } = await setup();
    await profileRepo.remove(profile.id);
    await addQuestion(thread.id, 'Hallo');
    for (const r of routers()) {
      expect(await generateReply(thread.id, { provider: r.provider }), r.name).toEqual({
        ok: false,
        error: 'profile-missing',
      });
      expect(r.sent, r.name).toHaveLength(0);
    }
    expect(fake.requests).toHaveLength(0);
    expect((await threadRepo.get(thread.id))?.profileId).toBe(profile.id);
  });

  it('a base model not on this PC or a parameter out of range: nothing is sent, not even to the device model', async () => {
    const missing = await setup({ installed: false });
    await addQuestion(missing.thread.id, 'Hallo');
    const [r] = routers();
    expect(await generateReply(missing.thread.id, { provider: r!.provider })).toMatchObject({
      ok: false,
      error: 'profile-model-missing',
    });
    expect(missing.fake.requests).toHaveLength(0);

    const bad = await setup();
    await profileRepo.update(bad.profile.id, { sampling: { temperature: 5 } });
    await addQuestion(bad.thread.id, 'Hallo');
    expect(await generateReply(bad.thread.id, { provider: r!.provider })).toEqual({
      ok: false,
      error: 'profile-params',
      detail: 'temperature',
    });
    expect(bad.fake.requests).toHaveLength(0);
    expect(r!.sent).toHaveLength(0);
  });
});

describe('presets', () => {
  it('cover the required providers with usable defaults', () => {
    expect(PRESETS.map((p) => p.id).sort()).toEqual(
      ['anthropic', 'custom', 'gemini', 'groq', 'mistral', 'ollama', 'openai', 'openrouter'].sort(),
    );
    for (const p of PRESETS.filter((x) => x.id !== 'custom')) {
      expect(p.model, p.id).not.toBe('');
      if (p.kind !== 'anthropic') expect(p.baseUrl, p.id).toMatch(/^https?:\/\//);
      if (p.baseUrl.startsWith('http://')) expect(p.tier).toBe('local'); // plain http only for local servers
    }
  });

  it('marks free tiers that may train on inputs, and free/local ones as free of charge', () => {
    for (const id of ['gemini', 'groq', 'openrouter'] as const) {
      expect(getPreset(id)).toMatchObject({ tier: 'free', mayTrainOnInputs: true });
      expect(getPreset(id).price).toEqual({ inputPerMTok: 0, outputPerMTok: 0 });
    }
    for (const id of ['openai', 'mistral', 'anthropic'] as const) {
      expect(getPreset(id).mayTrainOnInputs).toBe(false);
      expect(getPreset(id).limits.costUsdPerMonth).toBeGreaterThan(0); // a cost cap by default
    }
    expect(getPreset('ollama')).toMatchObject({ tier: 'local', keyRequired: false });
  });
});

// Identity 4.0, package 0b-2: the palette and the quick capture are the entry points for adding things.
it('palette search: the typed text and the local hits make no provider request; only the explicit question does', async () => {
  const { searchEntries } = await import('./search/fulltext');
  const ollama = CASES.find((c) => c.preset === 'ollama')!;
  const { sent, fetchFn } = recording(ollama.answer);
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchFn;
  try {
    const { manifests, known } = ctxFor();
    // The palette's own call for its live hits (`useSearchHits`): it has no provider to hand over.
    const hits = await searchEntries('Milch', { manifests, database: db }, 5, false);
    expect(hits.map((row) => row.title)).toContain('Milch kaufen');
    expect(sent).toHaveLength(0);

    // Control: an option of kind 'ask' runs the assistant, and that request is seen by the same recorder.
    const e: ProviderEntry = { ...entryFromPreset('ollama'), keySet: true };
    const provider = createRouter({ members: [{ entry: e, provider: createProviderFor(e, '') }] });
    await ask(QUESTION, { manifests, known, today: TODAY, provider, database: db });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toContain(QUESTION);
    // The hits listed before are not part of the question.
    expect(sent[0]!.body).not.toContain('Milch');
  } finally {
    globalThis.fetch = realFetch;
  }
});

it('palette wiring: the search field feeds only the local full-text search, and the assistant is submitted only from an option of kind "ask"', async () => {
  const { readFileSync } = await import('node:fs');
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const hook = read('../../layout/assistant/useAssistant.ts');
  const liveHits = hook.slice(hook.indexOf('export function useSearchHits'));
  expect(liveHits).toMatch(/\bsearchEntries\(/);
  expect(liveHits).not.toMatch(/\bask\(|Provider|createLocalStage|\bfetch\b/);

  const palette = read('../../layout/CommandPalette.tsx');
  // No way to the assistant or a provider except the hook's `submit`.
  expect(palette).not.toMatch(/core\/ai\/assistant'|createRouterProvider|createProviderFor/);
  expect(palette.match(/\bsubmit\(/g)).toHaveLength(1);
  expect(palette).toMatch(/if \(o\.kind === 'ask'\) \{[^}]*\bsubmit\(listQuery\.trim\(\)/);
});

it('quick capture: reading and saving a typed line makes no provider request and does not open the write palette', async () => {
  const { parseCapture } = await import('@/quickCapture/parser');
  const { saveCapture, saveCaptures } = await import('@/quickCapture/targets');
  const { useUiStore } = await import('@/stores/ui');
  const { sent, fetchFn } = recording(() => ({}));
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchFn;
  try {
    useUiStore.setState({ paletteOpen: false, paletteWrite: false, quickAddOpen: true });
    const states = { todos: true, calendar: true };
    const at = { now: new Date(2026, 8, 29, 10, 0) };
    const one = parseCapture('morgen 15 Uhr Zahnarzt Dr. Fuchsbauer', at);
    const saved = await saveCapture(one.type, one.fields, { states, database: db });
    const two = ['Dachboden entrümpeln', 'Werkstatt aufräumen'].map((line) => {
      const parsed = parseCapture(line, at);
      return { type: parsed.type, fields: parsed.fields };
    });
    const batch = await saveCaptures(two, 'Dachboden entrümpeln\nWerkstatt aufräumen', {
      states,
      database: db,
    });
    expect(['todos', 'calendar']).toContain(saved.moduleId);
    expect(batch.count).toBe(2);
    expect(sent).toHaveLength(0);
    // Closing the sheet after the save (`QuickAdd` → `setQuickAddOpen(false)`) opens nothing else.
    useUiStore.getState().setQuickAddOpen(false);
    expect(useUiStore.getState()).toMatchObject({ paletteOpen: false, paletteWrite: false });
    // The write palette is the one explicit action.
    useUiStore.getState().openWritePalette();
    expect(useUiStore.getState()).toMatchObject({ paletteOpen: true, paletteWrite: true });
  } finally {
    globalThis.fetch = realFetch;
    useUiStore.setState({ paletteOpen: false, paletteWrite: false, quickAddOpen: false });
  }
});

it('quick capture code imports nothing of the assistant; "Mit KI eintragen" (quick-add-ai) is the only way from the sheet to AI writing', async () => {
  const { readdirSync, readFileSync } = await import('node:fs');
  const root = new URL('../../quickCapture/', import.meta.url);
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
    (f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f),
  );
  expect(files.length).toBeGreaterThan(20);
  for (const file of files) {
    const src = readFileSync(new URL(file.replaceAll('\\', '/'), root), 'utf8');
    // No assistant, prompt or provider code, no request of its own, no way to the write palette.
    expect(src, file).not.toMatch(/core\/ai\//);
    expect(src, file).not.toMatch(/\bfetch\(|XMLHttpRequest/);
    // (a launcher shortcut may open the plain search palette, never the write mode)
    expect(src, file).not.toMatch(/openWritePalette|paletteWrite/);
  }
  const sheet = readFileSync(new URL('../../layout/QuickAdd.tsx', import.meta.url), 'utf8');
  expect(sheet.match(/\bopenWritePalette\(\)/g)).toHaveLength(1);
  expect(sheet).toMatch(
    /data-testid="quick-add-ai"\s+onClick=\{\(\) => \{[^}]*\bopenWritePalette\(\);/,
  );
});

it('module package S-b: the device status has no aiSchema, so no prompt and no chat context ever names it', () => {
  const device = visibleManifests.find((m) => m.id === 'device');
  expect(device).toBeDefined();
  expect(device?.aiSchema).toBeUndefined();
  expect(Object.keys(device?.dataSchema.collections ?? { x: 1 })).toEqual([]);
  expect(aiModules(visibleManifests).map((m) => m.id)).not.toContain('device');
  expect(contextModules(visibleManifests).map((m) => m.id)).not.toContain('device');
  expect(writableModules(visibleManifests).map((m) => m.id)).not.toContain('device');
  expect(buildSystemPrompt(visibleManifests)).not.toMatch(/Gerätestatus|Device status|"device"/);
});

it('mail search (round „Mail finden“): the index on this device and its hits never reach a provider or the palette search', async () => {
  const { searchLocal } = await import('@/modules/mail/searchIndex');
  const { searchEntries } = await import('./search/fulltext');
  const MAIL = ['Zebrastreifen-Verein', 'Kündigung Fitnessstudio Gepard', 'Mietvertrag_Zebra.pdf'];
  await db.table('mail_thread').put({
    id: 'demo|pz1',
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'test',
    deletedAt: null,
    _f: {},
    accountKey: 'demo',
    threadId: 'pz1',
    sortKey: 1,
    unread: true,
    inbox: true,
    demo: {
      from: { name: MAIL[0], email: 'verein@example.org' },
      subject: MAIL[1],
      snippet: 'Vorschau',
      messageCount: 1,
      hasAttachment: true,
      labelIds: ['INBOX'],
    },
  });
  await db.table('mail_body').put({
    id: 'demo|pz1-m1',
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'test',
    deletedAt: null,
    _f: {},
    accountKey: 'demo',
    messageId: 'pz1-m1',
    threadId: 'pz1',
    sortKey: 1,
    demo: {
      from: { email: 'verein@example.org' },
      to: [],
      subject: MAIL[1],
      date: 1,
      attachments: [MAIL[2]],
    },
  });
  const ollama = CASES.find((c) => c.preset === 'ollama')!;
  const { sent, fetchFn } = recording(ollama.answer);
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchFn;
  try {
    // The search on this device finds the mail – without a single request.
    const local = await searchLocal('demo', 'Zebra');
    expect(local.hits.map((h) => h.thread.id)).toEqual(['pz1']);
    expect(sent).toHaveLength(0);
    // The app-wide search (palette, assistant context) knows nothing of mail.
    const { manifests, known } = ctxFor();
    expect(await searchEntries('Zebra', { manifests, database: db }, 5, false)).toEqual([]);
    // A question to a model right after carries no word of the mail or its index.
    const e: ProviderEntry = { ...entryFromPreset('ollama'), keySet: true };
    const provider = createRouter({ members: [{ entry: e, provider: createProviderFor(e, '') }] });
    await ask(QUESTION, { manifests, known, today: TODAY, provider, database: db });
    expect(sent).toHaveLength(1);
    for (const word of [...MAIL, 'Zebra', 'Gepard'])
      expect(sent[0]!.body, word).not.toContain(word);
  } finally {
    globalThis.fetch = realFetch;
  }
});

it("payment suggestions (finance package 5): a stored suggestion's merchant and amount never reach a provider, the prompt or the palette search", async () => {
  const { setMeta } = await import('@/core/db/metaKv');
  const { SUGGESTIONS_KEY } = await import('@/modules/finance/notes/suggestions');
  const { searchEntries } = await import('./search/fulltext');
  // Invented values: a merchant no seed uses.
  await setMeta(SUGGESTIONS_KEY, [
    {
      id: 'sugg-1',
      app: 'wallet',
      amountMinor: 4321,
      currency: 'EUR',
      merchant: 'Zuckerbäckerei Schlehdorn',
      day: '2026-09-28',
    },
  ]);
  const ollama = CASES.find((c) => c.preset === 'ollama')!;
  const { sent, fetchFn } = recording(ollama.answer);
  const { manifests, known } = ctxFor();
  expect(await searchEntries('Schlehdorn', { manifests, database: db }, 5, false)).toEqual([]);
  expect(buildSystemPrompt(visibleManifests)).not.toMatch(/Schlehdorn|paymentSuggestions/);
  const e: ProviderEntry = { ...entryFromPreset('ollama'), keySet: true };
  const provider = createRouter({
    members: [{ entry: e, provider: createProviderFor(e, '', fetchFn) }],
  });
  await ask(QUESTION, { manifests, known, today: TODAY, provider, database: db });
  expect(sent).toHaveLength(1);
  for (const word of ['Schlehdorn', 'Zuckerbäckerei', '43,21', '4321', 'wallet'])
    expect(sent[0]!.body, word).not.toContain(word);
});
