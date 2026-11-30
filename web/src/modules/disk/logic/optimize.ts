import type { DriveInfo } from '@/core/platform/disk';
import type {
  CareEntry,
  CareProfile,
  CareTool,
  CareTools,
  DisplayModes,
  GraphicsDriver,
  OptRead,
  OptReadValue,
  RamSpeed,
  StartupItem,
  TweakState,
} from '@/core/platform/optimize';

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

// ---- package 2: the group "Spielen" and the profiles (CONCEPT §3 G1–G3, G8, D1; §4) ----

/** Windows' plan "Höchstleistung": the profile "Spielen" switches to exactly this one. */
export const HIGH_PLAN = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';
/** Rows that exist only from Windows 11 on (G3, G8); their tools stay for other rows. */
export const WIN11_BUILD = 22000;

/** What a row of "Spielen" or a profile step can say about its state. */
export type PlayState =
  | { kind: 'read'; value: OptReadValue }
  | { kind: 'hz'; nowHz: number; maxHz: number }
  /** Nothing Nemo can read (G8) or a failed read: `opt.state.cannotCheck`. */
  | { kind: 'cannotCheck' };

export type PlayRowId = 'capture' | 'gameMode' | 'windowed' | 'refresh' | 'dnd';

export interface PlayRow {
  id: PlayRowId;
  tool: CareTool;
  state: PlayState;
  /** A verified read: the row offers "Nachsehen". */
  verified: boolean;
}

/** The rows of `#spielen` in their order, with the jump and the lowest build of each. */
const PLAY_ROWS: readonly { id: PlayRowId; tool: CareTool; minBuild: number }[] = [
  { id: 'capture', tool: 'gamingCaptures', minBuild: 0 },
  { id: 'gameMode', tool: 'gameMode', minBuild: 0 },
  { id: 'windowed', tool: 'graphicsSettings', minBuild: WIN11_BUILD },
  { id: 'refresh', tool: 'displayAdvanced', minBuild: 0 },
  { id: 'dnd', tool: 'notifications', minBuild: WIN11_BUILD },
];

export interface PlayInput {
  reads: readonly OptRead[] | null;
  display: DisplayModes | null;
  tools: CareTools | null;
}

/** A gated read's state; a row the native side did not answer for cannot be checked. */
function readState(reads: readonly OptRead[] | null, id: OptRead['id']): PlayState {
  const r = reads?.find((x) => x.id === id);
  if (!r || r.state === 'notChecked') return { kind: 'cannotCheck' };
  return { kind: 'read', value: r.state };
}

/** `notChecked` and a missing answer are not verified: no "Nachsehen", no "Schon so". */
const isVerified = (reads: readonly OptRead[] | null, id: OptRead['id']): boolean =>
  readState(reads, id).kind === 'read';

/**
 * The rows of "Spielen" this PC shows: each only when its jump exists on this build, G3 and G8
 * only from Windows 11 (a build that cannot be read counts as Windows 10).
 */
export function playRows(input: PlayInput): PlayRow[] {
  const build = input.tools?.build ?? 0;
  const tools = input.tools?.tools ?? [];
  return PLAY_ROWS.filter((r) => build >= r.minBuild && tools.includes(r.tool)).map((r) => {
    if (r.id === 'refresh') {
      const d = input.display;
      const state: PlayState =
        d && d.nowHz > 1 && d.maxHz > 1
          ? { kind: 'hz', nowHz: d.nowHz, maxHz: d.maxHz }
          : { kind: 'cannotCheck' };
      return { id: r.id, tool: r.tool, state, verified: false };
    }
    if (r.id === 'dnd')
      return { id: r.id, tool: r.tool, state: { kind: 'cannotCheck' }, verified: false };
    return {
      id: r.id,
      tool: r.tool,
      state: readState(input.reads, r.id),
      verified: isVerified(input.reads, r.id),
    };
  });
}

export type ProfileId = CareProfile;
export type ProfileStepId = 'capture' | 'windowed' | 'dnd' | 'background' | 'gameMode';

export interface ProfileStep {
  id: ProfileStepId;
  tool: CareTool;
  state: PlayState;
}

export interface ProfilePlan {
  id: ProfileId;
  /** The plan change Nemo makes (from → to), or `null` (already so, or no such plan). */
  change: { from: string; to: string; fromLabel: string; toLabel: string } | null;
  /** "Spielen" on a PC without "Höchstleistung": one line with a jump to Windows' power page. */
  noHighPlan: boolean;
  /** The power plans could not be read: the Nemo part says only `opt.state.cannotCheck`. */
  planUnread: boolean;
  /** Numbered steps the person does in Windows (only those this build has). */
  steps: ProfileStep[];
  /** What already fits – from verified or documented reads only. */
  fine: ('gameMode' | 'plan' | 'planSaver')[];
}

