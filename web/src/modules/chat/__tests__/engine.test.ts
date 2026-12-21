// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getLocalPrefs, writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { LOCAL_MODELS } from '@/core/ai/local/catalogue';
import { switchAiOff, switchAiOn } from '@/core/ai/switch';
import {
  AiError,
  type AiProvider,
  type CompletionRequest,
  type CompletionResult,
} from '@/core/ai/providers/types';
import { setPlatform } from '@/core/platform';
import { setNow } from '@/core/time/now';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import {
  addQuestion,
  deleteThread,
  dropLastAnswer,
  editQuestion,
  generateReply,
  messagesOf,
} from '../engine';
import { messageRepo, threadRepo } from '../repo';
import type { Thread } from '../schema';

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

function provider(answer = 'Antwort **fett**'): AiProvider & { seen: CompletionRequest[] } {
  const seen: CompletionRequest[] = [];
  return {
    id: 'router',
    model: 'test-model',
    seen,
    async complete(req) {
      seen.push(req);
      return {
        toolCalls: [],
        text: answer,
        usage: { inputTokens: 40, outputTokens: 10 },
        model: 'test-model',
        providerId: 'p1',
        costUsd: 0.001,
      };
    },
  };
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage']) await db.table(name).clear();
  localStorage.clear();
});
afterEach(() => {
  setPlatform(undefined);
  setNow();
});

