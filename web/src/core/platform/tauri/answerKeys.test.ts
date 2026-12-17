// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setNow } from '@/core/time/now';
import { ANSWER_KEYS_KEY, answerKeyOf, rememberAnswerKeys } from './answerKeys';

const DAY = 24 * 60 * 60 * 1000;
const T = new Date(2026, 11, 16, 16, 0).getTime();

beforeEach(() => {
  localStorage.clear();
  setNow(() => T);
});
afterEach(() => setNow(undefined));

describe('answer keys', () => {
  it('maps a notification id back to its reminder key', () => {
    rememberAnswerKeys([
      [1, 'planner:at:2026-12-16T1630', T + 30 * 60_000],
      [2, 'planner:at:2026-12-16T1700', T + DAY],
    ]);
    expect(answerKeyOf(1)).toBe('planner:at:2026-12-16T1630');
    expect(answerKeyOf(3)).toBeUndefined();
  });

  it('keeps earlier entries and drops those two days past their time', () => {
    rememberAnswerKeys([[1, 'old', T - 3 * DAY]]);
    rememberAnswerKeys([[2, 'recent', T - DAY]]);
    expect(answerKeyOf(1)).toBeUndefined();
    expect(answerKeyOf(2)).toBe('recent');
    rememberAnswerKeys([[3, 'new', T]]);
    expect(answerKeyOf(2)).toBe('recent');
  });

  it('ignores a broken list', () => {
    localStorage.setItem(ANSWER_KEYS_KEY, '{oops');
    expect(answerKeyOf(1)).toBeUndefined();
    localStorage.setItem(ANSWER_KEYS_KEY, JSON.stringify([[1, 2, 3], 'x']));
    expect(answerKeyOf(1)).toBeUndefined();
  });
});
