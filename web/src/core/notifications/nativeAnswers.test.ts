import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus, type EventMap } from '@/core/events';
import { setNow } from '@/core/time/now';
import { loadAcked } from './ack';
import { applyNoticeAnswers } from './nativeAnswers';

const T = new Date(2026, 11, 16, 16, 40).getTime();
const heard: EventMap['reminder.answered'][] = [];

beforeEach(async () => {
  await db.table('_settings').clear();
  heard.length = 0;
  bus.clear();
  bus.on('reminder.answered', (a) => void heard.push(a));
  setNow(() => T);
});

describe('taps on a notice', () => {
  it('„Erledigt“ and „+15 Min“ answer like the buttons in the app, each reminder once', async () => {
    await applyNoticeAnswers([
      { key: 'planner:at:2026-12-16T1630:r1', answer: 'later15' },
      { key: 'planner:at:2026-12-16T1630:r1', answer: 'later15' },
      { key: 'planner:at:2026-12-16T1700', answer: 'done' },
    ]);
    expect(heard).toEqual([
      { key: 'planner:at:2026-12-16T1630', answer: 'later', until: T + 15 * 60_000 },
      { key: 'planner:at:2026-12-16T1700', answer: 'done' },
    ]);
    const acked = await loadAcked();
    expect(acked.has('planner:at:2026-12-16T1630')).toBe(true);
    expect(acked.has('planner:at:2026-12-16T1700')).toBe(true);
  });
});
