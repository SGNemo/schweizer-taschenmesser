import { describe, expect, it } from 'vitest';
import type { BoardRow } from '../board';
import { capacityLabel, capacityShort, capacityState, capacityTile } from '../components/capacity';
import { firstDayWithRows, plannerHead } from '../head';

const row = (key: string, title = key): BoardRow =>
  ({ unitId: `${key}#0`, itemKey: key, title, minutes: 30, k: 0, of: 1 }) as BoardRow;

const day = (
  date: string,
  rows: BoardRow[] = [],
  cap: { free?: number; over?: number; appointments?: number } = {},
  isToday = false,
) => ({
  date,
  isToday,
  free: cap.free ?? 0,
  over: cap.over ?? 0,
  rows,
  blockers: [
    ...Array.from({ length: cap.appointments ?? 0 }, (_, i) => ({
      id: `cal${i}`,
      label: `Termin ${i}`,
      min: 30,
      calendar: true,
    })),
    // A habit's kept time is no appointment.
    { id: 'habit', label: 'Laufen', min: 20, calendar: false, module: 'habits' },
  ],
});

// Sunday 2026-11-15 is today; Monday follows.
const SUN = '2026-11-15';
const MON = '2026-11-16';
const WED = '2026-11-18';

describe('planner head: today, calmly, one figure (QA 7 P3/P4)', () => {
  it('rule 1: today has things → today’s free time and „heute · n Dinge“ (no „heute“ in the figure)', () => {
    const days = [
      day(SUN, [row('a'), row('b'), row('c')], { free: 80 }, true),
      day(MON, [row('d')]),
    ];
    expect(plannerHead(days)).toEqual({ value: '1 h 20 frei', detail: 'heute · 3 Dinge' });
  });

  it('rule 1: more than fits is said calmly, never as minutes over; the figure counts things (K3: no sentence)', () => {
    const two = [row('a'), { ...row('a'), unitId: 'a#1', k: 1 }, row('b')];
    expect(plannerHead([day(SUN, two, { over: 216 }, true)])).toEqual({
      value: '2',
      unit: 'Dinge',
      detail: 'heute · ziemlich voll',
    });
    expect(plannerHead([day(SUN, two, {}, true)])).toEqual({
      value: '2',
      unit: 'Dinge',
      detail: 'heute · genug geplant',
    });
    expect(plannerHead([day(SUN, two, { appointments: 1 }, true)])!.detail).toBe(
      'heute · genug geplant · 1 Termin',
    );
  });

  it('P3: today is reported even when tomorrow holds more than fits – one figure, today’s', () => {
    const days = [
      day(SUN, [row('a'), row('b')], { free: 43 }, true),
      day(MON, [row('c')], { over: 4 }),
    ];
    expect(plannerHead(days)).toEqual({ value: '43 Min frei', detail: 'heute · 2 Dinge' });
  });

  it('rule 1: appointments count in the context', () => {
    const days = [day(SUN, [row('a', 'Steuer')], { free: 30, appointments: 2 }, true)];
    expect(plannerHead(days)!.detail).toBe('heute · 1 Ding · 2 Termine');
  });

  it('rule 1: exactly one thing and no appointment → „Das reicht für heute.“ as the context (P13)', () => {
    expect(plannerHead([day(SUN, [row('a', 'Steuer')], { free: 30 }, true)])!.detail).toBe(
      'Heute: Steuer. Das reicht für heute.',
    );
  });

  it('P4: no things but three appointments today → „0 ToDos“, never „frei“', () => {
    const days = [day(SUN, [], { free: 90, appointments: 3 }, true), day(MON, [row('a')])];
    const head = plannerHead(days)!;
    expect(head).toEqual({ value: '0', unit: 'ToDos', detail: 'heute · 3 Termine' });
    expect(`${head.value} ${head.detail}`).not.toMatch(/frei/);
  });

  it('rule 2: today empty → no figure of another day; the context names the next day (phone: short)', () => {
    const days = [day(SUN, [], { free: 0 }, true), day(MON, [row('a'), row('b')], { free: 37 })];
    expect(plannerHead(days)).toEqual({
      value: '0',
      unit: 'ToDos',
      detail: 'als Nächstes: morgen, Mo. 16.',
    });
    expect(plannerHead(days, { short: true })!.detail).toBe('morgen, Mo. 16.');
    const later = [day(SUN, [], {}, true), day(MON), day('2026-11-17'), day(WED, [row('a')])];
    expect(plannerHead(later)!.detail).toBe('als Nächstes: Mi. 18.');
  });

  it('rule 2: only late money → its group as the context', () => {
    const late = [{ entry: { kind: 'invoice' } }, { entry: { kind: 'invoice' } }];
    expect(plannerHead([day(SUN, [], {}, true)], { late })).toEqual({
      value: '0',
      unit: 'ToDos',
      detail: 'Frist vorbei: 2 Rechnungen',
    });
  });

  it('rule 3: nothing anywhere → no head', () => {
    expect(plannerHead([day(SUN, [], { free: 120 }, true), day(MON)])).toBeUndefined();
    expect(plannerHead([])).toBeUndefined();
  });

  it('the page opens on the first day that holds things', () => {
    const days = [day(SUN, [], {}, true), day(MON, [row('a')]), day(WED, [row('b')])];
    expect(firstDayWithRows(days)?.date).toBe(MON);
    expect(firstDayWithRows([day(SUN)])).toBeUndefined();
  });
});

describe('capacity: more planned than fits is a state of its own', () => {
  const over = { off: false, usable: 60, planned: 100, free: 0, over: 40 };
  it('says the overrun in words on every surface; full stays full', () => {
    expect(capacityState(over)).toBe('over');
    expect(capacityLabel(over)).toBe('40 Min mehr als planbar');
    expect(capacityShort(over)).toBe('+ 40 Min mehr');
    expect(capacityTile(over)).toBe('+ 40 Min mehr');
    expect(capacityState({ ...over, planned: 60, over: 0 })).toBe('full');
    expect(capacityState({ ...over, off: true })).toBe('off');
  });
  it('the wide tile names the free time, the compact form the figure alone', () => {
    const free = { off: false, usable: 192, planned: 155, free: 37 };
    expect(capacityTile(free)).toBe('37 Min frei');
    expect(capacityShort(free)).toBe('37 Min');
  });
});