export interface ProfileInput extends PlayInput {
  plan: TweakState | null;
  hasBattery: boolean | null;
}

const STEPS: Record<ProfileId, readonly { id: ProfileStepId; tool: CareTool; minBuild: number }[]> =
  {
    play: [
      { id: 'capture', tool: 'gamingCaptures', minBuild: 0 },
      { id: 'windowed', tool: 'graphicsSettings', minBuild: WIN11_BUILD },
      { id: 'dnd', tool: 'notifications', minBuild: WIN11_BUILD },
    ],
    battery: [
      { id: 'background', tool: 'appsFeatures', minBuild: 0 },
      { id: 'capture', tool: 'gamingCaptures', minBuild: 0 },
    ],
  };

/** The plan a profile switches to (as `tweaks::profile_plan` natively). */
export const PROFILE_PLAN: Record<ProfileId, string> = { play: HIGH_PLAN, battery: SAVER_PLAN };

/** The profiles this PC shows: "Spielen" always, "Akku" only with a battery and a listed saver plan. */
export function profilesShown(input: Pick<ProfileInput, 'plan' | 'hasBattery'>): ProfileId[] {
  const saver = input.plan?.applicable && input.plan.options.some((o) => o.id === SAVER_PLAN);
  return input.hasBattery === true && saver ? ['play', 'battery'] : ['play'];
}

/**
 * What a profile would do on this PC (CONCEPT §4): the plan change if the target plan is listed
 * and not active, else the fallback line ("Spielen" on a PC whose plans were read and lack
 * "Höchstleistung"), or – plans not read – `planUnread`; the Windows steps
 * this build has, each with its state; and what already fits (verified reads only – an unverified
 * Game Mode becomes a Windows step).
 */
export function profilePlan(id: ProfileId, input: ProfileInput): ProfilePlan {
  const build = input.tools?.build ?? 0;
  const tools = input.tools?.tools ?? [];
  const plan = input.plan;
  const target = PROFILE_PLAN[id];
  const label = (pid: string) => plan?.options.find((o) => o.id === pid)?.label ?? '';
  const listed = plan?.options.some((o) => o.id === target) ?? false;
  const fine: ProfilePlan['fine'] = [];
  let change: ProfilePlan['change'] = null;
  let noHighPlan = false;
  if (plan) {
    if (listed && plan.choice === target) fine.push(id === 'play' ? 'plan' : 'planSaver');
    else if (listed && plan.applicable && plan.choice)
      change = {
        from: plan.choice,
        to: target,
        fromLabel: label(plan.choice),
        toLabel: label(target),
      };
    // Read, and "Höchstleistung" is not among the plans (or there is only one plan).
    else if (id === 'play' && (!listed || plan.options.length < 2)) noHighPlan = true;
  }
  const steps: ProfileStep[] = STEPS[id]
    .filter((s) => build >= s.minBuild && tools.includes(s.tool))
    .map((s) => ({
      id: s.id,
      tool: s.tool,
      state:
        s.id === 'capture' || s.id === 'windowed'
          ? readState(input.reads, s.id)
          : ({ kind: 'cannotCheck' } as const),
    }));
  if (id === 'play') {
    const game = readState(input.reads, 'gameMode');
    if (game.kind === 'read' && game.value === 'on') fine.push('gameMode');
    else if (tools.includes('gameMode'))
      steps.push({ id: 'gameMode', tool: 'gameMode', state: game });
  }
  // Not read, or read but with no active plan Windows answers for.
  const planUnread = plan === null || (listed && plan.choice === null);
  return { id, change, noHighPlan, planUnread, steps, fine };
}

/** The newest open entry a profile made (the card's "Zuletzt übernommen"), if any. */
export function lastProfileEntry(
  history: readonly CareEntry[] | null,
  id: ProfileId,
): CareEntry | null {
  return (
    history
      ?.filter((e) => e.profile === id && !e.undone && !e.stale)
      .reduce<CareEntry | null>((a, e) => (a === null || e.id > a.id ? e : a), null) ?? null
  );
}

// ---- package 3: "Macht Windows selbst" and "Nur zum Ansehen" (CONCEPT §3, §5) ----

/** The GPU scheduling switch exists from Windows 10 2004 on; below, its card is not shown. */
export const GPU_SCHED_BUILD = 19041;

export type WindowsRowId =
  | 'storageSense'
  | 'gpuPerApp'
  | 'background'
  | 'apps'
  | 'tips'
  | 'diagnostics'
  | 'notifications'
  | 'updates';

