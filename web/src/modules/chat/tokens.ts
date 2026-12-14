/**
 * Token transparency of the chat, pure (no React, no Dexie). Token totals come only from the
 * provider's real answer; when it sent none, they are "unknown", never 0. Costs are estimates.
 */
import type { Effort } from '@/core/ai/providers/types';
import type { Price } from '@/core/ai/providers/presets';
import { costTier, defaultEffort } from '@/core/ai/usage';
import type { InputChars, Message, Thread } from './schema';

export interface InputSplit {
  history: number;
  attachments: number;
  system: number;
  question: number;
}

const SPLIT_KEYS = ['history', 'attachments', 'system', 'question'] as const;

/**
 * Distributes the REAL `tokensIn` over history, attachments, system prompt and question in
 * proportion to their character counts (largest-remainder method, so the four integers add up to
 * exactly `tokensIn`). An estimate by character share, not provider figures. All-zero characters:
 * everything counts as the question.
 */
export function splitInput(tokensIn: number, chars: InputChars): InputSplit {
  const total = Math.max(0, Math.round(tokensIn));
  const sum = SPLIT_KEYS.reduce((n, k) => n + chars[k], 0);
  if (sum <= 0) return { history: 0, attachments: 0, system: 0, question: total };
  const exact = SPLIT_KEYS.map((k) => (chars[k] / sum) * total);
  const out = exact.map(Math.floor);
  let rest = total - out.reduce((n, x) => n + x, 0);
  // Hand the remaining tokens to the largest fractional parts (ties: the earlier key).
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x) }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    out[i]! += 1;
    rest -= 1;
  }
  return { history: out[0]!, attachments: out[1]!, system: out[2]!, question: out[3]! };
}

export type AnswerFigures =
  /** The provider sent no figures for this answer (`usageMissing`). */
  | { kind: 'missing' }
  /** An older answer, or one without figures at all (e.g. stored before token counting). */
  | { kind: 'none' }
  | {
      kind: 'real';
      /** All input tokens, cached ones included. */
      input: number;
      output: number;
      cacheRead: number;
      cacheWrite: number;
      /** `input` minus cache read and cache write. */
      uncachedInput: number;
      /** Estimated USD ("ca."). */
      costUsd?: number;
      /** Estimated split of `input` by character share; only when the answer has `inputChars`. */
      split?: InputSplit;
    };

/** What is known about one answer's tokens, straight from the stored provider figures. */
export function answerFigures(
  message: Pick<
    Message,
    | 'usageMissing'
    | 'tokensIn'
    | 'tokensOut'
    | 'tokensCached'
    | 'tokensCacheWrite'
    | 'costUsd'
    | 'inputChars'
  >,
): AnswerFigures {
  if (message.usageMissing) return { kind: 'missing' };
  if (message.tokensIn === undefined || message.tokensOut === undefined) return { kind: 'none' };
  const input = message.tokensIn;
  const cacheRead = message.tokensCached ?? 0;
  const cacheWrite = message.tokensCacheWrite ?? 0;
  return {
    kind: 'real',
    input,
    output: message.tokensOut,
    cacheRead,
    cacheWrite,
    uncachedInput: Math.max(0, input - cacheRead - cacheWrite),
    ...(message.costUsd !== undefined ? { costUsd: message.costUsd } : {}),
    ...(message.inputChars ? { split: splitInput(input, message.inputChars) } : {}),
  };
}

export interface ThreadBalance {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  /** Estimated USD ("ca."). */
  costUsd: number;
  /** Answers whose provider reported no figures (not part of the sums). */
  unmetered: number;
}

/**
 * The chat's accumulated figures. They include regenerated answers that were deleted later, which
 * were billed too, so they can exceed the sum of the visible answers.
 */
