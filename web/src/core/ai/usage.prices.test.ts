import { describe, expect, it } from 'vitest';
import { costTier, defaultEffort, estimateCostUsd, modelPrice } from './usage';

// Complements providers/claude.options.test.ts (which already pins the common prices, the Sonnet
// 5.5 / Fable 5.2 cache reads, older-model reads and the non-Claude multipliers).

describe('modelPrice, current Claude generation', () => {
  it('knows every version of the 5 family', () => {
    expect(modelPrice('claude-fable-5-2')).toEqual({ inputPerMTok: 8, outputPerMTok: 40 });
    expect(modelPrice('claude-fable-5-1')).toEqual({ inputPerMTok: 10, outputPerMTok: 50 });
    expect(modelPrice('claude-fable-5')).toEqual({ inputPerMTok: 10, outputPerMTok: 50 });
    expect(modelPrice('claude-opus-5-5')).toEqual({ inputPerMTok: 4, outputPerMTok: 20 });
    expect(modelPrice('claude-opus-5')).toEqual({ inputPerMTok: 5, outputPerMTok: 25 });
    expect(modelPrice('claude-sonnet-5-5')).toEqual({ inputPerMTok: 2, outputPerMTok: 10 });
    expect(modelPrice('claude-haiku-5-5')).toEqual({
      inputPerMTok: 0.1,
      outputPerMTok: 0.5,
      longContext: { aboveInputTokens: 100_000, inputPerMTok: 0.5, outputPerMTok: 2.5 },
    });
  });

  it('does not let 5-1 swallow 5-10, nor 5-5 swallow 5-50', () => {
    expect(modelPrice('claude-fable-5-10')).toEqual({ inputPerMTok: 10, outputPerMTok: 50 });
    expect(modelPrice('claude-opus-5-50')).toEqual({ inputPerMTok: 5, outputPerMTok: 25 });
  });

  it('accepts dated snapshots of a version', () => {
    expect(modelPrice('claude-opus-5-5-20261001')).toEqual({ inputPerMTok: 4, outputPerMTok: 20 });
  });
});

describe('modelPrice, Opus 4 family', () => {
  const OLD = { inputPerMTok: 15, outputPerMTok: 75 };
  const NEW = { inputPerMTok: 5, outputPerMTok: 25 };

  it('prices Opus 4, 4.0 and 4.1 at 15/75, dated snapshots included', () => {
    for (const id of [
      'claude-opus-4',
      'claude-opus-4-0',
      'claude-opus-4-1',
      'claude-opus-4-20250514',
      'claude-opus-4-1-20250805',
    ])
      expect(modelPrice(id), id).toEqual(OLD);
  });

  it('prices Opus 4.5 to 4.9 at 5/25, also with a date suffix', () => {
    for (const minor of [5, 6, 7, 8, 9]) {
      expect(modelPrice(`claude-opus-4-${minor}`), `4-${minor}`).toEqual(NEW);
      expect(modelPrice(`claude-opus-4-${minor}-20260101`), `4-${minor} dated`).toEqual(NEW);
    }
  });
});