export interface WindowsRow {
  id: WindowsRowId;
  tool: CareTool;
  /** F4 only (gated read `storageSense`); every other row is a jump without a state. */
  state: PlayState | null;
  /** A verified read: the row offers "Nachsehen". */
  verified: boolean;
}

/** The rows of `#windows` in their order with their jump (CONCEPT §3: F4, G4, A5, C7, C3–C5, R2). */
const WINDOWS_ROWS: readonly { id: WindowsRowId; tool: CareTool }[] = [
  { id: 'storageSense', tool: 'storageSettings' },
  { id: 'gpuPerApp', tool: 'graphicsSettings' },
  { id: 'background', tool: 'appsFeatures' },
  { id: 'apps', tool: 'appsFeatures' },
  { id: 'tips', tool: 'privacyGeneral' },
  { id: 'diagnostics', tool: 'privacyDiagnostics' },
  { id: 'notifications', tool: 'notifications' },
  { id: 'updates', tool: 'windowsUpdate' },
];

/** The rows of "Macht Windows selbst" this build can open; only F4 has a (gated) state. */
export function windowsRows(input: Pick<PlayInput, 'reads' | 'tools'>): WindowsRow[] {
  const tools = input.tools?.tools ?? [];
  return WINDOWS_ROWS.filter((r) => tools.includes(r.tool)).map((r) =>
    r.id === 'storageSense'
      ? {
          ...r,
          state: readState(input.reads, 'storageSense'),
          verified: isVerified(input.reads, 'storageSense'),
        }
      : { ...r, state: null, verified: false },
  );
}

/** A3: the PC's own autostart entries (shown only; Windows asks for an administrator). */
export interface MachineGuide {
  /** Entries for every account, by name. */
  items: { id: string; name: string; enabled: boolean }[];
  /** How many of them start with Windows. */
  on: number;
}

/** The machine-wide entries of today's autostart read; `null` when not read or there are none. */
export function machineGuide(startup: readonly StartupItem[] | null): MachineGuide | null {
  if (!startup) return null;
  const items = startup
    .filter((i) => i.scope === 'machine')
    .map((i) => ({ id: i.id, name: i.name, enabled: i.enabled }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
  if (items.length === 0) return null;
  return { items, on: items.filter((i) => i.enabled).length };
}

/** G5: the card's state – only from a verified read; otherwise steps without result or check. */
export function gpuSchedGuide(reads: readonly OptRead[] | null): {
  state: PlayState;
  verified: boolean;
} {
  return {
    state: readState(reads, 'gpuScheduling'),
    verified: isVerified(reads, 'gpuScheduling'),
  };
}

export type AnsehenRow =
  /** G6: memory integrity, only from a verified read; never a control in its row. */
  | { id: 'vbs'; state: PlayState }
  /** D2: shown only once `ramSpeed` is verified (the read answers `null` before). */
  | { id: 'ram'; kind: 'equal' | 'slower'; now: number; rated: number }
  /** R1: the date when Windows' value could be read. */
  | { id: 'driver'; version: string; date: string | null }
  /** R4: read on "Nachsehen" only. */
  | { id: 'clock' };

export interface AnsehenInput {
  reads: readonly OptRead[] | null;
  ram: RamSpeed | null;
  driver: GraphicsDriver | null;
}

/**
 * D2's words: lower than rated → "slower"; equal, higher or no rated speed → "equal", which never
 * claims full speed (the rated speed is often the base speed).
 */
export function ramRow(ram: RamSpeed): Extract<AnsehenRow, { id: 'ram' }> | null {
  if (!(ram.configured > 0)) return null;
  const rated = ram.rated ?? 0;
  return rated > ram.configured
    ? { id: 'ram', kind: 'slower', now: ram.configured, rated }
    : { id: 'ram', kind: 'equal', now: ram.configured, rated: ram.configured };
}

/** The rows of "Nur zum Ansehen": G6 and D2 only from a verified read, R1 with a value, R4 always. */
export function ansehenRows(input: AnsehenInput): AnsehenRow[] {
  const rows: AnsehenRow[] = [];
  // G6 only from a verified read (like D2): no row that only says "kann nicht nachsehen".
  const vbs = readState(input.reads, 'memoryIntegrity');
  if (vbs.kind === 'read') rows.push({ id: 'vbs', state: vbs });
  const ram = input.ram ? ramRow(input.ram) : null;
  if (ram) rows.push(ram);
  if (input.driver?.version)
    rows.push({
      id: 'driver',
      version: input.driver.version,
      date:
        input.driver.date && /^\d{4}-\d{2}-\d{2}$/.test(input.driver.date)
          ? input.driver.date
          : null,
    });
  rows.push({ id: 'clock' });
  return rows;
}
