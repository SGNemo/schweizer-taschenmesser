// @vitest-environment jsdom
/**
 * Live answers (package 2): cloud pieces reach the view, each answer keeps model, effort, tokens,
 * cache share, cost and the thinking summary; stopping mid-stream stores nothing but keeps the pin;
 * "Mit anderem Modell neu generieren" changes the model of one answer, never the provider.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import {
  AiError,
  type AiProvider,
  type CompletionRequest,
  type CompletionResult,
} from '@/core/ai/providers/types';
import { addQuestion, dropLastAnswer, generateReply, messagesOf } from '../engine';
import { exportMarkdown } from '../logic';
import { threadRepo } from '../repo';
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

function streaming(
  result: Partial<CompletionResult> = {},
  opts: { abortAfterFirst?: boolean } = {},
): AiProvider & { seen: CompletionRequest[] } {
  const seen: CompletionRequest[] = [];
  return {
    id: 'router',
    model: 'm',
    seen,
    async complete(req) {
      seen.push(req);
      req.onToken?.('Hal');
      if (opts.abortAfterFirst) {
        throw new AiError('aborted', 'aborted', {
          reached: { providerId: 'p1', label: 'Claude', ref: 'r1' },
        });
      }
      req.onToken?.('lo');
      return {
        toolCalls: [],
        text: 'Hallo',
        usage: { inputTokens: 1000, outputTokens: 40, cacheReadTokens: 750 },
        model: req.model ?? 'claude-sonnet-5-5',
        providerId: 'p1',
        providerLabel: 'Claude',
        providerRef: 'r1',
        costUsd: 0.0012,
        ...result,
      };
    },
  };
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage']) await db.table(name).clear();
  localStorage.clear();
});

describe('chat engine: live answers', () => {
  it('streams cloud pieces and stores model, effort, tokens, cache, cost and thinking', async () => {
    const thread = await threadRepo.create({ ...base, effort: 'high', thinking: true });
    await addQuestion(thread.id, 'Frage');
    const pieces: string[] = [];
    const p = streaming({ thinking: 'Erst überlegen.' });
    const res = await generateReply(thread.id, { provider: p, onToken: (x) => pieces.push(x) });
    expect(res.ok).toBe(true);
    expect(pieces).toEqual(['Hal', 'lo']);
    const answer = (await messagesOf(thread.id))[1]!;
    expect(answer).toMatchObject({
      content: 'Hallo',
      stage: 'cloud',
      model: 'claude-sonnet-5-5',
      effort: 'high',
      tokensIn: 1000,
      tokensOut: 40,
      tokensCached: 750,
      costUsd: 0.0012,
      thinking: 'Erst überlegen.',
    });
  });

  it('stopping mid-stream stores no answer but keeps the pin', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    const res = await generateReply(thread.id, {
      provider: streaming({}, { abortAfterFirst: true }),
      onToken: () => {},
    });
    expect(res).toMatchObject({ ok: false, error: 'aborted' });
    expect(await messagesOf(thread.id)).toHaveLength(1);
    expect(await threadRepo.get(thread.id)).toMatchObject({ providerId: 'p1', providerRef: 'r1' });
  });

  it('regenerates with another model of the same provider for one answer only', async () => {
    const thread = await threadRepo.create({ ...base, model: 'claude-sonnet-5-5' });
    await addQuestion(thread.id, 'Frage');
    const p = streaming();
    await generateReply(thread.id, { provider: p });
    await dropLastAnswer(thread.id);
    await generateReply(thread.id, { provider: p, model: 'claude-haiku-5-5' });
    expect(p.seen[1]).toMatchObject({
      model: 'claude-haiku-5-5',
      pin: { providerId: 'p1', ref: 'r1' },
    });
    expect((await messagesOf(thread.id))[1]!.model).toBe('claude-haiku-5-5');
    expect((await threadRepo.get(thread.id))!.model).toBe('claude-sonnet-5-5');
  });

  it('exports thinking only when asked', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    await generateReply(thread.id, { provider: streaming({ thinking: 'Geheimer Gedanke' }) });
    const messages = await messagesOf(thread.id);
    expect(exportMarkdown(thread, messages)).not.toContain('Geheimer Gedanke');
    expect(exportMarkdown(thread, messages, undefined, true)).toContain('> Geheimer Gedanke');
  });
});
