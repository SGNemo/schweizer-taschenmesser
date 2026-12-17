import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus, type EventMap } from '@/core/events';
import type { DueNotification } from '@/core/modules/types';
import { loadAcked } from './ack';
import { answerDone, answerLater } from './answer';
import { applyLimit } from './policy';
import { getSnoozed, SNOOZES_TABLE, snoozeOptions } from './snooze';

const at = (h: number, m = 0) => new Date(2026, 11, 16, h, m).getTime();
const heard: EventMap['reminder.answered'][] = [];

beforeEach(async () => {
  await db.table('_settings').clear();
  await db.table(SNOOZES_TABLE).clear();
  heard.length = 0;
  bus.clear();
  bus.on('reminder.answered', (a) => void heard.push(a));
});

describe('answers to a reminder', () => {
  it('a source that answers itself hears „Erledigt“ and „Später“; no snooze entry is written', async () => {
    const n = { key: 'planner:at:2026-12-16T1630:r2', title: 'Pfand', ownAnswer: true as const };
    await answerDone(n);
    await answerLater(n, '15min', at(16, 40));
    expect(heard).toEqual([
      { key: 'planner:at:2026-12-16T1630', answer: 'done' },
      { key: 'planner:at:2026-12-16T1630', answer: 'later', until: at(16, 55) },
    ]);
    expect(await getSnoozed(at(16, 40))).toEqual([]);
    expect((await loadAcked()).has('planner:at:2026-12-16T1630')).toBe(true);
  });

  it('every other reminder keeps its snooze entry and emits nothing', async () => {
    await answerLater({ key: 'calendar:e1', title: 'Arzt' }, '1h', at(10));
    await answerDone({ key: 'calendar:e2' });
    expect(heard).toEqual([]);
    expect((await getSnoozed(at(10))).map((e) => e.until)).toEqual([at(11)]);
  });

  it('„+15 Min“ only for a source that moves its own time, „Am PC“ never for it', () => {
    expect(snoozeOptions(at(10), 'android', true)).toEqual(['15min', '1h', 'evening', 'tomorrow']);
    expect(snoozeOptions(at(10), 'android')).toEqual(['10min', '1h', 'evening', 'tomorrow', 'pc']);
  });
});

describe('exact times and the hourly limit', () => {
  it('a time set to the minute is never folded and does not count; its repeats do', () => {
    const n = (key: string, m: number, extra: Partial<DueNotification> = {}): DueNotification => ({
      key,
      at: at(16, m),
      title: key,
      ...extra,
    });
    const out = applyLimit(
      [
        n('a', 15, { exact: true }),
        n('b', 30, { exact: true }),
        n('c', 30, { exact: true }),
        n('d', 45, { exact: true }),
        n('e', 50),
        n('f', 55),
        n('a:r1', 30),
        n('a:r2', 45),
      ],
      3,
      (count) => ({ title: `${count}` }),
    );
    const keys = out.map((x) => x.key);
    expect(keys.filter((k) => /^[a-d]$/.test(k))).toEqual(['a', 'b', 'c', 'd']);
    expect(keys.some((k) => k.startsWith('summary:'))).toBe(true);
    expect(keys).toContain('e');
  });
});
