import { describe, expect, it } from 'vitest';
import type { UsageRow } from '@/core/ai/usage';
import { chatKeyAction, chatShortcutItems, type ChatKeyEvent, type ChatKeyState } from '../keys';
import { threadUsage } from '../logic';
import { isNearBottom } from '../scroll';
import { cloudByMonth } from '../usageMonths';

const key = (k: Partial<ChatKeyEvent>): ChatKeyEvent => ({
  key: '',
  code: '',
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...k,
});
const state = (s: Partial<ChatKeyState> = {}): ChatKeyState => ({
  busy: false,
  dialogOpen: false,
  composerEmpty: false,
  canEditLast: true,
  canCreate: true,
  ...s,
});

describe('chat keys', () => {
  it('Ctrl+N or Alt+N starts a chat, not both, not with Shift, not while it cannot', () => {
    expect(chatKeyAction(key({ code: 'KeyN', ctrlKey: true }), state())).toBe('newChat');
    expect(chatKeyAction(key({ code: 'KeyN', altKey: true }), state())).toBe('newChat');
    expect(chatKeyAction(key({ code: 'KeyN', ctrlKey: true, altKey: true }), state())).toBe(
      undefined,
    );
    expect(chatKeyAction(key({ code: 'KeyN', ctrlKey: true, shiftKey: true }), state())).toBe(
      undefined,
    );
    expect(chatKeyAction(key({ code: 'KeyN' }), state())).toBe(undefined);
    expect(chatKeyAction(key({ code: 'KeyN', ctrlKey: true }), state({ canCreate: false }))).toBe(
      undefined,
    );
  });

  it('Esc stops only while an answer is written and no dialog owns it', () => {
    expect(chatKeyAction(key({ key: 'Escape' }), state({ busy: true }))).toBe('stop');
    expect(chatKeyAction(key({ key: 'Escape' }), state())).toBe(undefined);
    expect(chatKeyAction(key({ key: 'Escape' }), state({ busy: true, dialogOpen: true }))).toBe(
      undefined,
    );
  });

  it('↑ edits the last question only from the empty composer', () => {
    const up = key({ key: 'ArrowUp' });
    expect(chatKeyAction(up, state({ composerEmpty: true }))).toBe('editLast');
    expect(chatKeyAction(up, state())).toBe(undefined);
    expect(chatKeyAction(up, state({ composerEmpty: true, busy: true }))).toBe(undefined);
    expect(chatKeyAction(up, state({ composerEmpty: true, canEditLast: false }))).toBe(undefined);
    expect(
      chatKeyAction(key({ key: 'ArrowUp', shiftKey: true }), state({ composerEmpty: true })),
    ).toBe(undefined);
    expect(chatKeyAction({ ...up, isComposing: true }, state({ composerEmpty: true }))).toBe(
      undefined,
    );
  });

  it('lists every key in the ? sheet with a text', () => {
    const items = chatShortcutItems();
    expect(items.map((i) => i.id)).toEqual(['newChat', 'stop', 'editLast']);
    for (const i of items) {
      expect(i.text).toBeTruthy();
      expect(i.keys.length).toBeGreaterThan(0);
    }
  });
});

describe('chat scroll', () => {
  it('counts as bottom within the slack only', () => {
    expect(isNearBottom({ scrollTop: 900, clientHeight: 100, scrollHeight: 1000 })).toBe(true);
    expect(isNearBottom({ scrollTop: 860, clientHeight: 100, scrollHeight: 1000 })).toBe(true);
    expect(isNearBottom({ scrollTop: 500, clientHeight: 100, scrollHeight: 1000 })).toBe(false);
    expect(isNearBottom({ scrollTop: 0, clientHeight: 500, scrollHeight: 400 })).toBe(true);
  });
});

describe('chat usage', () => {
  const row = (at: string, extra: Partial<UsageRow> = {}): UsageRow => ({
    at: new Date(at).getTime(),
    provider: 'p',
    model: 'claude-sonnet-5-5',
    inputTokens: 100,
    outputTokens: 10,
    cacheHit: false,
    costUsd: 0.01,
    stage: 'cloud',
    ...extra,
  });

  it('sums cloud answers per month, newest first, without failures, cache, local or rules', () => {
    const months = cloudByMonth([
      row('2026-11-03T10:00:00'),
      row('2026-12-01T10:00:00'),
      row('2026-12-02T10:00:00'),
      row('2026-12-02T11:00:00', { outcome: 'error' }),
      row('2026-12-02T12:00:00', { stage: 'local', costUsd: undefined }),
      row('2026-12-02T13:00:00', { stage: 'cache', cacheHit: true }),
      row('2026-10-02T13:00:00', { stage: 'rule' }),
    ]);
    expect(months.map((m) => m.month)).toEqual(['2026-12', '2026-11']);
    expect(months[0]).toMatchObject({ answers: 2, inputTokens: 200, outputTokens: 20 });
    expect(months[0]!.costUsd).toBeCloseTo(0.02);
  });

  it('keeps at most the asked number of months', () => {
    const rows = ['01', '02', '03', '04'].map((m) => row(`2026-${m}-10T10:00:00`));
    expect(cloudByMonth(rows, 2).map((m) => m.month)).toEqual(['2026-04', '2026-03']);
  });

  it('shows a chat line only after its first answer, the cost only when priced', () => {
    expect(threadUsage({ tokensIn: 0, tokensOut: 0, costUsd: 0 })).toBeUndefined();
    expect(threadUsage({ tokensIn: 1000, tokensOut: 234, costUsd: 0 })).not.toContain('$');
    expect(threadUsage({ tokensIn: 1000, tokensOut: 234, costUsd: 0.0123 })).toContain('$');
  });
});
