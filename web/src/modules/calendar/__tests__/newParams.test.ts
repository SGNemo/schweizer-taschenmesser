import { describe, expect, it } from 'vitest';
import { newDraftParams } from '../newParams';

const of = (q: string) => newDraftParams(new URLSearchParams(q));

describe('newDraftParams', () => {
  it('takes a valid start, a later end and a title', () => {
    expect(of('new=1&time=15:00&end=16:00&title=Besprechung%3A+Tokio')).toEqual({
      startTime: '15:00',
      endTime: '16:00',
      title: 'Besprechung: Tokio',
    });
  });

  it('drops a broken time, an end before the start and an overlong title', () => {
    expect(of('time=25:00&end=26:00')).toEqual({});
    expect(of('time=15:00&end=14:00')).toEqual({ startTime: '15:00' });
    expect(of(`title=${'x'.repeat(300)}`).title).toHaveLength(200);
    expect(of('new=1')).toEqual({});
  });
});
