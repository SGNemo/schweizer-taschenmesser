import { describe, expect, it } from 'vitest';
import { pickedMonthDate } from '../components/MonthPicker';

describe('„Monat wählen“ (QA 8 K2)', () => {
  it('a picked month opens on its first day, the running month on today', () => {
    expect(pickedMonthDate('2026-03', '2026-09-29')).toBe('2026-03-01');
    expect(pickedMonthDate('2027-09', '2026-09-29')).toBe('2027-09-01');
    expect(pickedMonthDate('2026-09', '2026-09-29')).toBe('2026-09-29');
  });
});
