import { describe, expect, it } from 'vitest';
import { formatDay } from '@/core/time/dates';
import { dateTimeFormat } from './format';

describe('short month', () => {
  const sep = new Date(2026, 8, 28);
  const oct = new Date(2026, 9, 4);
  const short = () => dateTimeFormat({ day: 'numeric', month: 'short' });

  it('writes September the same way in both date paths', () => {
    expect(short().format(sep)).toBe('28. Sep.');
    expect(short().format(sep)).toBe(formatDay('2026-09-28', 'd. MMM'));
  });

  it('keeps ranges and parts in step', () => {
    expect(short().formatRange(sep, oct)).not.toContain('Sept');
    expect(
      short()
        .formatToParts(sep)
        .find((p) => p.type === 'month')?.value,
    ).toBe('Sep.');
  });

  it('leaves the other months and the long name alone', () => {
    expect(short().format(oct)).toBe('4. Okt.');
    expect(dateTimeFormat({ month: 'long' }).format(sep)).toBe('September');
  });
});
