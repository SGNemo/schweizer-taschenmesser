import { describe, expect, it } from 'vitest';
import type { CareEntry, CareTool, OptRead, TweakState } from '@/core/platform/optimize';
import { createFakeDisk } from '@/core/platform/fakeDisk';
import { en } from '@/i18n/locales/en';
import { entryText, profileLine } from '../components/HistoryTab';
import { description } from '../components/Profiles';
import { undoMessage } from '../components/useTweakActions';
import {
  BALANCED_PLAN,
  HIGH_PLAN,
  lastProfileEntry,
  playRows,
  profilePlan,
  profilesShown,
  SAVER_PLAN,
  type ProfileInput,
} from '../logic/optimize';
import { tDisk } from '@/strings.disk';

const LABEL: Record<string, string> = {
  [BALANCED_PLAN]: 'Ausbalanciert',
  [HIGH_PLAN]: 'Höchstleistung',
  [SAVER_PLAN]: 'Energiesparmodus',
};

const plan = (choice: string, ids = [BALANCED_PLAN, HIGH_PLAN, SAVER_PLAN]): TweakState => ({
  id: 'powerPlan',
  group: 'power',
  kind: 'choice',
  on: null,
  custom: false,
  choice,
  options: ids.map((id) => ({ id, label: LABEL[id]! })),
  changedHere: false,
  applicable: true,
  readable: true,
  risk: 'low',
  sourceUrl: 'https://learn.microsoft.com/x',
  refresh: 'none',
  original: null,
});

const ALL_TOOLS: CareTool[] = [
  'powerSettings',
  'displayAdvanced',
  'graphicsSettings',
  'gamingCaptures',
  'gameMode',
  'notifications',
  'appsFeatures',
];
const unverified: OptRead[] = [
  { id: 'gameMode', state: 'notChecked' },
  { id: 'capture', state: 'notChecked' },
  { id: 'windowed', state: 'notChecked' },
];

const input = (over: Partial<ProfileInput> = {}): ProfileInput => ({
  plan: plan(BALANCED_PLAN),
  hasBattery: false,
  reads: unverified,
  display: { nowHz: 60, maxHz: 144 },
  tools: { build: 26100, tools: ALL_TOOLS },
  ...over,
});

describe('profilePlan (CONCEPT §4)', () => {
  it('"Spielen" with "Höchstleistung" listed: one change, three Windows steps, unverified Game Mode a step', () => {
    const p = profilePlan('play', input());
    expect(p.change).toEqual({
      from: BALANCED_PLAN,
      to: HIGH_PLAN,
      fromLabel: 'Ausbalanciert',
      toLabel: 'Höchstleistung',
    });
    expect(p.noHighPlan).toBe(false);
    expect(p.steps.map((s) => s.id)).toEqual(['capture', 'windowed', 'dnd', 'gameMode']);
    // Unverified reads never claim a state.
    expect(p.steps.every((s) => s.state.kind === 'cannotCheck')).toBe(true);
    expect(p.fine).toEqual([]);
  });

  it('without "Höchstleistung" the Nemo part is the fallback line, nothing to change', () => {
    const p = profilePlan(
      'play',
      input({ plan: plan(BALANCED_PLAN, [BALANCED_PLAN, SAVER_PLAN]) }),
    );
    expect(p.change).toBeNull();
    expect(p.noHighPlan).toBe(true);
    // A PC with one plan only (modern standby) is the same fallback.
    const lone = { ...plan(BALANCED_PLAN, [BALANCED_PLAN]), applicable: false };
    expect(profilePlan('play', input({ plan: lone })).noHighPlan).toBe(true);
  });

  it('already on "Höchstleistung": no change, "Schon so"; a verified Game Mode on fits too', () => {
    const reads: OptRead[] = [
      { id: 'gameMode', state: 'on' },
      { id: 'capture', state: 'on' },
      { id: 'windowed', state: 'off' },
    ];
    const p = profilePlan('play', input({ plan: plan(HIGH_PLAN), reads }));
    expect(p.change).toBeNull();
    expect(p.fine).toEqual(['plan', 'gameMode']);
    expect(p.steps.map((s) => s.id)).toEqual(['capture', 'windowed', 'dnd']);
    expect(p.steps[0]!.state).toEqual({ kind: 'read', value: 'on' });
    // Verified "off" Game Mode stays a step with its state.
    const off = profilePlan('play', input({ reads: [{ id: 'gameMode', state: 'off' }] }));
    expect(off.steps.at(-1)).toEqual({
      id: 'gameMode',
      tool: 'gameMode',
      state: { kind: 'read', value: 'off' },
    });
  });

  it('on Windows 10 the Windows 11 steps are left out', () => {
    const p = profilePlan('play', input({ tools: { build: 19045, tools: ALL_TOOLS } }));
    expect(p.steps.map((s) => s.id)).toEqual(['capture', 'gameMode']);
    // A build that cannot be read counts as the first Windows 10.
    expect(profilePlan('play', input({ tools: null })).steps).toEqual([]);
  });

  it('"Akku" goes to the saver plan with the steps background and capture', () => {
    const p = profilePlan('battery', input());
    expect(p.change?.to).toBe(SAVER_PLAN);
    expect(p.steps.map((s) => s.id)).toEqual(['background', 'capture']);
    expect(p.noHighPlan).toBe(false);
  });

  it('"Akku" is shown only with a battery and a listed saver plan', () => {
    expect(profilesShown({ plan: plan(BALANCED_PLAN), hasBattery: false })).toEqual(['play']);
    expect(profilesShown({ plan: plan(BALANCED_PLAN), hasBattery: null })).toEqual(['play']);
    expect(profilesShown({ plan: plan(BALANCED_PLAN), hasBattery: true })).toEqual([
      'play',
      'battery',
    ]);
    expect(
      profilesShown({ plan: plan(BALANCED_PLAN, [BALANCED_PLAN, HIGH_PLAN]), hasBattery: true }),
    ).toEqual(['play']);
  });
});

