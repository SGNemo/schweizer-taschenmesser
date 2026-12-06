/**
 * Streaming (chat package 2): text pieces come only from the one provider a conversation goes to
 * (AI1). The assistant's fallback chain never streams, so a provider that wrote half an answer and
 * then failed cannot leave text of an answer that came from another one.
 */
import { describe, expect, it, vi } from 'vitest';
import { clearCooldown, createRouter, type RouterMember } from './router';
import { AiError, type AiProvider, type CompletionRequest } from './providers/types';

function fake(id: string, fail = false): AiProvider & { seen: CompletionRequest[] } {
  const seen: CompletionRequest[] = [];
  return {
    id,
    model: `${id}-model`,
    seen,
    complete: vi.fn(async (req: CompletionRequest) => {
      seen.push(req);
      req.onToken?.('Teil');
      if (fail) throw new AiError('server');
      return { toolCalls: [], text: 'Teil', usage: { inputTokens: 1, outputTokens: 1 }, model: id };
    }),
  };
}
const member = (provider: AiProvider): RouterMember => ({
  entry: { id: provider.id, label: provider.id, limits: {}, price: undefined },
  provider,
});

describe('router: streaming', () => {
  it('passes onToken to the pinned provider only', async () => {
    clearCooldown();
    const a = fake('a');
    const b = fake('b');
    const pieces: string[] = [];
    await createRouter({ members: [member(a), member(b)], now: () => 0 }).complete({
      system: 's',
      user: 'u',
      tools: [],
      pin: { providerId: 'b' },
      onToken: (p) => pieces.push(p),
    });
    expect(a.seen).toHaveLength(0);
    expect(b.seen[0]!.onToken).toBeTypeOf('function');
    expect(pieces).toEqual(['Teil']);
  });

  it('drops onToken in the fallback chain (no history, no pin)', async () => {
    clearCooldown();
    const a = fake('a', true);
    const b = fake('b');
    const onToken = vi.fn();
    const res = await createRouter({ members: [member(a), member(b)], now: () => 0 }).complete({
      system: 's',
      user: 'u',
      tools: [],
      onToken,
    });
    expect(res.providerId).toBe('b');
    expect(a.seen[0]!.onToken).toBeUndefined();
    expect(b.seen[0]!.onToken).toBeUndefined();
    expect(onToken).not.toHaveBeenCalled();
  });
});
