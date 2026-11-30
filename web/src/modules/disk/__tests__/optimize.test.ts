import { describe, expect, it } from 'vitest';
import type { DriveInfo } from '@/core/platform/disk';
import type { CareEntry, StartupItem, TweakState } from '@/core/platform/optimize';
import { FOLD_KEYS, loadFold, saveFold } from '../optimizeFolds';
import { getMeta, setMeta } from '@/core/db/metaKv';
import {
  BALANCED_PLAN,
  BEFUND_MAX,
  befundLines,
  driveLetter,
  fillPct,
  SAVER_PLAN,
  sinceRows,
  type BefundInput,
} from '../logic/optimize';

const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

const item = (id: string, enabled: boolean, scope: 'user' | 'machine' = 'user'): StartupItem => ({
  id,
  name: id,
  command: `${id}.exe`,
  program: id,
  scope,
  source: 'run',
  enabled,
  switchable: scope === 'user',
});

const drive = (over: Partial<DriveInfo> = {}): DriveInfo => ({
  root: 'C:\\',
  label: 'System',
  fileSystem: 'NTFS',
  kind: 'fixed',
  media: 'ssd',
  totalBytes: 100,
  freeBytes: 50,
  bus: 'nvme',
  model: null,
  isSystem: true,
  health: { status: 'ok', temperatureC: null, gap: null },
  ...over,
});

const plan = (choice: string, ids = [BALANCED_PLAN, SAVER_PLAN], original: string | null = null) =>
  ({
    id: 'powerPlan',
    group: 'power',
    kind: 'choice',
    on: null,
    custom: false,
    choice,
    options: ids.map((id) => ({
      id,
      label:
        id === BALANCED_PLAN
          ? 'Ausbalanciert'
          : id === SAVER_PLAN
            ? 'Energiesparmodus'
            : 'Höchstleistung',
    })),
    changedHere: original !== null,
    applicable: true,
    readable: true,
    risk: 'low',
    sourceUrl: 'https://learn.microsoft.com/x',
    refresh: 'none',
    original,
  }) satisfies TweakState;

const none: BefundInput = {
  startup: null,
  drives: null,
  display: null,
  plan: null,
  hasBattery: null,
};

const ids = (input: Partial<BefundInput>) =>
  befundLines({ ...none, ...input }).lines.map((l) => l.id);

