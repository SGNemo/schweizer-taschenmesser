// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import {
  AiError,
  type AiProvider,
  type CompletionRequest,
  type CompletionResult,
} from '@/core/ai/providers/types';
import { tChat } from '@/strings.chat';
import { addQuestion, generateReply, messagesOf, summarizeToNewChat } from '../engine';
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

type Step = Partial<CompletionResult> | AiError;
function provider(steps: Step[] = []): AiProvider & { seen: CompletionRequest[] } {
  const seen: CompletionRequest[] = [];
  const queue = [...steps];
  return {
    id: 'router',
    model: 'm',
    seen,
    async complete(req) {
      seen.push(req);
      const next = queue.shift() ?? {};
      if (next instanceof AiError) throw next;
      return {
        toolCalls: [],
        text: 'Antwort',
        usage: { inputTokens: 40, outputTokens: 10 },
        model: 'claude-opus-5-5',
        providerId: 'p1',
        providerLabel: 'Anbieter Eins',
        providerRef: 'ref-1',
        ...next,
      };
    },
  };
}

beforeEach(async () => {
  for (const name of ['chat_thread', 'chat_message', '_aiUsage']) await db.table(name).clear();
  localStorage.clear();
});

describe('chat engine: token figures', () => {
  it('an answer without usage is stored as missing, never as 0, and not summed', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    const p = provider([{ usage: { inputTokens: 0, outputTokens: 0, unreported: true } }]);
    const res = await generateReply(thread.id, { provider: p });
    expect(res.ok).toBe(true);

    const answer = (await messagesOf(thread.id)).find((m) => m.role === 'assistant')!;
    expect(answer.usageMissing).toBe(true);
    expect(answer.tokensIn).toBeUndefined();
    expect(answer.tokensOut).toBeUndefined();
    expect(answer.costUsd).toBeUndefined();

    const stored = await threadRepo.get(thread.id);
    expect(stored?.unmeteredAnswers).toBe(1);
    expect(stored?.tokensIn).toBe(0);
    expect(stored?.tokensOut).toBe(0);
    expect(stored?.costUsd).toBe(0);
  });

  it('a metered answer after an unmetered one leaves the unmetered count alone', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Eins');
    await generateReply(thread.id, {
      provider: provider([{ usage: { inputTokens: 0, outputTokens: 0, unreported: true } }]),
    });
    await addQuestion(thread.id, 'Zwei');
    await generateReply(thread.id, { provider: provider() });
    const stored = await threadRepo.get(thread.id);
    expect(stored).toMatchObject({ unmeteredAnswers: 1, tokensIn: 40, tokensOut: 10 });
  });

  it('stores cache read/write tokens and the input character counts', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Wie viel Miete?');
    const p = provider([
      {
        usage: {
          inputTokens: 1000,
          outputTokens: 50,
          cacheReadTokens: 800,
          cacheWriteTokens: 100,
        },
        costUsd: 0.0123,
      },
    ]);
    await generateReply(thread.id, { provider: p });

    const answer = (await messagesOf(thread.id)).find((m) => m.role === 'assistant')!;
    expect(answer).toMatchObject({
      tokensIn: 1000,
      tokensOut: 50,
      tokensCached: 800,
      tokensCacheWrite: 100,
      costUsd: 0.0123,
    });
    expect(answer.usageMissing).toBeUndefined();
    expect(answer.inputChars).toMatchObject({ attachments: 0, question: 'Wie viel Miete?'.length });
    expect(answer.inputChars!.system).toBeGreaterThan(0);

    const stored = await threadRepo.get(thread.id);
    expect(stored).toMatchObject({
      tokensIn: 1000,
      tokensOut: 50,
      tokensCached: 800,
      tokensCacheWrite: 100,
    });
  });

  it('omits cache fields when the provider reported none', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    await generateReply(thread.id, { provider: provider() });
    const answer = (await messagesOf(thread.id)).find((m) => m.role === 'assistant')!;
    expect(answer.tokensCached).toBeUndefined();
    expect(answer.tokensCacheWrite).toBeUndefined();
    const stored = await threadRepo.get(thread.id);
    expect(stored?.tokensCached).toBeUndefined();
  });
});