describe('estimateCostUsd with cache', () => {
  const MTok = 1_000_000;

  it('bills Opus 5.5 cache reads at 5 %', () => {
    expect(
      estimateCostUsd('claude-opus-5-5', MTok, 0, undefined, { readTokens: MTok }),
    ).toBeCloseTo(4 * 0.05, 10);
  });

  it('bills Fable 5.2 reads at 2.5 %, older Opus 5 and Sonnet 4 reads at 10 %', () => {
    expect(
      estimateCostUsd('claude-fable-5-2', MTok, 0, undefined, { readTokens: MTok }),
    ).toBeCloseTo(8 * 0.025, 10);
    expect(estimateCostUsd('claude-opus-5', MTok, 0, undefined, { readTokens: MTok })).toBeCloseTo(
      5 * 0.1,
      10,
    );
    expect(
      estimateCostUsd('claude-sonnet-4-6', MTok, 0, undefined, { readTokens: MTok }),
    ).toBeCloseTo(3 * 0.1, 10);
  });

  it('bills cache writes at 125 % for every Claude model', () => {
    for (const [model, input] of [
      ['claude-opus-5-5', 4],
      ['claude-fable-5-2', 8],
      ['claude-sonnet-4-6', 3],
    ] as const)
      expect(estimateCostUsd(model, MTok, 0, undefined, { writeTokens: MTok })).toBeCloseTo(
        input * 1.25,
        10,
      );
  });

  it('mixes plain input, reads, writes and output', () => {
    // 1000 input = 100 plain + 800 read + 100 write on Opus 5.5 (4 / 20 $ per MTok), 50 output.
    const usd = estimateCostUsd('claude-opus-5-5', 1000, 50, undefined, {
      readTokens: 800,
      writeTokens: 100,
    });
    expect(usd).toBeCloseTo(((100 + 800 * 0.05 + 100 * 1.25) * 4 + 50 * 20) / MTok, 12);
  });

  it('uses the Haiku 5.5 tier only ABOVE 100 000 input tokens, cache included', () => {
    expect(estimateCostUsd('claude-haiku-5-5', 100_000, MTok)).toBeCloseTo(0.01 + 0.5, 10);
    expect(estimateCostUsd('claude-haiku-5-5', 100_001, MTok)).toBeCloseTo(
      (100_001 * 0.5) / MTok + 2.5,
      10,
    );
    // Cached tokens count toward the threshold.
    expect(
      estimateCostUsd('claude-haiku-5-5', 150_000, 0, undefined, { readTokens: 140_000 }),
    ).toBeCloseTo(((10_000 + 140_000 * 0.1) * 0.5) / MTok, 10);
  });

  it('a non-Claude model with an explicit price: reads 50 %, writes 100 %; without a price: unknown', () => {
    const price = { inputPerMTok: 2, outputPerMTok: 8 };
    expect(estimateCostUsd('gpt-x', MTok, 0, price, { readTokens: MTok })).toBeCloseTo(1, 10);
    expect(estimateCostUsd('gpt-x', MTok, 0, price, { writeTokens: MTok })).toBeCloseTo(2, 10);
    expect(estimateCostUsd('gpt-x', MTok, 0)).toBeUndefined();
  });

  it('never bills a negative plain share when cache exceeds the input', () => {
    expect(
      estimateCostUsd('claude-opus-5-5', 100, 0, undefined, { readTokens: 200 }),
    ).toBeGreaterThanOrEqual(0);
  });
});

describe('costTier', () => {
  const out = (outputPerMTok: number) => ({ inputPerMTok: 1, outputPerMTok });

  it('classes by output price at the boundaries', () => {
    expect(costTier(out(1.99))).toBe('low');
    expect(costTier(out(2))).toBe('medium');
    expect(costTier(out(14.99))).toBe('medium');
    expect(costTier(out(15))).toBe('high');
    expect(costTier(out(29.99))).toBe('high');
    expect(costTier(out(30))).toBe('top');
    expect(costTier(out(75))).toBe('top');
  });

  it('is unknown without a price', () => {
    expect(costTier(undefined)).toBe('unknown');
    expect(costTier(modelPrice('gpt-4o'))).toBe('unknown');
  });

  it('classes the real models', () => {
    expect(costTier(modelPrice('claude-haiku-5-5'))).toBe('low');
    expect(costTier(modelPrice('claude-sonnet-5-5'))).toBe('medium');
    expect(costTier(modelPrice('claude-opus-5-5'))).toBe('high');
    expect(costTier(modelPrice('claude-fable-5-2'))).toBe('top');
  });
});

describe('defaultEffort', () => {
  it('is medium for Opus 5.5 and Haiku 5.5, high for other effort-capable Claude models', () => {
    expect(defaultEffort('claude-opus-5-5')).toBe('medium');
    expect(defaultEffort('claude-haiku-5-5')).toBe('medium');
    expect(defaultEffort('claude-sonnet-5-5')).toBe('high');
    expect(defaultEffort('claude-fable-5-2')).toBe('high');
    expect(defaultEffort('claude-opus-5')).toBe('high');
    expect(defaultEffort('claude-opus-4-7')).toBe('high');
  });

  it('is undefined for non-Claude models and models without an effort setting', () => {
    expect(defaultEffort('gpt-4o')).toBeUndefined();
    expect(defaultEffort('claude-haiku-4-5')).toBeUndefined();
  });
});
