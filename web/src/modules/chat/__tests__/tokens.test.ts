import { describe, expect, it } from 'vitest';
import { modelPrice } from '@/core/ai/usage';
import {
  BIG_ATTACHMENT_MIN_CHARS,
  LONG_HISTORY_MIN_MESSAGES,
  LONG_HISTORY_MIN_TOKENS,
  PRICEY_SETUP_MAX_QUESTION_CHARS,
  answerFigures,
  effectiveEffort,
  estimateTokens,
  savingTips,
  splitInput,
  threadBalance,
  type SavingTipsInput,
} from '../tokens';

const sum = (s: ReturnType<typeof splitInput>) => s.history + s.attachments + s.system + s.question;

describe('splitInput', () => {
  it('always adds up to exactly tokensIn (largest remainder)', () => {
    const cases: [
      number,
      { history: number; attachments: number; system: number; question: number },
    ][] = [
      [100, { history: 1, attachments: 1, system: 1, question: 1 }],
      [10, { history: 1, attachments: 1, system: 1, question: 0 }], // 3.33 each
      [7, { history: 3, attachments: 3, system: 3, question: 3 }],
      [1, { history: 5, attachments: 4, system: 3, question: 2 }],
      [12345, { history: 9000, attachments: 3, system: 411, question: 77 }],
      [0, { history: 5, attachments: 5, system: 5, question: 5 }],
    ];
    for (const [tokens, chars] of cases) expect(sum(splitInput(tokens, chars))).toBe(tokens);
  });

  it('splits in proportion to the character shares', () => {
    expect(
      splitInput(1000, { history: 600, attachments: 200, system: 100, question: 100 }),
    ).toEqual({
      history: 600,
      attachments: 200,
      system: 100,
      question: 100,
    });
  });

  it('gives the rounding remainder to the largest fraction, ties to the earlier key', () => {
    // 10 tokens over three equal shares: 3.33 each, one extra token goes to the first of them.
    expect(splitInput(10, { history: 1, attachments: 1, system: 1, question: 0 })).toEqual({
      history: 4,
      attachments: 3,
      system: 3,
      question: 0,
    });
  });

  it('counts everything as the question when there are no characters', () => {
    expect(splitInput(500, { history: 0, attachments: 0, system: 0, question: 0 })).toEqual({
      history: 0,
      attachments: 0,
      system: 0,
      question: 500,
    });
  });
});

describe('answerFigures', () => {
  it('missing: the provider sent no figures', () => {
    expect(answerFigures({ usageMissing: true })).toEqual({ kind: 'missing' });
    // Missing wins even if stray numbers are stored.
    expect(answerFigures({ usageMissing: true, tokensIn: 5, tokensOut: 5 })).toEqual({
      kind: 'missing',
    });
  });

  it('none: an answer without any figures', () => {
    expect(answerFigures({})).toEqual({ kind: 'none' });
    expect(answerFigures({ tokensIn: 10 })).toEqual({ kind: 'none' });
    expect(answerFigures({ tokensOut: 10 })).toEqual({ kind: 'none' });
  });

  it('real: uncached input is input minus cache read and write, no split without inputChars', () => {
    const f = answerFigures({
      tokensIn: 1000,
      tokensOut: 50,
      tokensCached: 800,
      tokensCacheWrite: 100,
      costUsd: 0.01,
    });
    expect(f).toEqual({
      kind: 'real',
      input: 1000,
      output: 50,
      cacheRead: 800,
      cacheWrite: 100,
      uncachedInput: 100,
      costUsd: 0.01,
    });
    expect(f).not.toHaveProperty('split');
  });

  it('real: cache defaults to 0, no cost key without costUsd, never negative', () => {
    const f = answerFigures({ tokensIn: 10, tokensOut: 1 });
    expect(f).toMatchObject({ kind: 'real', cacheRead: 0, cacheWrite: 0, uncachedInput: 10 });
    expect(f).not.toHaveProperty('costUsd');
    expect(answerFigures({ tokensIn: 10, tokensOut: 1, tokensCached: 20 })).toMatchObject({
      uncachedInput: 0,
    });
  });

  it('real: the split exists only with inputChars and adds up to the input', () => {
    const f = answerFigures({
      tokensIn: 999,
      tokensOut: 1,
      inputChars: { history: 70, attachments: 10, system: 10, question: 10 },
    });
    expect(f.kind).toBe('real');
    if (f.kind !== 'real') return;
    expect(f.split).toBeDefined();
    expect(sum(f.split!)).toBe(999);
  });
});

