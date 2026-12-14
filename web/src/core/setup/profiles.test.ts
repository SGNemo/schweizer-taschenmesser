import { describe, expect, it } from 'vitest';
import { allManifests } from '@/core/modules/registry';
import { allTools } from '@/core/tools/registry';
import {
  diffSelection,
  modulesSwitchedOff,
  NEVER_SWITCHED_OFF,
  PROFILES,
  resolveProfile,
  toggleModule,
  withDependencies,
} from './profiles';

const infos = [
  { id: 'finance' },
  { id: 'invoices', requires: ['finance'] },
  { id: 'budgets', requires: ['finance'] },
  { id: 'todos' },
];

describe('profiles', () => {
  it('only reference modules and tools that exist', () => {
    const modules = new Set(allManifests.map((m) => m.id));
    const tools = new Set(allTools.map((t) => t.id));
    for (const p of PROFILES) {
      expect(
        p.modules.filter((m) => !modules.has(m)),
        p.id,
      ).toEqual([]);
      expect(
        p.tools.filter((x) => !tools.has(x)),
        p.id,
      ).toEqual([]);
    }
  });

  it('never puts a dev-only module into a profile, and the first-run question stays short', () => {
    const devOnly = new Set(allManifests.filter((m) => m.devOnly).map((m) => m.id));
    for (const p of PROFILES)
      expect(
        p.modules.filter((m) => devOnly.has(m)),
        p.id,
      ).toEqual([]);
    const quick = PROFILES.filter((p) => p.quick).map((p) => p.id);
    expect(quick).toEqual(['everyday', 'family', 'papers', 'study', 'finance', 'minimal']);
  });

  it('names what a profile switches off', () => {
    const all = allManifests.map((m) => ({ id: m.id, requires: m.requires }));
    const everyday = PROFILES.find((p) => p.id === 'everyday')!;
    const result = resolveProfile(everyday, all, allTools);
    const current = new Set(['calendar', 'todos', 'finance', 'invoices', 'subscriptions']);
    expect(modulesSwitchedOff(current, result).sort()).toEqual([
      'finance',
      'invoices',
      'subscriptions',
    ]);
    expect(modulesSwitchedOff(new Set(['calendar']), result)).toEqual([]);
  });

  describe('QA round 8, E1 (Sven, answer 3 a): a profile never switches off what has entries, nor the planner', () => {
    const all = allManifests.map((m) => ({ id: m.id, requires: m.requires }));
    const current = new Set([
      'calendar',
      'todos',
      'planner',
      'finance',
      'subscriptions',
      'budgets',
      'notes',
    ]);

    it('keeps a module with entries on, and names it', () => {
      for (const p of PROFILES) {
        const r = resolveProfile(p, all, allTools, {
          current,
          entries: { finance: 2, subscriptions: 1 },
        });
        expect(r.modules.has('finance'), p.id).toBe(true);
        expect(r.modules.has('subscriptions'), p.id).toBe(true);
        expect(modulesSwitchedOff(current, r), p.id).not.toContain('finance');
      }
      const study = PROFILES.find((p) => p.id === 'study')!;
      const r = resolveProfile(study, all, allTools, {
        current,
        entries: { finance: 2, subscriptions: 1 },
      });
      expect(r.kept).toEqual(['planner', 'finance', 'subscriptions']);
      // Without entries a module is still switched off as before (budgets, notes is part of the profile).
      expect(modulesSwitchedOff(current, r)).toEqual(['budgets']);
    });

    it('keeps the planner on in every profile, with what it builds on, but never switches it on', () => {
      expect(NEVER_SWITCHED_OFF).toContain('planner');
      for (const p of PROFILES) {
        expect(p.modules, p.id).not.toContain('planner');
        const on = resolveProfile(p, all, allTools, {
          current: new Set(['planner', 'todos']),
          entries: {},
        });
        expect(on.modules.has('planner'), p.id).toBe(true);
        expect(on.modules.has('todos'), p.id).toBe(true);
        const off = resolveProfile(p, all, allTools, {
          current: new Set(['calendar']),
          entries: {},
        });
        expect(off.modules.has('planner'), p.id).toBe(false);
        expect(off.kept, p.id).toEqual([]);
      }
    });

    it('keeps what a kept module builds on (budgets with entries keeps finance)', () => {
      const minimal = PROFILES.find((p) => p.id === 'minimal')!;
      const r = resolveProfile(minimal, all, allTools, {
        current: new Set(['finance', 'budgets']),
        entries: { budgets: 1 },
      });
      expect(r.kept).toEqual(['budgets']);
      expect(r.modules.has('finance')).toBe(true);
      expect(r.viaDependency.finance).toEqual(['budgets']);
    });

    it('does not keep a module that is off, even with entries', () => {
      const minimal = PROFILES.find((p) => p.id === 'minimal')!;
      const r = resolveProfile(minimal, all, allTools, {
        current: new Set(['calendar']),
        entries: { finance: 5 },
      });
      expect(r.modules.has('finance')).toBe(false);
    });
  });

  it('declares only existing requirements without cycles', () => {
    const ids = new Set(allManifests.map((m) => m.id));
    for (const m of allManifests) {
      for (const r of m.requires ?? []) expect(ids.has(r), `${m.id} → ${r}`).toBe(true);
      expect(m.requires ?? []).not.toContain(m.id);
    }
    expect(allManifests.find((m) => m.id === 'invoices')?.requires).toContain('finance');
  });

  it('pulls in dependencies and reports why', () => {
    const r = withDependencies(['invoices'], infos);
    expect([...r.ids].sort()).toEqual(['finance', 'invoices']);
    expect(r.viaDependency).toEqual({ finance: ['invoices'] });
  });

  it('resolves a profile with its dependencies and ignores unknown ids', () => {
    const r = resolveProfile(
      {
        id: 'x',
        modules: ['invoices', 'gone'],
        tools: ['calc', 'gone'],
      },
      infos,
      [{ id: 'calc' }],
    );
    expect([...r.modules].sort()).toEqual(['finance', 'invoices']);
    expect([...r.tools]).toEqual(['calc']);
  });

  it('every real profile resolves to a consistent set', () => {
    for (const p of PROFILES) {
      const r = resolveProfile(p, allManifests, allTools);
      for (const id of r.modules) {
        for (const dep of allManifests.find((m) => m.id === id)?.requires ?? [])
          expect(r.modules.has(dep), `${p.id}: ${id} needs ${dep}`).toBe(true);
      }
    }
  });

  it('switching on adds what a module builds on, switching off drops dependents', () => {
    const on = toggleModule(new Set(['todos']), 'budgets', true, infos);
    expect([...on].sort()).toEqual(['budgets', 'finance', 'todos']);
    const off = toggleModule(
      new Set(['todos', 'finance', 'budgets', 'invoices']),
      'finance',
      false,
      infos,
    );
    expect([...off]).toEqual(['todos']);
  });

  it('diffs the current against the target state', () => {
    expect(diffSelection(new Set(['a', 'b']), new Set(['b', 'c']))).toEqual({
      enable: ['c'],
      disable: ['a'],
    });
    expect(diffSelection(new Set(['a']), new Set(['a']))).toEqual({ enable: [], disable: [] });
  });
});