describe('Befund lines (CONCEPT §2.1)', () => {
  it('A1: one user entry on is enough; entries of the whole PC and switched-off ones never count', () => {
    expect(ids({ startup: [] })).toEqual([]);
    expect(ids({ startup: [item('a', false), item('m', true, 'machine')] })).toEqual([]);
    const one = befundLines({ ...none, startup: [item('a', true), item('b', false)] });
    expect(one.lines).toEqual([{ id: 'autostart', count: 1 }]);
    expect(befundLines({ ...none, startup: [item('a', true), item('b', true)] }).lines).toEqual([
      { id: 'autostart', count: 2 },
    ]);
  });

  it('F1: the system drive at 85 % and above, not at 84 %; other drives never', () => {
    expect(ids({ drives: [drive({ freeBytes: 16 })] })).toEqual([]); // 84 %
    expect(befundLines({ ...none, drives: [drive({ freeBytes: 15 })] }).lines).toEqual([
      { id: 'drive', drive: 'C', pct: 85, ssd: true },
    ]);
    expect(
      befundLines({ ...none, drives: [drive({ freeBytes: 15, media: 'hdd' })] }).lines,
    ).toEqual([{ id: 'drive', drive: 'C', pct: 85, ssd: false }]);
    // A full data drive is not the system drive.
    expect(
      ids({
        drives: [drive({ isSystem: false, freeBytes: 1 }), drive({ root: 'D:\\', freeBytes: 90 })],
      }),
    ).toEqual([]);
    expect(ids({ drives: [drive({ totalBytes: 0, freeBytes: 0 })] })).toEqual([]);
    expect(befundLines({ ...none, drives: [drive({ freeBytes: 16 })] }).fine).toEqual(['drives']);
  });

  it('D1: below the highest rate only (60/60 fine, 60/144 a line)', () => {
    expect(ids({ display: { nowHz: 60, maxHz: 60 } })).toEqual([]);
    expect(befundLines({ ...none, display: { nowHz: 60, maxHz: 60 } }).fine).toEqual(['refresh']);
    expect(befundLines({ ...none, display: { nowHz: 60, maxHz: 144 } }).lines).toEqual([
      { id: 'refresh', nowHz: 60, maxHz: 144 },
    ]);
    expect(ids({ display: { nowHz: 1, maxHz: 144 } })).toEqual([]);
    // 59 vs 60 Hz (and 2 Hz apart) is one timing: fine, no line; 3 Hz apart is a line.
    expect(ids({ display: { nowHz: 59, maxHz: 60 } })).toEqual([]);
    expect(befundLines({ ...none, display: { nowHz: 59, maxHz: 60 } }).fine).toEqual(['refresh']);
    expect(ids({ display: { nowHz: 142, maxHz: 144 } })).toEqual([]);
    expect(ids({ display: { nowHz: 57, maxHz: 60 } })).toEqual(['refresh']);
    expect(befundLines({ ...none, display: null }).fine).toEqual([]);
  });

  it('P1: the saver plan on a PC without a battery; never with one, never when unknown', () => {
    expect(befundLines({ ...none, plan: plan(SAVER_PLAN), hasBattery: false }).lines).toEqual([
      { id: 'saver', balanced: BALANCED_PLAN },
    ]);
    expect(ids({ plan: plan(SAVER_PLAN), hasBattery: true })).toEqual([]);
    expect(befundLines({ ...none, plan: plan(SAVER_PLAN), hasBattery: true }).fine).toEqual([
      'plan',
    ]);
    expect(ids({ plan: plan(SAVER_PLAN), hasBattery: null })).toEqual([]);
    expect(befundLines({ ...none, plan: plan(SAVER_PLAN), hasBattery: null }).fine).toEqual([]);
    // Another plan is fine.
    expect(befundLines({ ...none, plan: plan(BALANCED_PLAN), hasBattery: false }).fine).toEqual([
      'plan',
    ]);
    // Balanced not listed: the line stays, without a plan to offer.
    expect(
      befundLines({ ...none, plan: plan(SAVER_PLAN, [SAVER_PLAN, HIGH]), hasBattery: false }).lines,
    ).toEqual([{ id: 'saver', balanced: null }]);
    // The saver plan not listed (or not offered on this PC): no line.
    expect(ids({ plan: { ...plan(SAVER_PLAN), choice: null }, hasBattery: false })).toEqual([]);
    expect(ids({ plan: { ...plan(SAVER_PLAN), applicable: false }, hasBattery: false })).toEqual(
      [],
    );
  });

  it('keeps the order A1, F1, D1, P1 and at most four lines', () => {
    const all = befundLines({
      startup: [item('a', true)],
      drives: [drive({ freeBytes: 5 })],
      display: { nowHz: 60, maxHz: 165 },
      plan: plan(SAVER_PLAN),
      hasBattery: false,
    });
    expect(all.lines.map((l) => l.id)).toEqual(['autostart', 'drive', 'refresh', 'saver']);
    expect(all.lines.length).toBeLessThanOrEqual(BEFUND_MAX);
    expect(all.fine).toEqual([]);
  });

  it('names every checked fine item when nothing is to do', () => {
    const fine = befundLines({
      startup: [item('a', false)],
      drives: [drive()],
      display: { nowHz: 144, maxHz: 144 },
      plan: plan(BALANCED_PLAN),
      hasBattery: false,
    });
    expect(fine.lines).toEqual([]);
    expect(fine.fine).toEqual(['drives', 'refresh', 'plan']);
  });

  it('helpers: fill percent and drive letter', () => {
    expect(fillPct({ totalBytes: 512, freeBytes: 41 })).toBe(92);
    expect(fillPct({ totalBytes: 0, freeBytes: 0 })).toBeNull();
    expect(driveLetter('C:\\')).toBe('C');
    expect(driveLetter('D:')).toBe('D');
    expect(driveLetter('/mnt/x')).toBe('/mnt/x');
  });
});

