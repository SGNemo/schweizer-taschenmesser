import type { DriveInfo } from '@/core/platform/disk';
import type { CareEntry, DisplayModes, StartupItem, TweakState } from '@/core/platform/optimize';

/**
 * Tab "Optimieren" (PC optimieren CONCEPT §2): which Befund lines apply, and the rows of "Seit
 * deiner ersten Änderung". Pure – the tab reads, this decides; nothing here is stored.
 */

/** Windows' power-saver plan (`a1841308-…`): P1 looks for exactly this one. */
export const SAVER_PLAN = 'a1841308-3541-4fab-bc81-f71556f20b4a';
/** Windows' Balanced plan: P1's way out, only when it is listed. */
export const BALANCED_PLAN = '381b4222-f694-41f0-9685-ff5bb260df2e';
/** F1: the system drive is this full or fuller (percent, rounded). */
export const DRIVE_FULL_PCT = 85;
/** At most this many Befund lines: four rules, one line each; the tests hold it. */
export const BEFUND_MAX = 4;
/** D1: a gap this small is one timing, not a slower mode (59 Hz vs 60 Hz); as in Rust. */
export const SAME_RATE_HZ = 2;

export type BefundLine =
  /** A1: user entries that start with Windows. */
  | { id: 'autostart'; count: number }
  /** F1: the system drive is full; `drive` is its letter. */
  | { id: 'drive'; drive: string; pct: number; ssd: boolean }
  /** D1: the primary display runs below its highest rate at this resolution. */
  | { id: 'refresh'; nowHz: number; maxHz: number }
  /** P1: the saver plan on a PC without a battery; `balanced` is the plan to offer, if listed. */
  | { id: 'saver'; balanced: string | null };

/** Read and fine: what the closing line names. */
export type FineItem = 'drives' | 'refresh' | 'plan';

export interface BefundInput {
  /** `null`: not read (or the read failed). */
  startup: readonly StartupItem[] | null;
  drives: readonly DriveInfo[] | null;
  display: DisplayModes | null;
  /** The `powerPlan` setting, `null` when not read or not offered on this PC. */
  plan: TweakState | null;
  /** `null`: Windows cannot tell. */
  hasBattery: boolean | null;
}

export interface Befund {
  /** In the order A1, F1, D1, P1; the first one carries the primary action. */
  lines: BefundLine[];
  fine: FineItem[];
}

/** How full a drive is, in whole percent; `null` without a size. */
export function fillPct(d: Pick<DriveInfo, 'totalBytes' | 'freeBytes'>): number | null {
  if (!(d.totalBytes > 0)) return null;
  const used = Math.max(0, d.totalBytes - Math.max(0, d.freeBytes));
  return Math.min(100, Math.round((used / d.totalBytes) * 100));
}

/** `C:\` → `C`; anything else stays as it is. */
export const driveLetter = (root: string): string => /^([A-Za-z]):\\?$/.exec(root)?.[1] ?? root;

/** The Befund lines of CONCEPT §2.1, each only when it applies, and what was read and is fine. */
export function befundLines(input: BefundInput): Befund {
  const lines: BefundLine[] = [];
  const fine: FineItem[] = [];

  // A1: the account's own entries that start with Windows (the PC's are not Nemo's to switch).
  if (input.startup) {
    const count = input.startup.filter((i) => i.scope === 'user' && i.enabled).length;
    if (count >= 1) lines.push({ id: 'autostart', count });
  }

  // F1: the system drive only.
  const system = input.drives?.find((d) => d.isSystem);
  const pct = system ? fillPct(system) : null;
  if (system && pct !== null) {
    if (pct >= DRIVE_FULL_PCT)
      lines.push({
        id: 'drive',
        drive: driveLetter(system.root),
        pct,
        ssd: system.media === 'ssd',
      });
    else fine.push('drives');
  }

  // D1: the primary display below its highest rate at the current resolution.
  const d = input.display;
  if (d && d.nowHz > 1 && d.maxHz > 1) {
    if (d.maxHz - d.nowHz > SAME_RATE_HZ)
      lines.push({ id: 'refresh', nowHz: d.nowHz, maxHz: d.maxHz });
    else fine.push('refresh');
  }

  // P1: the saver plan, and only on a PC that says it has no battery (on a laptop it can be meant).
  const plan = input.plan;
  if (plan && plan.applicable && plan.choice) {
    if (plan.choice === SAVER_PLAN && input.hasBattery === false) {
      const balanced = plan.options.some((o) => o.id === BALANCED_PLAN) ? BALANCED_PLAN : null;
      lines.push({ id: 'saver', balanced });
    } else if (plan.choice !== SAVER_PLAN || input.hasBattery === true) fine.push('plan');
  }

  return { lines, fine };
}

/** One row of "Seit deiner ersten Änderung". */
export type SinceRow =
  { id: 'autostart'; before: number; now: number } | { id: 'plan'; before: string; now: string };

/** A change that still stands: not taken back, not overtaken by a change in Windows. */
const open = (e: CareEntry): boolean => !e.undone && !e.stale;

/**
 * The rows "before / now", from the history alone (CONCEPT §2.3): autostart entries on now and
 * before Nemo's open switches; the power plan from before the first change vs the active one.
 * Empty while no change of autostart or settings is open (the section then hides).
 */
export function sinceRows(
  history: readonly CareEntry[],
  startup: readonly StartupItem[] | null,
  tweaks: readonly TweakState[] | null,
): SinceRow[] {
  const changes = history.filter((e) => (e.kind === 'startup' || e.kind === 'tweak') && open(e));
  if (changes.length === 0) return [];
  const rows: SinceRow[] = [];

  const switches = changes.filter((e) => e.kind === 'startup');
  if (startup && switches.length > 0) {
    const now = startup.filter((i) => i.scope === 'user' && i.enabled).length;
    // Each open "off" was on before, each open "on" was off before.
    const off = switches.filter((e) => e.on === false).length;
    const on = switches.filter((e) => e.on === true).length;
    rows.push({ id: 'autostart', before: Math.max(0, now + off - on), now });
  }

  const plan = tweaks?.find((x) => x.id === 'powerPlan');
  const planOpen = changes.some((e) => e.kind === 'tweak' && e.subject === 'powerPlan');
  if (plan && planOpen && plan.original && plan.choice) {
    const label = (id: string) => plan.options.find((o) => o.id === id)?.label;
    const before = label(plan.original);
    const now = label(plan.choice);
    if (before && now) rows.push({ id: 'plan', before, now });
  }
  return rows;
}