describe('chat engine', () => {
  it('answers through the router with history, stores the answer and counts usage', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Erste Frage');
    const p = provider();
    expect((await generateReply(thread.id, { provider: p })).ok).toBe(true);
    await addQuestion(thread.id, 'Zweite Frage');
    await generateReply(thread.id, { provider: p });

    const second = p.seen[1]!;
    // No module is visible: only the tools that carry no user data (the access layer's help and links).
    expect(second.tools.map((t) => t.name).sort()).toEqual(['app_help', 'open']);
    expect(second.history?.map((h) => h.role)).toEqual(['user', 'assistant']);
    expect(second.user).toContain('Frage: Zweite Frage');

    const stored = await threadRepo.get(thread.id);
    expect(stored?.title).toBe('Erste Frage'); // automatic title from the first message
    expect(stored?.tokensIn).toBe(80);
    expect(stored?.costUsd).toBeCloseTo(0.002);
    const usage = await db.table('_aiUsage').toArray();
    expect(usage.every((u) => u.stage === 'cloud' && u.provider === 'p1')).toBe(true);
    expect((await messagesOf(thread.id)).map((m) => m.role)).toEqual([
      'user',
      'assistant',
      'user',
      'assistant',
    ]);
  });

  it('does not answer while "KI abschalten" is on, whichever engine the chat has', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    const p = provider();
    await switchAiOff('device');
    try {
      expect(await generateReply(thread.id, { provider: p })).toEqual({
        ok: false,
        error: 'ai-off',
      });
      expect(p.seen).toHaveLength(0);
      const local = await threadRepo.create({ ...base, engine: 'local' });
      await addQuestion(local.id, 'Frage');
      expect(await generateReply(local.id, {})).toEqual({ ok: false, error: 'ai-off' });
    } finally {
      await switchAiOn();
    }
    expect((await generateReply(thread.id, { provider: p })).ok).toBe(true);
  });

  it('asks for a long answer by default (thinking needs room) and keeps a chosen length', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    const p = provider();
    await generateReply(thread.id, { provider: p });
    expect(p.seen[0]!.maxTokens).toBe(16_000);
    const short = await threadRepo.create({ ...base, maxTokens: 2048 });
    await addQuestion(short.id, 'Frage');
    await generateReply(short.id, { provider: p });
    expect(p.seen[1]!.maxTokens).toBe(2048);
  });

  it('a cut-off answer without text is "truncated"; with text it is stored and marked', async () => {
    const cut = (text: string): AiProvider => ({
      id: 'router',
      model: 'm',
      complete: async (): Promise<CompletionResult> => ({
        toolCalls: [],
        text,
        truncated: true,
        usage: { inputTokens: 5, outputTokens: 16_000 },
        model: 'claude-opus-5-5',
        providerId: 'p1',
      }),
    });
    const thread = await threadRepo.create({ ...base, model: 'claude-opus-5-5' });
    await addQuestion(thread.id, 'Frage');
    expect(await generateReply(thread.id, { provider: cut('') })).toEqual({
      ok: false,
      error: 'truncated',
      model: 'claude-opus-5-5',
    });
    expect(await messagesOf(thread.id)).toHaveLength(1); // nothing stored
    const result = await generateReply(thread.id, { provider: cut('Halbe Antwort') });
    expect(result.ok && result.message.truncated).toBe(true);
  });

  it('passes status, request id, retry-after and the asked model of a failure on', async () => {
    const failing: AiProvider = {
      id: 'router',
      model: 'm',
      complete: () =>
        Promise.reject(
          new AiError('model-not-found', 'model: claude-nope', {
            status: 404,
            requestId: 'req_9',
          }),
        ),
    };
    const thread = await threadRepo.create({ ...base, model: 'claude-nope' });
    await addQuestion(thread.id, 'Frage');
    expect(await generateReply(thread.id, { provider: failing })).toEqual({
      ok: false,
      error: 'model-not-found',
      detail: 'model: claude-nope',
      status: 404,
      requestId: 'req_9',
      model: 'claude-nope',
    });
  });

  it('keeps a renamed title and reports a missing provider without storing anything', async () => {
    const thread = await threadRepo.create({ ...base, title: 'Mein Titel', autoTitle: false });
    await addQuestion(thread.id, 'Hallo');
    const result = await generateReply(thread.id, {});
    expect(result).toEqual({ ok: false, error: 'no-engine' });
    expect(await messagesOf(thread.id)).toHaveLength(1);
    await generateReply(thread.id, { provider: provider() });
    expect((await threadRepo.get(thread.id))?.title).toBe('Mein Titel');
  });

  it('answers with the local model: 0 cost, stage local, no provider involved', async () => {
    const entry = LOCAL_MODELS[0]!;
    const fake = createFakeLocalModel({
      models: [{ file: entry.file, bytes: entry.bytes }],
      answer: () => 'Lokale Antwort',
    });
    setPlatform({ ...createWebPlatform(), localModel: fake });
    writeLocalPrefs({ file: entry.file, first: true, autoLoad: true });
    await useLocalModel.getState().refresh();
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Hallo lokal');
    const result = await generateReply(thread.id, {});
    expect(result.ok && result.message.stage).toBe('local');
    expect(fake.requests[0]!.prompt).toContain('Hallo lokal');
    expect(fake.requests[0]!.grammar).toBeUndefined();
    const usage = await db.table('_aiUsage').toArray();
    expect(usage).toHaveLength(1);
    expect(usage[0]).toMatchObject({ stage: 'local', provider: 'local-model' });
    expect((await threadRepo.get(thread.id))?.costUsd).toBe(0);
  });

  it('local engine without a ready model fails cleanly', async () => {
    setPlatform({ ...createWebPlatform(), localModel: createFakeLocalModel() });
    const thread = await threadRepo.create({ ...base, engine: 'local' });
    await addQuestion(thread.id, 'Hallo');
    expect(await generateReply(thread.id, {})).toEqual({ ok: false, error: 'local-unavailable' });
  });

  describe('model of a local chat', () => {
    const [device, own] = LOCAL_MODELS;

    async function askLocal(installed: (typeof device)[], localModel: string | undefined) {
      const fake = createFakeLocalModel({
        models: installed.map((m) => ({ file: m!.file, bytes: m!.bytes })),
        answer: () => 'Lokale Antwort',
      });
      setPlatform({ ...createWebPlatform(), localModel: fake });
      writeLocalPrefs({ file: device!.file, first: true, autoLoad: true });
      await useLocalModel.getState().refresh();
      const thread = await threadRepo.create({ ...base, engine: 'local', localModel });
      await addQuestion(thread.id, 'Hallo lokal');
      const result = await generateReply(thread.id, {});
      return { result, loaded: (await fake.status()).loaded?.file };
    }

    it('uses the model of the chat when it is installed, the device default stays chosen', async () => {
      const { result, loaded } = await askLocal([device, own], own!.id);
      expect(result.ok && result.message.model).toBe(own!.label);
      expect(loaded).toBe(own!.file);
      expect(getLocalPrefs().file).toBe(device!.file);
    });

    it('falls back to the device default when the chat model is not installed here', async () => {
      const { result, loaded } = await askLocal([device], own!.id);
      expect(result.ok && result.message.model).toBe(device!.label);
      expect(loaded).toBe(device!.file);
    });

    it('uses the device default for a chat without its own model', async () => {
      const { result } = await askLocal([device, own], undefined);
      expect(result.ok && result.message.model).toBe(device!.label);
    });
    it('answers with an own GGUF file in its chosen template, and not before one is chosen', async () => {
      const file = 'own-Mein-Modell.gguf';
      const fake = createFakeLocalModel({
        models: [
          { file: device!.file, bytes: device!.bytes },
          { file, bytes: 2 ** 31 },
        ],
        answer: () => 'Eigene Antwort',
      });
      setPlatform({ ...createWebPlatform(), localModel: fake });
      writeLocalPrefs({ file: device!.file, first: true, autoLoad: true, own: undefined });
      await useLocalModel.getState().refresh();
      const thread = await threadRepo.create({ ...base, engine: 'local', localModel: file });
      await addQuestion(thread.id, 'Hallo');
      // no template yet: the device default answers
      const before = await generateReply(thread.id, {});
      expect(before.ok && before.message.model).toBe(device!.label);

      writeLocalPrefs({ own: { [file]: { label: 'Mein Modell', template: 'llama3' } } });
      await addQuestion(thread.id, 'Noch einmal');
      const after = await generateReply(thread.id, {});
      expect(after.ok && after.message.model).toBe('Mein Modell');
      expect((await fake.status()).loaded?.file).toBe(file);
      expect(fake.requests.at(-1)?.prompt).toContain('<|start_header_id|>user<|end_header_id|>');
      expect(getLocalPrefs().file).toBe(device!.file);
    });
  });

  it('regenerate, edit and delete clean up the conversation', async () => {
    // A running clock: with the real one, all four messages can land in the same millisecond on a fast
    // machine, and then every question sorts before every answer (see `byTime`), not question/answer pairs.
    let t = 1_000;
    setNow(() => (t += 10));
    const thread = await threadRepo.create(base);
    const q1 = await addQuestion(thread.id, 'Eins');
    await generateReply(thread.id, { provider: provider('A1') });
    await addQuestion(thread.id, 'Zwei');
    await generateReply(thread.id, { provider: provider('A2') });

    await dropLastAnswer(thread.id);
    expect((await messagesOf(thread.id)).at(-1)?.content).toBe('Zwei');

    await editQuestion(thread.id, q1.id, 'Eins geändert', 1234);
    const after = await messagesOf(thread.id);
    expect(after.map((m) => m.content)).toEqual(['Eins geändert']);
    expect(after[0]!.editedAt).toBe(1234);

    await deleteThread(thread.id);
    expect(await messagesOf(thread.id)).toEqual([]);
    expect(await threadRepo.get(thread.id)).toBeUndefined();
    expect((await messageRepo.active().toArray()).length).toBe(0);
  });

  it('editing a question drops its attached data and the engine it was for (the last one, or an earlier one that becomes the last)', async () => {
    let t = 1_000;
    setNow(() => (t += 10));
    const thread = await threadRepo.create(base);
    const q1 = await addQuestion(thread.id, 'Eins', 'DATEN EINS', 'router');
    await messageRepo.create({ threadId: thread.id, role: 'assistant', content: 'A1' });
    const q2 = await addQuestion(thread.id, 'Zwei', 'DATEN ZWEI', 'local');
    await messageRepo.create({ threadId: thread.id, role: 'assistant', content: 'A2' });
    expect(q1.contextEngine).toBe('router');
    expect(q2.contextEngine).toBe('local');

    // The last question.
    await editQuestion(thread.id, q2.id, 'Zwei neu', 5000);
    const afterLast = (await messagesOf(thread.id)).find((m) => m.id === q2.id)!;
    expect(afterLast.content).toBe('Zwei neu');
    expect(afterLast.context).toBeUndefined();
    expect(afterLast.contextEngine).toBeUndefined();
    expect((await messagesOf(thread.id)).find((m) => m.id === q1.id)!.context).toBe('DATEN EINS');

    // An earlier one: everything after it goes, it becomes the last question and carries nothing.
    await editQuestion(thread.id, q1.id, 'Eins neu', 6000);
    const rest = await messagesOf(thread.id);
    expect(rest.map((m) => m.content)).toEqual(['Eins neu']);
    expect(rest[0]!.context).toBeUndefined();
    expect(rest[0]!.contextEngine).toBeUndefined();
    // Asking again sends no data on either engine.
    const p = provider();
    expect((await generateReply(thread.id, { provider: p })).ok).toBe(true);
    expect(p.seen[0]!.user).not.toContain('DATEN');
  });
});