describe('group "Spielen"', () => {
  it('rows in order; G3 and G8 only from build 22000; only verified rows offer "Nachsehen"', () => {
    const rows = playRows(input());
    expect(rows.map((r) => r.id)).toEqual(['capture', 'gameMode', 'windowed', 'refresh', 'dnd']);
    expect(rows.every((r) => !r.verified)).toBe(true);
    expect(rows.find((r) => r.id === 'refresh')!.state).toEqual({
      kind: 'hz',
      nowHz: 60,
      maxHz: 144,
    });
    expect(playRows(input({ tools: { build: 21999, tools: ALL_TOOLS } })).map((r) => r.id)).toEqual(
      ['capture', 'gameMode', 'refresh'],
    );
    const verified = playRows(input({ reads: [{ id: 'capture', state: 'managed' }] }));
    expect(verified.find((r) => r.id === 'capture')).toMatchObject({
      verified: true,
      state: { kind: 'read', value: 'managed' },
    });
  });
});

const entry = (over: Partial<CareEntry>): CareEntry => ({
  id: 1,
  at: 10,
  kind: 'tweak',
  subject: 'powerPlan',
  label: 'Höchstleistung',
  bytes: 0,
  files: 0,
  permanent: false,
  on: null,
  canUndo: true,
  undone: false,
  ...over,
});

describe('journal lines of package 2', () => {
  it('a profile entry names the profile and the plans; G7 says off/on', () => {
    const e = entry({ profile: 'play', from: BALANCED_PLAN, to: HIGH_PLAN });
    expect(entryText(e)).toBe('Voreinstellung „Spielen“ übernommen');
    expect(profileLine(e, plan(BALANCED_PLAN).options)).toBe(
      'Energiesparplan: Ausbalanciert → Höchstleistung',
    );
    expect(profileLine(entry({}), plan(BALANCED_PLAN).options)).toBeNull();
    expect(entryText(entry({ subject: 'pointerPrecision', on: false, label: '' }))).toBe(
      'Mausbeschleunigung: Ein → Aus',
    );
    expect(entryText(entry({ subject: 'pointerPrecision', on: true, label: '' }))).toBe(
      'Mausbeschleunigung: Aus → Ein',
    );
  });

  it('the card line comes from the newest open entry of that profile only', () => {
    const list = [
      entry({ id: 3, profile: 'play', undone: true }),
      entry({ id: 2, profile: 'play' }),
      entry({ id: 4, profile: 'battery' }),
      entry({ id: 5 }),
    ];
    expect(lastProfileEntry(list, 'play')?.id).toBe(2);
    expect(lastProfileEntry(list, 'battery')?.id).toBe(4);
    expect(lastProfileEntry(null, 'play')).toBeNull();
  });
});

describe('profile texts', () => {
  it('counts say both plural forms and "Alles schon so" for nothing', () => {
    for (const s of [tDisk.opt.profile, en.disk.opt.profile]) {
      expect(s.counts(0, 0)).toBe(s.allSet);
      expect(s.counts(1, 3)).toMatch(/·/);
      expect(s.counts(0, 1)).not.toMatch(/·/);
    }
    expect(tDisk.opt.profile.counts(1, 3)).toBe('1 Änderung · 3 Hinweise');
    expect(tDisk.opt.profile.counts(2, 1)).toBe('2 Änderungen · 1 Hinweis');
  });
});