let nextId = 1;
const entry = (over: Partial<CareEntry>): CareEntry => ({
  id: nextId++,
  at: 1,
  kind: 'startup',
  subject: 'run:a',
  label: 'a',
  bytes: 0,
  files: 0,
  permanent: false,
  on: false,
  canUndo: true,
  undone: false,
  ...over,
});

describe('since rows (CONCEPT §2.3)', () => {
  const startup = [item('a', false), item('b', true), item('c', true), item('m', true, 'machine')];

  it('is empty without an open change; clean-ups do not count', () => {
    expect(sinceRows([], startup, [plan(BALANCED_PLAN)])).toEqual([]);
    expect(sinceRows([entry({ kind: 'cleanup', subject: 'temp', on: null })], startup, [])).toEqual(
      [],
    );
    expect(sinceRows([entry({ undone: true })], startup, [])).toEqual([]);
    expect(sinceRows([entry({ stale: true })], startup, [])).toEqual([]);
  });

  it('autostart: before = now + open "off" − open "on"', () => {
    expect(sinceRows([entry({ subject: 'run:a', on: false })], startup, null)).toEqual([
      { id: 'autostart', before: 3, now: 2 },
    ]);
    // Switched off and on again: net nothing, the row still says so.
    expect(
      sinceRows(
        [entry({ subject: 'run:a', on: false }), entry({ subject: 'run:a', on: true })],
        startup,
        null,
      ),
    ).toEqual([{ id: 'autostart', before: 2, now: 2 }]);
    // Taken back and stale changes are not counted.
    expect(
      sinceRows(
        [
          entry({ subject: 'run:x', on: false }),
          entry({ subject: 'run:y', on: false, undone: true }),
          entry({ subject: 'run:z', on: true, stale: true }),
        ],
        startup,
        null,
      ),
    ).toEqual([{ id: 'autostart', before: 3, now: 2 }]);
  });

  it('plan: the plan from before the first change vs the active one, only while open', () => {
    const tweaks = [plan(HIGH, [BALANCED_PLAN, SAVER_PLAN, HIGH], BALANCED_PLAN)];
    const open = entry({ kind: 'tweak', subject: 'powerPlan', on: null });
    expect(sinceRows([open], startup, tweaks)).toEqual([
      { id: 'plan', before: 'Ausbalanciert', now: 'Höchstleistung' },
    ]);
    // No original (not listed any more): no row, and nothing else of the journal is used.
    expect(sinceRows([open], startup, [plan(HIGH, [SAVER_PLAN, HIGH], null)])).toEqual([]);
    // The plan change taken back: no plan row even if a stale original lingers.
    expect(sinceRows([{ ...open, undone: true }], startup, tweaks)).toEqual([]);
    // Another setting's change does not make a plan row.
    expect(
      sinceRows([entry({ kind: 'tweak', subject: 'animations', on: false })], startup, tweaks),
    ).toEqual([]);
  });
});

describe('fold states (device-local, booleans only)', () => {
  it('stores only booleans under the optimize keys and ignores anything else', async () => {
    await saveFold('befund', false);
    await saveFold('ruhiger', true);
    await saveFold('since', false);
    for (const key of Object.values(FOLD_KEYS)) {
      const v = await getMeta<unknown>(key);
      expect(v === undefined || typeof v === 'boolean', key).toBe(true);
    }
    expect(await loadFold('befund')).toBe(false);
    // A foreign value (never written by the tab) is treated as unset.
    await setMeta(FOLD_KEYS.start, 3);
    expect(await loadFold('start')).toBeUndefined();
    // Even a careless caller cannot store a non-boolean.
    await saveFold('energie', 'yes' as unknown as boolean);
    expect(await getMeta(FOLD_KEYS.energie)).toBe(false);
  });

  it("the keys are the module's own and name no PC value", () => {
    for (const key of Object.values(FOLD_KEYS)) expect(key).toMatch(/^disk\.optimizeOpen\.[a-z]+$/);
  });
});
