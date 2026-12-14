/** Package 8 (living scenes): the sign "Laufende Downloads" – the table row of modules/signs.md as cases. */
import { describe, expect, it } from 'vitest';
import { signShare } from '../lib/format';

const job = (state: string, done: number, total: number | null) => ({ state, done, total });

describe('signShare: sum of done / sum of total over the active jobs with a total', () => {
  it('sums over the active jobs that know their size', () => {
    expect(
      signShare([job('running', 50, 100), job('paused', 25, 100), job('queued', 0, 200)]),
    ).toBe(75 / 400);
  });
  it('leaves out jobs without a total and jobs that are done or failed', () => {
    expect(
      signShare([
        job('running', 30, 60),
        job('running', 999, null),
        job('done', 10, 10),
        job('failed', 0, 5),
      ]),
    ).toBe(0.5);
  });
  it('nothing running → null (the outline)', () => {
    expect(signShare([])).toBeNull();
    expect(signShare([job('done', 10, 10)])).toBeNull();
    expect(signShare([job('running', 10, null)])).toBeNull();
  });
  it('stays within 0…1', () => {
    expect(signShare([job('running', 500, 100)])).toBe(1);
    expect(signShare([job('running', -5, 100)])).toBe(0);
  });
});