describe('threadBalance', () => {
  it('maps the thread sums and defaults the optional ones to 0', () => {
    expect(threadBalance({ tokensIn: 5, tokensOut: 6, costUsd: 0.5 })).toEqual({
      input: 5,
      output: 6,
      cacheRead: 0,
      cacheWrite: 0,
      costUsd: 0.5,
      unmetered: 0,
    });
    expect(
      threadBalance({
        tokensIn: 5,
        tokensOut: 6,
        tokensCached: 3,
        tokensCacheWrite: 2,
        costUsd: 0,
        unmeteredAnswers: 4,
      }),
    ).toEqual({ input: 5, output: 6, cacheRead: 3, cacheWrite: 2, costUsd: 0, unmetered: 4 });
  });
});

describe('estimateTokens', () => {
  it('is chars / 4 rounded up to the next 100, 0 for nothing', () => {
    expect(estimateTokens(0)).toBe(0);
    expect(estimateTokens(-5)).toBe(0);
    expect(estimateTokens(1)).toBe(100);
    expect(estimateTokens(400)).toBe(100);
    expect(estimateTokens(401)).toBe(200);
    expect(estimateTokens(8_000)).toBe(2_000);
  });
});

describe('effectiveEffort', () => {
  it('uses the model default when nothing is chosen', () => {
    expect(effectiveEffort('claude-opus-5-5', undefined)).toEqual({
      level: 'medium',
      isDefault: true,
    });
    expect(effectiveEffort('claude-haiku-5-5', undefined)).toEqual({
      level: 'medium',
      isDefault: true,
    });
    expect(effectiveEffort('claude-sonnet-5-5', undefined)).toEqual({
      level: 'high',
      isDefault: true,
    });
    expect(effectiveEffort('claude-fable-5-2', undefined)).toEqual({
      level: 'high',
      isDefault: true,
    });
  });

  it('lets the chosen level win', () => {
    expect(effectiveEffort('claude-opus-5-5', 'max')).toEqual({ level: 'max', isDefault: false });
    expect(effectiveEffort(undefined, 'low')).toEqual({ level: 'low', isDefault: false });
  });

  it('is undefined for models without an effort setting', () => {
    expect(effectiveEffort('gpt-4o', undefined)).toBeUndefined();
    expect(effectiveEffort(undefined, undefined)).toBeUndefined();
  });
});