describe('summarizeToNewChat', () => {
  async function seeded() {
    const thread = await threadRepo.create({
      ...base,
      title: 'Mietfragen',
      autoTitle: false,
      providerId: 'p1',
      providerLabel: 'Anbieter Eins',
      providerRef: 'ref-1',
      model: 'claude-opus-5-5',
      effort: 'high',
      tokensIn: 100,
      tokensOut: 20,
      costUsd: 0.01,
    });
    await addQuestion(thread.id, 'Erste Frage');
    await generateReply(thread.id, { provider: provider() });
    await addQuestion(thread.id, 'Zweite Frage');
    await generateReply(thread.id, { provider: provider() });
    return threadRepo.get(thread.id) as Promise<
      NonNullable<Awaited<ReturnType<typeof threadRepo.get>>>
    >;
  }

  it('streams the summary call with the chat maxTokens', async () => {
    const old = await seeded();
    await threadRepo.update(old.id, { maxTokens: 1234 });
    const p = provider([{ text: 'Die Zusammenfassung' }]);
    const res = await summarizeToNewChat(old.id, { provider: p });
    expect(res.ok).toBe(true);
    expect(typeof p.seen[0]!.onToken).toBe('function');
    expect(p.seen[0]!.maxTokens).toBe(1234);
    // The chat's own limit also carries over to the new chat.
    if (res.ok) expect((await threadRepo.get(res.threadId))?.maxTokens).toBe(1234);
  });

  it('a cut-off summary starts no new chat, fails as truncated and is booked on the old chat', async () => {
    const old = await seeded();
    const threadsBefore = await threadRepo.table.count();
    const p = provider([
      { text: 'Halbe Zusammen', truncated: true, usage: { inputTokens: 500, outputTokens: 120 } },
    ]);
    const res = await summarizeToNewChat(old.id, { provider: p });
    expect(res).toMatchObject({ ok: false, error: 'truncated', model: 'claude-opus-5-5' });
    expect(await threadRepo.table.count()).toBe(threadsBefore);
    expect(await threadRepo.get(old.id)).toMatchObject({
      tokensIn: old.tokensIn + 500,
      tokensOut: old.tokensOut + 120,
    });
  });

  it('pins the new chat to the provider that wrote the summary (unpinned before the call)', async () => {
    const thread = await threadRepo.create(base);
    await addQuestion(thread.id, 'Frage');
    expect((await threadRepo.get(thread.id))?.providerId).toBeUndefined();
    const p = provider([{ text: 'Die Zusammenfassung' }]);
    const res = await summarizeToNewChat(thread.id, { provider: p });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect((await threadRepo.get(thread.id))?.providerId).toBe('p1');
    expect(await threadRepo.get(res.threadId)).toMatchObject({
      providerId: 'p1',
      providerLabel: 'Anbieter Eins',
      providerRef: 'ref-1',
    });
  });

  it('starts a new chat with the summary, same setup; books the call on the old chat only', async () => {
    const old = await seeded();
    const before = await messagesOf(old.id);
    const p = provider([
      {
        text: 'Die Zusammenfassung',
        usage: { inputTokens: 500, outputTokens: 120, cacheReadTokens: 300 },
        costUsd: 0.05,
      },
    ]);
    const res = await summarizeToNewChat(old.id, { provider: p });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    // The engine got the whole conversation plus the instruction.
    expect(p.seen[0]!.user).toContain('Summarise this conversation');
    expect(p.seen[0]!.history?.length).toBeGreaterThan(0);
    expect(p.seen[0]!.pin).toMatchObject({ providerId: 'p1' });
    expect(p.seen[0]!.model).toBe('claude-opus-5-5');
    expect(p.seen[0]!.effort).toBe('high');

    // New chat: first message starts with the prefix, setup copied, sums zero.
    const created = (await threadRepo.get(res.threadId))!;
    expect(created).toMatchObject({
      providerId: 'p1',
      providerLabel: 'Anbieter Eins',
      providerRef: 'ref-1',
      model: 'claude-opus-5-5',
      effort: 'high',
      engine: 'router',
      tokensIn: 0,
      tokensOut: 0,
      costUsd: 0,
    });
    const msgs = await messagesOf(res.threadId);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]!.role).toBe('user');
    expect(msgs[0]!.content.startsWith(tChat.tips.summaryPrefix)).toBe(true);
    expect(msgs[0]!.content).toContain('Die Zusammenfassung');

    // Old chat: tokens booked, no message stored, title untouched.
    const after = (await threadRepo.get(old.id))!;
    expect(after.tokensIn).toBe(old.tokensIn + 500);
    expect(after.tokensOut).toBe(old.tokensOut + 120);
    expect(after.tokensCached).toBe((old.tokensCached ?? 0) + 300);
    expect(after.costUsd).toBeCloseTo(old.costUsd + 0.05, 10);
    expect(after.title).toBe('Mietfragen');
    expect(await messagesOf(old.id)).toHaveLength(before.length);
    expect(await messageRepo.table.where('threadId').equals(old.id).count()).toBe(before.length);
  });

  it('a failing provider returns the failure and creates no chat', async () => {
    const old = await seeded();
    const threadsBefore = await threadRepo.table.count();
    const res = await summarizeToNewChat(old.id, {
      provider: provider([new AiError('network', 'offline')]),
    });
    expect(res).toMatchObject({ ok: false, error: 'network' });
    expect(await threadRepo.table.count()).toBe(threadsBefore);
    const after = (await threadRepo.get(old.id))!;
    expect(after.tokensIn).toBe(old.tokensIn);
  });

  it('an unknown chat or an empty one fails without creating anything', async () => {
    expect(await summarizeToNewChat('nope', { provider: provider() })).toMatchObject({
      ok: false,
      error: 'no-thread',
    });
    const empty = await threadRepo.create(base);
    expect(await summarizeToNewChat(empty.id, { provider: provider() })).toMatchObject({
      ok: false,
      error: 'no-engine',
    });
    expect(await threadRepo.table.count()).toBe(1);
  });
});
