import { describe, expect, it } from 'vitest';
import type { ExchangeFile, ExchangeFileState } from '@/core/platform/types';
import { arrivalState, toArrivals } from '../arrivals';

const file = (over: Partial<ExchangeFile> = {}): ExchangeFile => ({
  token: 't1',
  peer: 'p1',
  id: 'f1',
  direction: 'in',
  name: 'foto.jpg',
  size: 1000,
  mime: 'image/jpeg',
  risk: 'plain',
  state: 'done',
  reason: null,
  done: 1000,
  at: 5,
  ...over,
});

describe('arrivalState', () => {
  it('maps the exchange states to the four Eingang states', () => {
    expect(arrivalState('receiving')).toBe('run');
    expect(arrivalState('done')).toBe('done');
    for (const s of ['mismatch', 'full', 'failed', 'refused'] as ExchangeFileState[])
      expect(arrivalState(s)).toBe('problem');
    for (const s of ['asking', 'paused', 'waiting', 'queued'] as ExchangeFileState[])
      expect(arrivalState(s)).toBe('wait');
  });
});

describe('toArrivals', () => {
  const names = new Map([['p1', 'Pixel 7']]);

  it('drops outgoing files and ones that never arrived', () => {
    const list = toArrivals(
      [
        file({ token: 'in' }),
        file({ token: 'out', direction: 'out' }),
        file({ token: 'c', state: 'cancelled' }),
        file({ token: 'd', state: 'declined' }),
        file({ token: 'w', state: 'withdrawn' }),
      ],
      names,
    );
    expect(list.map((a) => a.key)).toEqual(['in']);
  });

  it('maps the device name; an unknown peer gives null', () => {
    const [known, unknown] = toArrivals([file(), file({ token: 't2', peer: 'zz' })], names);
    expect(known!.from).toBe('Pixel 7');
    expect(unknown!.from).toBeNull();
  });

  it('offers „Öffnen“ only for a finished plain file', () => {
    const list = toArrivals(
      [
        file({ token: 'a' }),
        file({ token: 'b', risk: 'other' }),
        file({ token: 'c', state: 'receiving', done: 10 }),
      ],
      names,
    );
    expect(list.map((a) => a.canOpen)).toEqual([true, false, false]);
    expect(list[2]!.state).toBe('run');
  });

  it('never carries a path', () => {
    const [a] = toArrivals([file()], names);
    expect(a).not.toHaveProperty('path');
    expect(Object.keys(a!).sort()).toEqual(
      [
        'asks',
        'at',
        'canFile',
        'canOpen',
        'done',
        'from',
        'key',
        'mime',
        'name',
        'size',
        'state',
      ].sort(),
    );
  });

  it('`asks` is true only for a file waiting to be accepted', () => {
    const states: ExchangeFileState[] = [
      'asking',
      'receiving',
      'paused',
      'done',
      'failed',
      'refused',
      'mismatch',
    ];
    const list = toArrivals(
      states.map((state, i) => file({ token: `t${i}`, state })),
      names,
    );
    expect(list.filter((a) => a.asks).map((a) => a.key)).toEqual(['t0']);
  });

  it('canFile only for an incoming, done, plain file of at most 10 MB', () => {
    const tenMb = 10 * 1024 * 1024;
    const can = (over: Partial<ExchangeFile>) => toArrivals([file(over)], names)[0]?.canFile;
    expect(can({})).toBe(true);
    expect(can({ size: tenMb })).toBe(true);
    expect(can({ size: tenMb + 1 })).toBe(false);
    expect(can({ risk: 'other' })).toBe(false);
    expect(can({ state: 'receiving' })).toBe(false);
    expect(can({ direction: 'out' })).toBeUndefined();
  });
});