describe('the fake keeps the native rules for profiles', () => {
  it('refuses a profile on another setting or another plan, and notes it on the entry', async () => {
    const o = createFakeDisk().optimize;
    await expect(o.setTweak('powerPlan', SAVER_PLAN, 'play')).rejects.toThrow('bad-target');
    await expect(o.setTweak('animations', false, 'play')).rejects.toThrow('bad-target');
    const id = await o.setTweak('powerPlan', HIGH_PLAN, 'play');
    const e = (await o.history()).entries.find((x) => x.id === id)!;
    expect(e).toMatchObject({ profile: 'play', from: BALANCED_PLAN, to: HIGH_PLAN });
    expect((await o.reads()).every((r) => r.state === 'notChecked')).toBe(true);
  });
});

describe('council round 1', () => {
  it('the fallback needs plans that were read; unread plans say only "cannot check"', () => {
    const unread = profilePlan('play', input({ plan: null }));
    expect(unread).toMatchObject({ change: null, noHighPlan: false, planUnread: true, fine: [] });
    const read = profilePlan('play', input());
    expect(read.planUnread).toBe(false);
  });

  it('the card names the plan only when it changes it, and only the steps that are left', () => {
    expect(description(profilePlan('play', input()))).toBe(
      'Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig), dazu Schritte in Windows: Aufnahme aus, Nicht stören, Spiele im Fenster, Spielmodus prüfen.',
    );
    for (const p of [
      profilePlan('play', input({ plan: plan(HIGH_PLAN) })),
      profilePlan('play', input({ plan: plan(BALANCED_PLAN, [BALANCED_PLAN, SAVER_PLAN]) })),
      profilePlan('play', input({ plan: null })),
    ])
      expect(description(p)).toBe(
        'Schritte in Windows: Aufnahme aus, Nicht stören, Spiele im Fenster, Spielmodus prüfen.',
      );
    expect(
      description(
        profilePlan('play', input({ tools: { build: 26100, tools: ['powerSettings'] } })),
      ),
    ).toBe('Etwas mehr Spielraum für den Prozessor am Netzteil (auf Desktop-PCs meist wenig).');
    // True all-set: no description; the count line says it once.
    const allSet = profilePlan(
      'play',
      input({
        plan: plan(HIGH_PLAN),
        reads: [{ id: 'gameMode', state: 'on' }],
        tools: { build: 26100, tools: ['powerSettings'] },
      }),
    );
    expect(allSet.steps).toEqual([]);
    expect(description(allSet)).toBeNull();
    expect(tDisk.opt.profile.counts(0, 0)).toBe('Alles schon so.');
    const battery = profilePlan('battery', input({ plan: plan(SAVER_PLAN) }));
    expect(battery.fine).toEqual(['planSaver']);
    expect(description(battery)).toBe('Schritte in Windows: weniger Hintergrund, Aufnahme aus.');
    expect(description(profilePlan('battery', input()))).toBe(
      'Sparsamer Plan, dazu Schritte in Windows: weniger Hintergrund, Aufnahme aus.',
    );
    expect(
      description(
        profilePlan('battery', input({ tools: { build: 26100, tools: ['appsFeatures'] } })),
      ),
    ).toBe('Sparsamer Plan, dazu Schritte in Windows: weniger Hintergrund.');
  });

  it('a read plan list without an active plan counts as not read', () => {
    const p = profilePlan('play', input({ plan: { ...plan(BALANCED_PLAN), choice: null } }));
    expect(p).toMatchObject({ change: null, noHighPlan: false, planUnread: true });
  });

  it('one undo message for rows, card, notice and history', () => {
    expect(undoMessage(null)).toBe(tDisk.history.undoDone);
    expect(undoMessage(null, 'play')).toBe(
      'Voreinstellung zurückgenommen. Was du in Windows umgestellt hast, bleibt so.',
    );
    expect(undoMessage('changed-elsewhere', 'play')).toBe(tDisk.opt.profile.undoStale);
    expect(undoMessage('newer-change', 'battery')).toBe(tDisk.opt.profile.undoNewer);
    expect(undoMessage('changed-elsewhere')).toBe(tDisk.history.changedElsewhere);
    expect(undoMessage('newer-change')).toBe(tDisk.history.undoFailed);
  });
});