export function threadBalance(
  thread: Pick<
    Thread,
    'tokensIn' | 'tokensOut' | 'tokensCached' | 'tokensCacheWrite' | 'costUsd' | 'unmeteredAnswers'
  >,
): ThreadBalance {
  return {
    input: thread.tokensIn,
    output: thread.tokensOut,
    cacheRead: thread.tokensCached ?? 0,
    cacheWrite: thread.tokensCacheWrite ?? 0,
    costUsd: thread.costUsd,
    unmetered: thread.unmeteredAnswers ?? 0,
  };
}

/* ---- saving tips ---- */

export type SavingTip = 'long-history' | 'pricey-setup' | 'big-attachments';

/** `long-history`: real input tokens of the last answer from this on … */
export const LONG_HISTORY_MIN_TOKENS = 30_000;
/** … in a chat with at least this many messages … */
export const LONG_HISTORY_MIN_MESSAGES = 8;
/** … whose estimated history share is at least this. */
export const LONG_HISTORY_MIN_SHARE = 0.6;
/** `pricey-setup`: a short question (trimmed) of at most this many characters. */
export const PRICEY_SETUP_MAX_QUESTION_CHARS = 120;
/** `big-attachments`: an attachment about to be sent with at least this many characters. */
export const BIG_ATTACHMENT_MIN_CHARS = 8_000;

export interface SavingTipsInput {
  /** The chat's engine. */
  engine: Thread['engine'];
  /** All messages of the chat (questions and answers). */
  messageCount: number;
  /** The chat's last answer, if any. */
  lastAnswer?: Pick<
    Message,
    | 'usageMissing'
    | 'tokensIn'
    | 'tokensOut'
    | 'tokensCached'
    | 'tokensCacheWrite'
    | 'costUsd'
    | 'inputChars'
  >;
  /** The question being typed. */
  draft: string;
  /** Character counts of the data about to be attached (one entry per attachment; empty = none). */
  attachmentChars: readonly number[];
  /** Price of the chat's effective model (undefined = unknown). */
  price?: Price;
  /** The chat's effort (the chosen one, or the model's own). */
  effort?: Effort;
}

/** Which saving tips apply, in display order. Pure; the caller decides whether tips are on. */
export function savingTips(input: SavingTipsInput): SavingTip[] {
  const tips: SavingTip[] = [];

  const last = input.lastAnswer ? answerFigures(input.lastAnswer) : undefined;
  if (
    last?.kind === 'real' &&
    last.input >= LONG_HISTORY_MIN_TOKENS &&
    input.messageCount >= LONG_HISTORY_MIN_MESSAGES &&
    last.split &&
    last.input > 0 &&
    last.split.history / last.input >= LONG_HISTORY_MIN_SHARE
  ) {
    tips.push('long-history');
  }

  const question = input.draft.trim().length;
  const tier = costTier(input.price);
  if (
    input.engine === 'router' &&
    question >= 1 &&
    question <= PRICEY_SETUP_MAX_QUESTION_CHARS &&
    input.attachmentChars.length === 0 &&
    (tier === 'high' || tier === 'top' || input.effort === 'xhigh' || input.effort === 'max')
  ) {
    tips.push('pricey-setup');
  }

  if (input.attachmentChars.some((n) => n >= BIG_ATTACHMENT_MIN_CHARS)) {
    tips.push('big-attachments');
  }
  return tips;
}

/** Rough token estimate of a text length: ≈ characters / 4, rounded up to the next 100. */
export function estimateTokens(chars: number): number {
  if (chars <= 0) return 0;
  return Math.ceil(chars / 4 / 100) * 100;
}

/**
 * The effort a chat's answers run with: the chosen one, else the model's own (`isDefault`);
 * undefined when the model has no effort setting (or none is known).
 */
export function effectiveEffort(
  model: string | undefined,
  chosen: Effort | undefined,
): { level: Effort; isDefault: boolean } | undefined {
  if (chosen) return { level: chosen, isDefault: false };
  const own = model ? defaultEffort(model) : undefined;
  return own ? { level: own, isDefault: true } : undefined;
}
