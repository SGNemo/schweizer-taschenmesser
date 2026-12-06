import { describe, expect, it, vi } from 'vitest';
import { estimateCostUsd, modelPrice } from '../usage';
import { createClaudeProvider, reasoningParams } from './claude';

const answer = (usage: Record<string, unknown>) =>
  new Response(
    JSON.stringify({
      id: 'msg_1',
      type: 'message',
      role: 'assistant',
      model: 'claude-sonnet-4-6',
      stop_reason: 'end_turn',
      stop_sequence: null,
      content: [{ type: 'text', text: 'Hallo' }],
      usage,
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );

describe('Claude agent options (chat)', () => {
  it('sends model, effort, adaptive thinking and cache breakpoints, and counts cached tokens', async () => {
    const fetchMock = vi.fn(async () =>
      answer({
        input_tokens: 10,
        output_tokens: 5,
        cache_read_input_tokens: 900,
        cache_creation_input_tokens: 90,
      }),
    );
    const provider = createClaudeProvider({
      apiKey: 'sk-ant-test',
      fetch: fetchMock as unknown as typeof fetch,
      maxRetries: 0,
    });
    const res = await provider.complete({
      system: 'SYSTEM',
      history: [
        { role: 'user', content: 'a' },
        { role: 'assistant', content: 'b' },
      ],
      user: 'c',
      tools: [],
      model: 'claude-sonnet-4-6',
      effort: 'high',
      thinking: true,
      cache: true,
      maxTokens: 8192,
    });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body).toMatchObject({
      model: 'claude-sonnet-4-6',
      max_tokens: 8192,
      output_config: { effort: 'high' },
      thinking: { type: 'adaptive', display: 'summarized' },
      system: [{ type: 'text', text: 'SYSTEM', cache_control: { type: 'ephemeral' } }],
      messages: [
        { role: 'user', content: 'a' },
        { role: 'assistant', content: [{ text: 'b', cache_control: { type: 'ephemeral' } }] },
        { role: 'user', content: 'c' },
      ],
    });
    expect(res.usage).toEqual({
      inputTokens: 1000,
      outputTokens: 5,
      cacheReadTokens: 900,
      cacheWriteTokens: 90,
    });
  });

  it('leaves out what older models reject', () => {
    expect(reasoningParams('claude-haiku-4-5', { effort: 'high', thinking: true }, 1024)).toEqual(
      {},
    );
    expect(reasoningParams('claude-haiku-4-5', { thinking: true }, 8192)).toEqual({
      thinking: { type: 'enabled', budget_tokens: 4096 },
    });
    expect(reasoningParams('claude-opus-4-5', { effort: 'low' }, 1024)).toEqual({
      output_config: { effort: 'low' },
    });
    expect(reasoningParams('claude-opus-4-7', {}, 1024)).toEqual({});
  });

  it('sends xhigh only to models that know it', () => {
    expect(reasoningParams('claude-opus-5-5', { effort: 'xhigh' }, 1024)).toEqual({
      output_config: { effort: 'xhigh' },
    });
    expect(reasoningParams('claude-sonnet-4-6', { effort: 'xhigh' }, 1024)).toEqual({
      output_config: { effort: 'high' },
    });
    expect(reasoningParams('claude-opus-4-6', { effort: 'max' }, 1024)).toEqual({
      output_config: { effort: 'max' },
    });
    expect(reasoningParams('claude-opus-4-5', { effort: 'xhigh' }, 1024)).toEqual({
      output_config: { effort: 'high' },
    });
  });
});

describe('cost with per-chat models and caching', () => {
  it('prices known and unknown Claude models, never leaves a Claude model unpriced', () => {
    expect(modelPrice('claude-sonnet-4-6')).toEqual({ inputPerMTok: 3, outputPerMTok: 15 });
    expect(modelPrice('claude-opus-4-7')).toEqual({ inputPerMTok: 5, outputPerMTok: 25 });
    expect(modelPrice('claude-sonnet-5-5')).toEqual({ inputPerMTok: 2, outputPerMTok: 10 });
    expect(modelPrice('claude-haiku-5-5')).toMatchObject({ inputPerMTok: 0.1, outputPerMTok: 0.5 });
    expect(modelPrice('claude-opus-5-5')).toEqual({ inputPerMTok: 4, outputPerMTok: 20 });
    expect(modelPrice('claude-opus-5')).toEqual({ inputPerMTok: 5, outputPerMTok: 25 });
    expect(modelPrice('claude-fable-5-2')).toEqual({ inputPerMTok: 8, outputPerMTok: 40 });
    expect(modelPrice('claude-fable-5-1')).toEqual({ inputPerMTok: 10, outputPerMTok: 50 });
    expect(modelPrice('claude-mythos-5-2')).toEqual({ inputPerMTok: 8, outputPerMTok: 40 });
    expect(modelPrice('claude-something-9')).toEqual({ inputPerMTok: 15, outputPerMTok: 75 });
    expect(modelPrice('gpt-4o-mini')).toBeUndefined();
  });

  it('bills Claude cache reads by model (10 % for older models) and writes at 125 %', () => {
    const price = { inputPerMTok: 1, outputPerMTok: 5 };
    const model = 'claude-sonnet-4-6';
    const plain = estimateCostUsd(model, 1_000_000, 0, price)!;
    const cached = estimateCostUsd(model, 1_000_000, 0, price, { readTokens: 1_000_000 })!;
    const written = estimateCostUsd(model, 1_000_000, 0, price, { writeTokens: 1_000_000 })!;
    expect(plain).toBeCloseTo(1);
    expect(cached).toBeCloseTo(0.1);
    expect(written).toBeCloseTo(1.25);
    // Per-model multipliers, also with an explicit price.
    expect(
      estimateCostUsd('claude-sonnet-5-5', 1_000_000, 0, price, { readTokens: 1_000_000 }),
    ).toBeCloseTo(0.05);
    expect(
      estimateCostUsd('claude-fable-5-2', 1_000_000, 0, price, { readTokens: 1_000_000 }),
    ).toBeCloseTo(0.025);
  });

  it('estimates other providers conservatively: reads 50 %, writes 100 %', () => {
    const price = { inputPerMTok: 1, outputPerMTok: 5 };
    expect(estimateCostUsd('m', 1_000_000, 0, price, { readTokens: 1_000_000 })).toBeCloseTo(0.5);
    expect(estimateCostUsd('m', 1_000_000, 0, price, { writeTokens: 1_000_000 })).toBeCloseTo(1);
  });

  it('bills Haiku 5.5 at the higher price above 100 000 input tokens', () => {
    expect(estimateCostUsd('claude-haiku-5-5', 100_000, 0)).toBeCloseTo(0.01);
    expect(estimateCostUsd('claude-haiku-5-5', 200_000, 1_000_000)).toBeCloseTo(0.1 + 2.5);
  });
});
