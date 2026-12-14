/**
 * The daily check-in (gap review package 4): off by default, only today's answer counts, „Wenig“ makes today count
 * with a share of its time in `planDays` (so the board and every run lay less), the plan as chat context never reads
 * it. Monday 2026-11-09, invented data.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boardInputs } from '../assemble';
import { buildBoard } from '../board';
import {
  checkInOf,
  checkInOffered,
  dayEnergy,
  energyShare,
  readCheckIn,
  withShare,
} from '../checkIn';
import { planDays } from '../days';
import { DEFAULT_PLANNER_SETTINGS, plannerSettingsSchema } from '../settings';

const TODAY = '2026-11-09';
const ON = { ...DEFAULT_PLANNER_SETTINGS, checkIn: true };
const low = { date: TODAY, energy: 'low' as const };

describe('check-in: switches and answers', () => {
  it('is off by default and asks nothing then', () => {
    expect(DEFAULT_PLANNER_SETTINGS.checkIn).toBe(false);
    expect(DEFAULT_PLANNER_SETTINGS.checkInMeds).toBe(false);
    expect(checkInOffered(DEFAULT_PLANNER_SETTINGS, undefined, TODAY)).toBe(false);
    expect(energyShare(DEFAULT_PLANNER_SETTINGS, low, TODAY)).toBeUndefined();
  });

  it('a stored settings row of an older version (no keys) still parses', () => {
    const { checkIn: _a, checkInMeds: _b, lowEnergyShare: _c, ...old } = DEFAULT_PLANNER_SETTINGS;
    expect(plannerSettingsSchema.safeParse(old).success).toBe(true);
  });

  it('is offered once a day: an answer or „Heute nicht“ ends it for today only', () => {
    expect(checkInOffered(ON, undefined, TODAY)).toBe(true);
    expect(checkInOffered(ON, low, TODAY)).toBe(false);
    expect(checkInOffered(ON, { date: TODAY, skipped: true }, TODAY)).toBe(false);
    expect(checkInOffered(ON, { ...low, date: '2026-11-08' }, TODAY)).toBe(true);
  });

  it('reads only valid answers of today', () => {
    expect(readCheckIn({ date: 'gestern', energy: 'low' })).toBeUndefined();
    expect(readCheckIn({ date: TODAY, energy: 'sehr wenig' })).toBeUndefined();
    expect(checkInOf({ ...low, date: '2026-11-08' }, TODAY)).toBeUndefined();
    expect(checkInOf({ ...low, meds: 'later' }, TODAY)).toEqual({ ...low, meds: 'later' });
  });

  it('only „Wenig“ lowers the time; „Viel“ never adds any (no pressure)', () => {
    expect(energyShare(ON, low, TODAY)).toBe(0.6);
    expect(energyShare({ ...ON, lowEnergyShare: '50' }, low, TODAY)).toBe(0.5);
    expect(energyShare(ON, { date: TODAY, energy: 'mid' }, TODAY)).toBeUndefined();
    expect(energyShare(ON, { date: TODAY, energy: 'high' }, TODAY)).toBeUndefined();
    expect(energyShare(ON, { ...low, date: '2026-11-08' }, TODAY)).toBeUndefined();
    expect(dayEnergy(ON, low, TODAY)).toEqual({ date: TODAY, share: 0.6 });
  });

  it('rounds to 5 minutes', () => {
    expect(withShare(240, 0.6)).toBe(145);
    expect(withShare(0, 0.5)).toBe(0);
  });
});

describe('check-in: the planner counts with less time', () => {
  const days = (energy?: { date: string; share: number }) =>
    planDays({
      today: TODAY,
      span: 2,
      settings: DEFAULT_PLANNER_SETTINGS,
      dayRows: [],
      calendar: [],
      ...(energy ? { energy } : {}),
    });

  it('only today, the stored rows stay as they are', () => {
    expect(days().map((d) => d.availableMin)).toEqual([240, 240]);
    expect(days({ date: TODAY, share: 0.5 }).map((d) => d.availableMin)).toEqual([120, 240]);
  });

  it('a day row with its own minutes is lowered too (the proposal follows the energy)', () => {
    const built = planDays({
      today: TODAY,
      span: 1,
      settings: DEFAULT_PLANNER_SETTINGS,
      dayRows: [{ date: TODAY, availableMin: 300, blockers: [] }],
      calendar: [],
      energy: { date: TODAY, share: 0.5 },
    });
    expect(built[0]!.availableMin).toBe(150);
  });

  it('boardInputs carries the energy into the board; free time on today shrinks', () => {
    const board = (checkIn?: unknown) => {
      const { input } = boardInputs({
        day: TODAY,
        settings: ON,
        own: { dayRows: [], itemRows: [], assignments: [], last: undefined, checkIn },
        entries: [],
        calendar: [],
        blocks: [],
        parts: [],
      });
      return buildBoard({ ...input, today: TODAY, span: 1, unplaced: [] }).days[0]!;
    };
    expect(board().availableMin).toBe(240);
    expect(board(low).availableMin).toBe(145);
    expect(board({ date: TODAY, energy: 'high' }).availableMin).toBe(240);
  });
});

describe('check-in: privacy', () => {
  it('the plan as chat context and the AI layer never read the check-in', () => {
    for (const file of ['../chatContext.ts', '../say.ts', '../localStage.ts']) {
      const src = readFileSync(new URL(file, import.meta.url), 'utf8');
      expect(src, file).not.toMatch(/checkIn|CHECK_IN/);
    }
  });

  it('the answer is kept in device-local `_meta` under one key (no synced collection)', () => {
    const src = readFileSync(new URL('../checkIn.ts', import.meta.url), 'utf8');
    expect(src).not.toMatch(/createRepo|createCollectionRepo/);
    expect(src).toMatch(/setMeta\(CHECK_IN_KEY/);
  });
});
