import { afterEach, expect, it } from 'vitest';
import { setNow } from '@/core/time/now';
import { endsNextDay, newStartTime } from '../startTime';

afterEach(() => setNow());

it('starts a new appointment today at the next full hour', () => {
  setNow(() => new Date(2026, 11, 9, 15, 30).getTime());
  expect(newStartTime('2026-12-09')).toBe('16:00');
  setNow(() => new Date(2026, 11, 9, 7, 0).getTime());
  expect(newStartTime('2026-12-09')).toBe('08:00');
});

it('starts at 09:00 on another day and late in the evening', () => {
  setNow(() => new Date(2026, 11, 9, 15, 30).getTime());
  expect(newStartTime('2026-12-10')).toBe('09:00');
  setNow(() => new Date(2026, 11, 9, 23, 10).getTime());
  expect(newStartTime('2026-12-09')).toBe('09:00');
});

it('knows an appointment over midnight', () => {
  const base = { startDate: '2026-12-09', startTime: '19:00', endDate: '', endTime: '18:00' };
  expect(endsNextDay(base)).toBe(true);
  expect(endsNextDay({ ...base, endTime: '21:00' })).toBe(false);
  expect(endsNextDay({ ...base, endTime: '' })).toBe(false);
  expect(endsNextDay({ ...base, endDate: '2026-12-10', endTime: '20:00' })).toBe(true);
  expect(endsNextDay({ ...base, endDate: '2026-12-09' })).toBe(false);
});
