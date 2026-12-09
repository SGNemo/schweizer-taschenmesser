/**
 * Setup profiles: presets of modules and tools. Pure – the wizard shows the resulting diff and
 * only then writes anything.
 */
import type { ToolManifest } from '@/core/tools/types';

export interface Profile {
  /** Texts: `t.setup.profiles[id]`. */
  id: string;
  modules: readonly string[];
  /** Non-dev tools to switch on; every other non-dev tool is switched off. */
  tools: readonly string[];
  /** Shown on the first-run question; the others only in the full "Profil und Module" step. */
  quick?: boolean;
}

/**
 * Every profile keeps `downloads`: it only exists in the desktop app (an id that is not available is dropped), and
 * there a new installation starts with it (core/modules/defaults.ts). Without it every profile card would switch
 * the System area off again.
 */
export const PROFILES: readonly Profile[] = [
  {
    id: 'everyday',
    modules: ['calendar', 'todos', 'lists', 'notes', 'people', 'downloads'],
    tools: ['calc', 'timer', 'units', 'dates', 'qr'],
    quick: true,
  },
  {
    id: 'family',
    modules: ['calendar', 'todos', 'lists', 'pantry', 'people', 'downloads'],
    tools: ['calc', 'timer', 'units'],
    quick: true,
  },
  {
    id: 'papers',
    modules: ['calendar', 'vault', 'subscriptions', 'invoices', 'downloads'],
    tools: ['calc', 'dates'],
    quick: true,
  },
  {
    id: 'study',
    modules: ['todos', 'calendar', 'notes', 'bookmarks', 'downloads'],
    tools: ['timer', 'calc', 'dates', 'units'],
    quick: true,
  },
  {
    id: 'finance',
    modules: ['finance', 'budgets', 'subscriptions', 'invoices', 'vault', 'calendar', 'downloads'],
    tools: ['calc', 'currency'],
    quick: true,
  },
  {
    id: 'productive',
    modules: ['todos', 'notes', 'calendar', 'bookmarks', 'downloads'],
    tools: ['timer', 'calc', 'dates'],
  },
  {
    id: 'minimal',
    modules: ['calendar', 'todos', 'downloads'],
    tools: ['calc'],
    quick: true,
  },
];

export interface ModuleInfo {
  id: string;
  requires?: readonly string[];
}

/** `ids` plus everything they build on (transitively). Unknown ids are dropped. */
export function withDependencies(
  ids: Iterable<string>,
  infos: readonly ModuleInfo[],
): { ids: Set<string>; viaDependency: Record<string, string[]> } {
  const byId = new Map(infos.map((i) => [i.id, i]));
  const out = new Set<string>();
  const via: Record<string, string[]> = {};
  const visit = (id: string, from?: string) => {
    const info = byId.get(id);
    if (!info) return;
    if (from) {
      const list = (via[id] ??= []);
      if (!list.includes(from)) list.push(from);
    }
    if (out.has(id)) return;
    out.add(id);
    for (const dep of info.requires ?? []) visit(dep, id);
  };
  for (const id of ids) visit(id);
  return { ids: out, viaDependency: via };
}

/** Switching a module on pulls in what it builds on; switching one off drops its dependents. */
export function toggleModule(
  selection: ReadonlySet<string>,
  id: string,
  on: boolean,
  infos: readonly ModuleInfo[],
): Set<string> {
  if (on) return withDependencies([...selection, id], infos).ids;
  const next = new Set(selection);
  next.delete(id);
  // Dependents cannot stay without it; repeat until stable (chains of requirements).
  for (let changed = true; changed;) {
    changed = false;
    for (const info of infos) {
      if (next.has(info.id) && (info.requires ?? []).some((r) => !next.has(r))) {
        next.delete(info.id);
        changed = true;
      }
    }
  }
  return next;
}

export interface SelectionDiff {
  enable: string[];
  disable: string[];
}

export function diffSelection(
  current: ReadonlySet<string>,
  target: ReadonlySet<string>,
): SelectionDiff {
  return {
    enable: [...target].filter((id) => !current.has(id)),
    disable: [...current].filter((id) => !target.has(id)),
  };
}

export interface ProfileResult {
  modules: Set<string>;
  tools: Set<string>;
  viaDependency: Record<string, string[]>;
  /** Modules on now and not in the profile that it leaves on (entries, or the planner), in `current` order. */
  kept: string[];
}

/**
 * Modules no profile ever switches off (QA round 8, E1; Sven's answer 3 a, 2026-12-09). A profile never switches
 * them on either: the planner stays off by default and in no profile.
 */
export const NEVER_SWITCHED_OFF: readonly string[] = ['planner'];

/** What is on now, for the profile to leave alone: the modules on and the entries per module. */
export interface ProfileKeep {
  current: ReadonlySet<string>;
  /** Live entries per module id (`entriesByModule`); a module missing here has none. */
  entries: Readonly<Record<string, number>>;
}

/**
 * The target state of a profile: its modules plus dependencies, and its (non-dev) tools. With `keep`, a module that
 * is on now stays on when it holds entries or is the planner (with what it builds on): a profile never makes data
 * look lost (QA round 8, E1).
 */
export function resolveProfile(
  profile: Profile,
  infos: readonly ModuleInfo[],
  tools: readonly Pick<ToolManifest, 'id'>[],
  keep?: ProfileKeep,
): ProfileResult {
  const wanted = new Set(profile.modules);
  const kept = keep
    ? [...keep.current].filter(
        (id) => !wanted.has(id) && ((keep.entries[id] ?? 0) > 0 || NEVER_SWITCHED_OFF.includes(id)),
      )
    : [];
  const { ids, viaDependency } = withDependencies([...profile.modules, ...kept], infos);
  const known = new Set(tools.map((t) => t.id));
  return {
    modules: ids,
    tools: new Set(profile.tools.filter((id) => known.has(id))),
    viaDependency,
    kept: kept.filter((id) => ids.has(id)),
  };
}

/** Modules a profile switches off: enabled now, not part of its resolved selection. */
export function modulesSwitchedOff(
  current: ReadonlySet<string>,
  result: Pick<ProfileResult, 'modules'>,
): string[] {
  return [...current].filter((id) => !result.modules.has(id));
}