describe('savingTips', () => {
  const heavyAnswer = (tokensIn: number, history = 90) => ({
    tokensIn,
    tokensOut: 100,
    inputChars: { history, attachments: 0, system: 5, question: 100 - history - 5 },
  });
  const base = (over: Partial<SavingTipsInput> = {}): SavingTipsInput => ({
    engine: 'router',
    messageCount: 2,
    draft: '',
    attachmentChars: [],
    ...over,
  });

  describe('long-history', () => {
    const long = (over: Partial<SavingTipsInput> = {}) =>
      base({
        messageCount: LONG_HISTORY_MIN_MESSAGES,
        lastAnswer: heavyAnswer(LONG_HISTORY_MIN_TOKENS),
        ...over,
      });

    it('shows right at the thresholds', () => {
      expect(savingTips(long())).toEqual(['long-history']);
    });
    it('not one token below', () => {
      expect(savingTips(long({ lastAnswer: heavyAnswer(LONG_HISTORY_MIN_TOKENS - 1) }))).toEqual(
        [],
      );
    });
    it('not one message below', () => {
      expect(savingTips(long({ messageCount: LONG_HISTORY_MIN_MESSAGES - 1 }))).toEqual([]);
    });
    it('needs a history share of 60 %', () => {
      expect(savingTips(long({ lastAnswer: heavyAnswer(LONG_HISTORY_MIN_TOKENS, 60) }))).toEqual([
        'long-history',
      ]);
      expect(savingTips(long({ lastAnswer: heavyAnswer(LONG_HISTORY_MIN_TOKENS, 59) }))).toEqual(
        [],
      );
    });
    it('needs real figures with a split', () => {
      expect(savingTips(long({ lastAnswer: { usageMissing: true } }))).toEqual([]);
      expect(
        savingTips(long({ lastAnswer: { tokensIn: LONG_HISTORY_MIN_TOKENS, tokensOut: 1 } })),
      ).toEqual([]);
      expect(savingTips(long({ lastAnswer: undefined }))).toEqual([]);
    });
  });

  describe('pricey-setup', () => {
    const opus = modelPrice('claude-opus-5-5'); // output 20 $/MTok -> high
    const pricey = (over: Partial<SavingTipsInput> = {}) =>
      base({ draft: 'Kurze Frage', price: opus, ...over });

    it('shows for a short draft on an expensive model', () => {
      expect(savingTips(pricey())).toEqual(['pricey-setup']);
      expect(savingTips(pricey({ price: modelPrice('claude-fable-5-2') }))).toEqual([
        'pricey-setup',
      ]);
    });
    it('shows for a high effort on a cheap model, not for a modest one', () => {
      const cheap = modelPrice('claude-haiku-5-5');
      expect(savingTips(pricey({ price: cheap }))).toEqual([]);
      expect(savingTips(pricey({ price: cheap, effort: 'xhigh' }))).toEqual(['pricey-setup']);
      expect(savingTips(pricey({ price: cheap, effort: 'max' }))).toEqual(['pricey-setup']);
      expect(savingTips(pricey({ price: cheap, effort: 'high' }))).toEqual([]);
      expect(savingTips(pricey({ price: undefined }))).toEqual([]);
    });
    it('not for the local engine', () => {
      expect(savingTips(pricey({ engine: 'local' }))).toEqual([]);
    });
    it('not with attached data', () => {
      expect(savingTips(pricey({ attachmentChars: [100] }))).toEqual([]);
    });
    it('not for an empty (or blank) draft', () => {
      expect(savingTips(pricey({ draft: '' }))).toEqual([]);
      expect(savingTips(pricey({ draft: '   \n ' }))).toEqual([]);
    });
    it('not for a long draft; the limit counts the trimmed text', () => {
      const n = PRICEY_SETUP_MAX_QUESTION_CHARS;
      expect(savingTips(pricey({ draft: 'x'.repeat(n) }))).toEqual(['pricey-setup']);
      expect(savingTips(pricey({ draft: `  ${'x'.repeat(n)}  ` }))).toEqual(['pricey-setup']);
      expect(savingTips(pricey({ draft: 'x'.repeat(n + 1) }))).toEqual([]);
    });
  });

  describe('big-attachments', () => {
    it('shows at the threshold, not below', () => {
      expect(savingTips(base({ attachmentChars: [BIG_ATTACHMENT_MIN_CHARS] }))).toEqual([
        'big-attachments',
      ]);
      expect(savingTips(base({ attachmentChars: [BIG_ATTACHMENT_MIN_CHARS - 1] }))).toEqual([]);
    });
    it('one big attachment among small ones is enough', () => {
      expect(savingTips(base({ attachmentChars: [10, BIG_ATTACHMENT_MIN_CHARS, 20] }))).toEqual([
        'big-attachments',
      ]);
    });
    it('also works for the local engine', () => {
      expect(
        savingTips(base({ engine: 'local', attachmentChars: [BIG_ATTACHMENT_MIN_CHARS] })),
      ).toEqual(['big-attachments']);
    });
  });

  it('lists tips in display order', () => {
    expect(
      savingTips(
        base({
          messageCount: LONG_HISTORY_MIN_MESSAGES,
          lastAnswer: heavyAnswer(LONG_HISTORY_MIN_TOKENS),
          draft: 'kurz',
          price: modelPrice('claude-opus-5-5'),
          attachmentChars: [],
        }),
      ),
    ).toEqual(['long-history', 'pricey-setup']);
  });
});
