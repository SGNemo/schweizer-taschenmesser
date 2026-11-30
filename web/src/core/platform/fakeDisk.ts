/**
 * E2E stand-in for the native disk scan (only wired in `--mode e2e` builds, see `web.ts`): an
 * invented folder tree with the same semantics as the Rust side (sums, small-file aggregates,
 * queries). Names and sizes are made up; nothing here touches a real file system.
 */
import {
  AGE_COUNT,
  AGE_LIMITS_DAYS,
  FILE_KINDS,
  type DeleteItemReport,
  type DeleteMode,
  type DeletePlan,
  type DenyReason,
  type DiskNode,
  type DiskQuery,
  type DiskService,
  type DriveInfo,
  type DupGroup,
  type FileKind,
  type PlanFlag,
  type ScanProgress,
  type ScanSummary,
  type SteamGame,
} from './disk';

import type {
  CareEntry,
  CareProfile,
  CareTool,
  CleanupCategory,
  CleanupPlace,
  ClockState,
  GraphicsDriver,
  OptimizeService,
  OptRead,
  OptReadValue,
  RamSpeed,
  StartupItem,
  TweakState,
} from './optimize';
import { FAKE_PLANS } from './fakePlans';

const GB = 1e9;
const MB = 1e6;
/** Reference "now" of the fake data (2025-06-15). */
export const FAKE_NOW = 1_749_945_600;
const DAY = 86_400;

interface FakeFile {
  name: string;
  bytes: number;
  ageDays: number;
  /** Days since the file was last opened (default: when it was changed). */
  openedDays?: number;
}
interface FakeDir {
  name: string;
  ageDays: number;
  dirs?: FakeDir[];
  files?: FakeFile[];
  small?: { count: number; bytes: number; kind?: FileKind };
}

const SPEC: FakeDir = {
  name: '',
  ageDays: 2,
  dirs: [
    {
      name: 'Nutzer',
      ageDays: 1,
      dirs: [
        {
          name: 'Beispiel',
          ageDays: 1,
          dirs: [
            {
              name: 'Videos',
              ageDays: 90,
              files: [
                { name: 'Urlaub-2024.mp4', bytes: 8.2 * GB, ageDays: 400 },
                { name: 'Film.mkv', bytes: 4.1 * GB, ageDays: 90 },
              ],
              small: { count: 12, bytes: 120 * MB, kind: 'video' },
            },
            {
              name: 'Bilder',
              ageDays: 30,
              dirs: [
                {
                  name: 'Sommer',
                  ageDays: 300,
                  small: { count: 2400, bytes: 3.1 * GB, kind: 'image' },
                },
                {
                  name: 'Scans',
                  ageDays: 500,
                  small: { count: 300, bytes: 600 * MB, kind: 'image' },
                },
              ],
            },
            {
              name: 'Dokumente',
              ageDays: 5,
              files: [{ name: 'Steuer.pdf', bytes: 4 * MB, ageDays: 700 }],
              small: { count: 800, bytes: 900 * MB, kind: 'document' },
            },
            {
              name: 'Downloads',
              ageDays: 2,
              files: [
                { name: 'setup-beispiel.exe', bytes: 900 * MB, ageDays: 10 },
                { name: 'archiv.zip', bytes: 2.2 * GB, ageDays: 300 },
                { name: 'alt.iso', bytes: 5 * GB, ageDays: 800 },
                { name: 'Urlaub-2024 (Kopie).mp4', bytes: 8.2 * GB, ageDays: 5 },
              ],
              dirs: [{ name: 'Leer', ageDays: 200 }],
            },
          ],
        },
      ],
    },
    {
      name: 'Programme',
      ageDays: 60,
      dirs: [
        {
          name: 'Editor',
          ageDays: 60,
          files: [{ name: 'Editor.exe', bytes: 300 * MB, ageDays: 60 }],
          small: { count: 4000, bytes: 2.5 * GB, kind: 'program' },
        },
        {
          name: 'Spiel',
          ageDays: 200,
          files: [{ name: 'daten.pak', bytes: 42 * GB, ageDays: 200, openedDays: 3 }],
        },
      ],
    },
    { name: 'System', ageDays: 20, small: { count: 90_000, bytes: 22 * GB, kind: 'other' } },
  ],
  files: [{ name: 'auslagerung.sys', bytes: 6 * GB, ageDays: 1 }],
};

const kindIndex = (k: FileKind) => FILE_KINDS.indexOf(k);

/** Same rule as `kinds::age_bucket` in Rust (age in days at the scan). */
const ageIndex = (days: number): number => {
  const i = AGE_LIMITS_DAYS.findIndex((limit) => days < limit);
  return i === -1 ? AGE_LIMITS_DAYS.length : i;
};
const agesOf = (bytes: number, days: number): number[] => {
  const a: number[] = Array.from({ length: AGE_COUNT }, () => 0);
  a[ageIndex(days)] = bytes;
  return a;
};

function fileKindOf(name: string): FileKind {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (['mp4', 'mkv', 'avi', 'mov'].includes(ext)) return 'video';
  if (['jpg', 'png', 'heic'].includes(ext)) return 'image';
  if (['mp3', 'flac'].includes(ext)) return 'audio';
  if (['zip', 'iso', '7z'].includes(ext)) return 'archive';
  if (['exe', 'dll', 'sys'].includes(ext)) return 'program';
  if (['pdf', 'docx', 'txt'].includes(ext)) return 'document';
  if (['pak', 'vpk', 'assets'].includes(ext)) return 'game';
  return 'other';
}

/** Like Rust: only NTFS keeps access times here; the invented exFAT stick (E:) does not. */
const accessTracked = (root: string): boolean => !root.startsWith('E:');

class FakeTree {
  readonly nodes: DiskNode[] = [];

  /** `byUse`: ages count from the last use (like Rust where access times are trusted). */
  constructor(
    root: string,
    spec: FakeDir = SPEC,
    private readonly byUse = false,
  ) {
    this.add(null, { ...spec, name: root });
  }

  private push(n: Omit<DiskNode, 'id' | 'fileKind'> & { fileKind?: FileKind }): number {
    const id = this.nodes.length;
    this.nodes.push({ ...n, id, fileKind: n.fileKind ?? 'other' });
    return id;
  }

  private add(parentId: number | null, d: FakeDir): number {
    const id = this.push({
      parentId,
      name: d.name,
      kind: 'dir',
      bytes: 0,
      logicalBytes: 0,
      files: 0,
      modified: FAKE_NOW - d.ageDays * DAY,
      // Like Rust: a folder's own access time never counts (the scan itself touches it).
      accessed: 0,
      kindBytes: FILE_KINDS.map(() => 0),
      ageBytes: agesOf(0, 0),
      childCount: 0,
    });
    const kids: number[] = [];
    for (const c of d.dirs ?? []) kids.push(this.add(id, c));
    for (const f of d.files ?? []) {
      const kb = FILE_KINDS.map(() => 0);
      const fk = fileKindOf(f.name);
      kb[kindIndex(fk)] = f.bytes;
      kids.push(
        this.push({
          parentId: id,
          name: f.name,
          kind: 'file',
          bytes: f.bytes,
          logicalBytes: f.bytes,
          files: 1,
          modified: FAKE_NOW - f.ageDays * DAY,
          accessed: FAKE_NOW - (f.openedDays ?? f.ageDays) * DAY,
          fileKind: fk,
          kindBytes: kb,
          ageBytes: agesOf(
            f.bytes,
            this.byUse ? Math.min(f.ageDays, f.openedDays ?? f.ageDays) : f.ageDays,
          ),
          childCount: 0,
        }),
      );
    }
    if (d.small) {
      const kb = FILE_KINDS.map(() => 0);
      const fk = d.small.kind ?? 'other';
      kb[kindIndex(fk)] = d.small.bytes;
      kids.push(
        this.push({
          parentId: id,
          name: '',
          kind: 'small',
          bytes: d.small.bytes,
          logicalBytes: d.small.bytes,
          files: d.small.count,
          modified: FAKE_NOW - d.ageDays * DAY,
          accessed: FAKE_NOW - d.ageDays * DAY,
          fileKind: fk,
          kindBytes: kb,
          ageBytes: agesOf(d.small.bytes, d.ageDays),
          childCount: 0,
        }),
      );
    }
    const node = this.nodes[id]!;
    for (const k of kids) {
      const c = this.nodes[k]!;
      node.bytes += c.bytes;
      node.logicalBytes += c.logicalBytes;
      node.files += c.files;
      node.modified = Math.max(node.modified, c.modified);
      node.accessed = Math.max(node.accessed, c.accessed);
      c.kindBytes.forEach((b, i) => (node.kindBytes[i]! += b));
      c.ageBytes.forEach((b, i) => (node.ageBytes[i]! += b));
    }
    node.childCount = kids.length;
    let best = 0;
    node.kindBytes.forEach((b, i) => {
      if (b > node.kindBytes[best]!) best = i;
    });
    node.fileKind = FILE_KINDS[best]!;
    this.kids.set(id, kids);
    return id;
  }

  readonly kids = new Map<number, number[]>();
  private readonly removed = new Set<number>();

  nameOf(id: number): string {
    return this.nodes[id]!.name;
  }

  pathOf(id: number): string {
    const parts: string[] = [];
    for (let cur = id; cur !== 0; cur = this.nodes[cur]!.parentId!)
      parts.unshift(this.nodes[cur]!.name);
    const root = this.nodes[0]!.name;
    return [root.replace(/[\\/]+$/, ''), ...parts].join('\\') + (parts.length ? '' : '\\');
  }

  isRemoved(id: number): boolean {
    return this.removed.has(id);
  }

  /** Takes an entry out and subtracts its sums from the folders above (like the native tree). */
  remove(id: number): void {
    const n = this.nodes[id]!;
    if (id === 0 || this.removed.has(id)) return;
    for (let cur = n.parentId; cur !== null; cur = this.nodes[cur]!.parentId) {
      const a = this.nodes[cur]!;
      a.bytes -= n.bytes;
      a.logicalBytes -= n.logicalBytes;
      a.files -= n.files;
      n.kindBytes.forEach((b, i) => (a.kindBytes[i]! -= b));
      n.ageBytes.forEach((b, i) => (a.ageBytes[i]! -= b));
    }
    const parent = this.kids.get(n.parentId!)!;
    parent.splice(parent.indexOf(id), 1);
    this.nodes[n.parentId!]!.childCount = parent.length;
    const stack = [id];
    while (stack.length) {
      const x = stack.pop()!;
      this.removed.add(x);
      stack.push(...(this.kids.get(x) ?? []));
    }
  }

  children(id: number, depth: number, minBytes: number): DiskNode[] {
    const out: DiskNode[] = [];
    let level = [id];
    for (let d = 0; d < depth; d++) {
      const next: number[] = [];
      for (const p of level) {
        const sorted = (this.kids.get(p) ?? [])
          .filter((c) => this.nodes[c]!.bytes >= minBytes)
          .sort((a, b) => this.nodes[b]!.bytes - this.nodes[a]!.bytes);
        for (const c of sorted) {
          out.push(this.copy(c));
          next.push(c);
        }
      }
      if (!next.length) break;
      level = next;
    }
    return out;
  }

  private isUnder(id: number | null, ancestor: number): boolean {
    for (let cur = id; cur !== null; cur = this.nodes[cur]!.parentId)
      if (cur === ancestor) return true;
    return false;
  }

  /** A copy that cannot alter the tree (the arrays are shared otherwise). */
  copy(id: number): DiskNode {
    const n = this.nodes[id]!;
    return { ...n, kindBytes: [...n.kindBytes], ageBytes: [...n.ageBytes] };
  }

  query(q: DiskQuery): DiskNode[] {
    const wanted = (k: DiskNode['kind']) =>
      q.scope === 'dirs' ? k === 'dir' : q.scope === 'files' ? k === 'file' : k !== 'small';
    const under = q.under ?? 0;
    const hits: { key: number; n: DiskNode }[] = [];
    for (const n of this.nodes) {
      if (this.removed.has(n.id) || !wanted(n.kind) || n.id === under) continue;
      if (under !== 0 && !this.isUnder(n.id, under)) continue;
      const stamp = (x: DiskNode) => (q.byAccess ? Math.max(x.accessed, x.modified) : x.modified);
      if (q.olderThan !== undefined && stamp(n) >= q.olderThan) continue;
      if (q.topmost && q.olderThan !== undefined && n.parentId !== null && n.parentId !== under) {
        if (stamp(this.nodes[n.parentId]!) < q.olderThan) continue;
      }
      if (q.onlyEmpty) {
        if (n.kind === 'dir' && n.files === 0 && n.bytes === 0) hits.push({ key: 0, n });
        continue;
      }
      const key = q.fileKind ? n.kindBytes[kindIndex(q.fileKind)]! : n.bytes;
      if (key === 0 || n.bytes < (q.minBytes ?? 0)) continue;
      hits.push({ key, n });
    }
    hits.sort((a, b) => b.key - a.key || a.n.id - b.n.id);
    return hits
      .slice(0, Math.min(q.limit ?? 100, 500))
      .map((h) => ({ ...this.copy(h.n.id), relPath: this.parentPath(h.n.id) }));
  }

  private parentPath(id: number): string {
    const names: string[] = [];
    for (
      let cur = this.nodes[id]!.parentId;
      cur !== null && cur !== 0;
      cur = this.nodes[cur]!.parentId
    )
      names.unshift(this.nodes[cur]!.name);
    return names.join('\\');
  }
}

const DRIVES: DriveInfo[] = [
  {
    root: 'C:\\',
    label: 'System',
    fileSystem: 'NTFS',
    kind: 'fixed',
    media: 'ssd',
    totalBytes: 512 * GB,
    freeBytes: 41 * GB,
    bus: 'nvme',
    model: 'Beispiel NVMe 512',
    isSystem: true,
    health: { status: 'ok', temperatureC: 41, gap: null },
  },
  {
    root: 'D:\\',
    label: 'Daten',
    fileSystem: 'NTFS',
    kind: 'fixed',
    media: 'hdd',
    totalBytes: 2000 * GB,
    freeBytes: 1300 * GB,
    bus: 'sata',
    model: 'Beispiel HDD 2TB',
    isSystem: false,
    health: { status: 'unknown', temperatureC: null, gap: 'needsAdmin' },
  },
  {
    root: 'E:\\',
    label: 'USB-Stick',
    fileSystem: 'exFAT',
    kind: 'removable',
    media: 'unknown',
    totalBytes: 64 * GB,
    freeBytes: 20 * GB,
    bus: 'usb',
    model: 'Beispiel USB-Stick',
    isSystem: false,
    health: { status: 'unknown', temperatureC: null, gap: 'unsupported' },
  },
];

const TRASH_LIMIT = 10 * 1024 ** 3;
const LARGE_FILES = 10_000;

/** Block list of the fake: a few invented protected entries, checked when planning and running. */
function denyReason(tree: FakeTree, id: number): DenyReason | null {
  const n = tree.nodes[id];
  if (!n || tree.isRemoved(id)) return 'missing';
  if (id === 0) return 'scan-root';
  if (n.kind === 'small') return 'not-an-entry';
  if (n.name === 'System' && n.parentId === 0) return 'system-folder';
  if (n.name === 'auslagerung.sys') return 'system-file';
  if (n.name === 'Nutzer' || n.name === 'Beispiel') return 'user-profile';
  return null;
}

const USER_DIRS = ['Dokumente', 'Bilder', 'Videos'];

function flagsOf(tree: FakeTree, id: number): PlanFlag[] {
  const n = tree.nodes[id]!;
  const flags: PlanFlag[] = [];
  if (n.bytes > TRASH_LIMIT || n.files > LARGE_FILES) flags.push('large');
  const path = tree.pathOf(id);
  if (USER_DIRS.some((d) => path.includes(`\\Beispiel\\${d}`))) flags.push('userData');
  if (n.kindBytes[FILE_KINDS.indexOf('program')]! > 0) flags.push('program');
  return flags;
}

/** Same rule as `Plan::needs_double_confirmation` in Rust. */
function needsDoubleConfirm(plan: DeletePlan, mode: DeleteMode): boolean {
  const large =
    plan.totalBytes > TRASH_LIMIT ||
    plan.totalFiles > LARGE_FILES ||
    plan.items.some((i) => i.flags.includes('large'));
  return mode === 'permanent' || large;
}

/** The invented clean-up places of the fake (every file its own entry, like the native side). */
const CLEANUP_SPECS: {
  category: CleanupCategory;
  source: CleanupPlace['source'];
  path: string;
  minAgeDays: number;
  preselected: boolean;
  busy: boolean;
  spec: FakeDir;
}[] = [
  {
    category: 'temp',
    source: '',
    path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Temp',
    minAgeDays: 7,
    preselected: true,
    busy: false,
    spec: {
      name: '',
      ageDays: 0,
      dirs: [
        {
          name: 'installer-reste',
          ageDays: 40,
          files: [{ name: 'setup.bin', bytes: 1.8 * GB, ageDays: 40 }],
        },
      ],
      files: [
        { name: 'alt.tmp', bytes: 600 * MB, ageDays: 20 },
        { name: 'protokoll.log', bytes: 90 * MB, ageDays: 9 },
        // Younger than a week: a running program may still need it, so it is not suggested.
        { name: 'heute.tmp', bytes: 900 * MB, ageDays: 0 },
      ],
    },
  },
  {
    category: 'browserCache',
    source: 'chrome',
    path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Chrome\\Cache',
    minAgeDays: 0,
    preselected: true,
    busy: true,
    spec: {
      name: '',
      ageDays: 0,
      dirs: [
        {
          name: 'Cache_Data',
          ageDays: 0,
          files: [{ name: 'data_1', bytes: 0.9 * GB, ageDays: 0 }],
        },
      ],
    },
  },
  {
    category: 'oldDownloads',
    source: '',
    path: 'C:\\Nutzer\\Beispiel\\Downloads',
    minAgeDays: 90,
    preselected: false,
    busy: false,
    spec: {
      name: '',
      ageDays: 1,
      files: [
        { name: 'treiber-setup.exe', bytes: 700 * MB, ageDays: 400 },
        { name: 'urlaub.zip', bytes: 2.5 * GB, ageDays: 200 },
        { name: 'rechnung.pdf', bytes: 2 * MB, ageDays: 5 },
      ],
    },
  },
];

const SPI_DOC =
  'https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-systemparametersinfow';
const SHELL_DOC =
  'https://learn.microsoft.com/windows/win32/api/shlobj_core/nf-shlobj_core-shgetsetsettings';
const PRIVACY_DOC =
  'https://learn.microsoft.com/windows/privacy/manage-connections-from-windows-operating-system-components-to-microsoft-services';
const POWER_DOC =
  'https://learn.microsoft.com/windows/win32/api/powersetting/nf-powersetting-powersetactivescheme';

const fakeToggle = (
  id: string,
  group: TweakState['group'],
  on: boolean | null,
  sourceUrl: string,
  risk: TweakState['risk'] = 'none',
  refresh: TweakState['refresh'] = 'none',
): TweakState => ({
  id,
  group,
  kind: 'toggle',
  on,
  choice: null,
  options: [],
  changedHere: false,
  applicable: true,
  readable: true,
  custom: false,
  risk,
  sourceUrl,
  refresh,
  original: null,
});

/** The native catalogue (`crates/pc-tune/src/tweaks.rs`) with invented states. */
const FAKE_TWEAKS: TweakState[] = [
  fakeToggle('animations', 'appearance', true, SPI_DOC),
  fakeToggle('dragFullWindows', 'appearance', true, SPI_DOC),
  fakeToggle('pointerSonar', 'appearance', false, SPI_DOC),
  fakeToggle('pointerPrecision', 'appearance', true, SPI_DOC),
  fakeToggle('fileExtensions', 'explorer', false, SHELL_DOC, 'none', 'explorer'),
  fakeToggle('hiddenFiles', 'explorer', false, SHELL_DOC, 'low', 'explorer'),
  fakeToggle('advertisingId', 'privacy', true, PRIVACY_DOC),
  fakeToggle('trackAppLaunches', 'privacy', null, PRIVACY_DOC, 'low'),
  {
    ...fakeToggle('powerPlan', 'power', null, POWER_DOC, 'low'),
    kind: 'choice',
    choice: '381b4222-f694-41f0-9685-ff5bb260df2e',
    options: [...FAKE_PLANS],
  },
];

/** The plan each profile may switch to (as `tweaks::profile_plan`). */
const PROFILE_PLAN: Record<CareProfile, string> = {
  play: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c',
  battery: 'a1841308-3541-4fab-bc81-f71556f20b4a',
};

/** A scan takes ~0.3 s so tests can see the progress state and press "Abbrechen". */
export function createFakeDisk(): DiskService {
  interface State {
    tree: FakeTree;
    cancelled: boolean;
    paused: boolean;
    dupCancelled: boolean;
    /** Share of the fake scan that has "run" (0–1); drives `liveScan`. */
    done: number;
    /** Moves the fake scan one step; tests call it through `__tmDiskScanStep`. */
    tick?: () => void;
    /** Steps only by hand (`__tmDiskScanStepMs` 0): cancelling must then move it itself. */
    manual: boolean;
  }
  const scans = new Map<number, State>();
  const plans = new Map<number, { scanId: number; plan: DeletePlan; cancelled: boolean }>();
  let nextId = 0;
  /** Scan ids of the fake clean-up places with their category (for the history). */
  const cleanupScans = new Map<number, CleanupCategory>();
  const careEntries: CareEntry[] = [];
  /** Invented autostart entries: four of the account (one off, one from the startup folder), one of the PC. */
  const startupItems: StartupItem[] = [
    {
      id: 'run:Musikbox',
      name: 'Musikbox',
      command:
        '"C:\\Nutzer\\Beispiel\\AppData\\Roaming\\Musikbox\\Musikbox.exe" --autostart --minimized',
      program: 'Musikbox',
      scope: 'user',
      source: 'run',
      enabled: true,
      switchable: true,
    },
    {
      id: 'run:Wolkenablage',
      name: 'Wolkenablage',
      command: 'C:\\Programme\\Wolkenablage\\wolke.exe /background',
      program: 'wolke',
      scope: 'user',
      source: 'run',
      enabled: true,
      switchable: true,
    },
    {
      id: 'run:Plauderbox',
      name: 'Plauderbox',
      command:
        '"C:\\Nutzer\\Beispiel\\AppData\\Local\\Plauderbox\\Update.exe" --processStart Plauderbox.exe',
      program: 'Update',
      scope: 'user',
      source: 'run',
      enabled: false,
      switchable: true,
    },
    {
      id: 'folder:Notizzettel.lnk',
      name: 'Notizzettel',
      command: 'Notizzettel.lnk',
      program: 'Notizzettel',
      scope: 'user',
      source: 'folder',
      enabled: true,
      switchable: true,
    },
    {
      id: 'machine:Druckerhelfer',
      name: 'Druckerhelfer',
      command: '"C:\\Programme\\Druckerhelfer\\helfer.exe" -tray',
      program: 'helfer',
      scope: 'machine',
      source: 'run',
      enabled: true,
      switchable: false,
    },
  ];
  /**
   * Like the journal: only the newest open change of an autostart entry or a setting can be taken
   * back, and one that was changed in Windows since ("stale") never.
   */
  const refreshUndo = () => {
    for (const e of careEntries) {
      if (e.kind === 'cleanup') continue;
      const newer = careEntries.some(
        (x) => x.id > e.id && !x.undone && x.kind === e.kind && x.subject === e.subject,
      );
      e.canUndo = !e.undone && !e.stale && !newer;
    }
  };
  /** Like the journal's `mark_stale`: every open change of the subject is settled, not undoable. */
  const markStale = (kind: CareEntry['kind'], subject: string) => {
    for (const e of careEntries) {
      if (e.kind === kind && e.subject === subject && !e.undone) e.stale = true;
    }
    refreshUndo();
  };
  /** Ids a test named in a global list (`__tmCareResetLeft`, `__tmCareResetFailed`, `__tmCareCustom`). */
  const hookIds = (name: string): string[] =>
    (globalThis as unknown as Record<string, string[] | undefined>)[name] ?? [];
  let cleanupCancelled = false;
  const get = (id: number) => {
    const s = scans.get(id);
    if (!s) throw new Error('unknown-scan');
    return s;
  };
  const drive = (t: FakeTree) =>
    t.nodes[0]!.name.startsWith('E:') ? ('removable' as const) : ('fixed' as const);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  (globalThis as { __tmDiskRevealed?: string[] }).__tmDiskRevealed = [];
  // Tests may slow the fake scan down or step it by hand: `__tmDiskScanStepMs` (default 60 ms;
  // 0 = only `__tmDiskScanStep()` moves it), so a spec can watch the live picture grow in steps.
  const stepMs = () =>
    Number((globalThis as { __tmDiskScanStepMs?: number }).__tmDiskScanStepMs ?? 60);

  // Windows settings ("Windows-Einstellungen"): invented states, same ids as the native
  // catalogue. Tests can give a switch a stored value that is neither on nor off
  // (`__tmCareCustom`: setting ids).
  // `__tmCareNoHighPlan`: a PC without the plan "Höchstleistung" (the profile's fallback);
  // `__tmCareNoMouse`: a remote desktop session (pointer acceleration is not offered).
  const g = globalThis as { __tmCareNoHighPlan?: boolean; __tmCareNoMouse?: boolean };
  const tweaks: TweakState[] = FAKE_TWEAKS.map((x) => ({
    ...x,
    options: x.options.filter((o) => !g.__tmCareNoHighPlan || o.id !== PROFILE_PLAN.play),
    ...(x.id === 'pointerPrecision' && g.__tmCareNoMouse ? { applicable: false } : {}),
    ...(x.kind === 'toggle' && hookIds('__tmCareCustom').includes(x.id)
      ? { on: null, custom: true }
      : {}),
  }));
  /** Per history entry the state from before; per setting the state before its first change. */
  interface TweakValue {
    on: boolean | null;
    custom: boolean;
    choice: string | null;
  }
  const tweakBefore = new Map<number, TweakValue>();
  const tweakOriginals = new Map<string, TweakValue & { entry: number }>();

  const optimize: OptimizeService = {
    windows: true,
    async cleanupScan(onProgress) {
      cleanupCancelled = false;
      for (const id of cleanupScans.keys()) scans.delete(id);
      cleanupScans.clear();
      const places: CleanupPlace[] = [];
      for (const [i, c] of CLEANUP_SPECS.entries()) {
        onProgress({ done: i, total: CLEANUP_SPECS.length, category: c.category });
        await wait(stepMs());
        if (cleanupCancelled) break;
        const tree = new FakeTree(c.path, c.spec, false);
        const limit = FAKE_NOW - c.minAgeDays * DAY;
        const items = tree
          .children(0, 1, 0)
          .filter((n) => n.kind !== 'small' && (c.minAgeDays === 0 || n.modified <= limit));
        if (items.length === 0) continue;
        const scanId = ++nextId;
        scans.set(scanId, {
          tree,
          cancelled: false,
          paused: false,
          dupCancelled: false,
          done: 1,
          manual: false,
        });
        cleanupScans.set(scanId, c.category);
        places.push({
          category: c.category,
          source: c.source,
          scanId,
          path: c.path,
          items,
          ids: items.map((n) => n.id),
          totalBytes: items.reduce((sum, n) => sum + n.bytes, 0),
          totalFiles: items.reduce((sum, n) => sum + n.files, 0),
          preselected: c.preselected,
          minAgeDays: c.minAgeDays,
          busy: c.busy,
        });
      }
      return { places, cancelled: cleanupCancelled };
    },
    async cancelCleanup() {
      cleanupCancelled = true;
    },
    async health() {
      // Tests set `__tmCareTrimOff` to play a PC where TRIM is switched off.
      return {
        trimOff: (globalThis as { __tmCareTrimOff?: boolean }).__tmCareTrimOff ?? false,
      };
    },
    async history() {
      return { entries: [...careEntries].reverse(), recovered: false, unreadable: false };
    },
    async undo(id) {
      const entry = careEntries.find((e) => e.id === id);
      if (!entry) throw new Error('unknown-entry');
      if (!entry.canUndo) {
        // The journal's order: taken back, changed in Windows since, a newer change first.
        const code = entry.undone
          ? 'already-undone'
          : entry.stale
            ? 'changed-elsewhere'
            : entry.kind === 'cleanup'
              ? 'nothing-to-undo'
              : 'newer-change';
        throw new Error(code);
      }
      // Tests can play "changed in Windows since": the undo is refused, every open change of
      // that entry or setting is marked, and a setting no longer counts as changed here (what
      // stands now is the newer choice made in Windows).
      if ((globalThis as { __tmCareChangedElsewhere?: boolean }).__tmCareChangedElsewhere) {
        markStale(entry.kind, entry.subject);
        if (entry.kind === 'tweak') {
          tweakOriginals.delete(entry.subject);
          const tweak = tweaks.find((x) => x.id === entry.subject);
          if (tweak) tweak.changedHere = false;
        }
        throw new Error('changed-elsewhere');
      }
      if (entry.kind === 'tweak') {
        const before = tweakBefore.get(id);
        const tweak = tweaks.find((x) => x.id === entry.subject);
        if (tweak && before) {
          tweak.on = before.on;
          tweak.custom = before.custom;
          tweak.choice = before.choice;
          const first = tweakOriginals.get(tweak.id);
          if (first && first.entry === id) tweakOriginals.delete(tweak.id);
          tweak.changedHere = tweakOriginals.has(tweak.id);
        }
      }
      entry.undone = true;
      if (entry.kind === 'startup') {
        // The state from before the switch comes back.
        const item = startupItems.find((i) => i.id === entry.subject);
        if (item) item.enabled = !entry.on;
      }
      refreshUndo();
    },
    async openTool(tool) {
      ((globalThis as { __tmCareTools?: string[] }).__tmCareTools ??= []).push(tool);
    },
    async startupList() {
      // Tests name machine entries switched off in Windows since (`__tmCareMachineOff`).
      const off = hookIds('__tmCareMachineOff');
      return startupItems.map((i) =>
        i.scope === 'machine' && off.includes(i.id) ? { ...i, enabled: false } : { ...i },
      );
    },
    async setStartup(id, enabled) {
      const item = startupItems.find((i) => i.id === id);
      if (!item) throw new Error('unknown-entry');
      if (!item.switchable) throw new Error('read-only');
      if (item.enabled === enabled) return null;
      item.enabled = enabled;
      const entry: CareEntry = {
        id: careEntries.length + 1,
        at: FAKE_NOW,
        kind: 'startup',
        subject: item.id,
        label: item.name,
        bytes: 0,
        files: 0,
        permanent: false,
        on: enabled,
        canUndo: true,
        undone: false,
      };
      careEntries.push(entry);
      refreshUndo();
      return entry.id;
    },
    async tweaks() {
      return tweaks.map((x) => {
        // Like the native side: only the power plan names its plan from before, if still listed.
        const first = x.kind === 'choice' ? tweakOriginals.get(x.id)?.choice : null;
        const original = first && x.options.some((o) => o.id === first) ? first : null;
        return { ...x, options: [...x.options], original };
      });
    },
    async setTweak(id, target, profile) {
      const tweak = tweaks.find((x) => x.id === id);
      if (!tweak) throw new Error('unknown-tweak');
      // Like `tweaks::set_as`: a profile only for the power plan, only to its own plan.
      if (profile !== undefined && (id !== 'powerPlan' || target !== PROFILE_PLAN[profile]))
        throw new Error('bad-target');
      if (!tweak.applicable) throw new Error('not-applicable');
      const toggle = tweak.kind === 'toggle';
      if (toggle !== (typeof target === 'boolean')) throw new Error('bad-target');
      if (!toggle && !tweak.options.some((o) => o.id === target)) throw new Error('bad-target');
      if (toggle ? tweak.on === target : tweak.choice === target) return null;
      const before = { on: tweak.on, custom: tweak.custom, choice: tweak.choice };
      const entryId = careEntries.length + 1;
      careEntries.push({
        id: entryId,
        at: FAKE_NOW,
        kind: 'tweak',
        subject: id,
        // Like the native side: a choice carries the chosen plan's name.
        label: tweak.options.find((o) => o.id === target)?.label ?? '',
        bytes: 0,
        files: 0,
        permanent: false,
        on: typeof target === 'boolean' ? target : null,
        canUndo: true,
        undone: false,
        ...(profile ? { profile } : {}),
        ...(id === 'powerPlan' && before.choice && typeof target === 'string'
          ? { from: before.choice, to: target }
          : {}),
      });
      tweakBefore.set(entryId, before);
      if (!tweakOriginals.has(id)) tweakOriginals.set(id, { ...before, entry: entryId });
      if (typeof target === 'boolean') {
        tweak.on = target;
        tweak.custom = false;
      } else tweak.choice = target;
      tweak.changedHere = true;
      // The older open change of this setting gives its undo to the new one.
      refreshUndo();
      return entryId;
    },
    async careTools() {
      // Tests set `__tmCareBuild` to play another Windows (default: Windows 11 24H2).
      const build = (globalThis as { __tmCareBuild?: number }).__tmCareBuild ?? 26100;
      // Mirrors `Tool::min_build` in `crates/pc-tune/src/tools.rs` (0 = every Windows 10).
      const all: [CareTool, number][] = [
        ['storageSettings', 0],
        ['diskCleanup', 0],
        ['recycleBin', 0],
        ['startupApps', 17134],
        ['systemProtection', 0],
        ['powerSettings', 0],
        ['displayAdvanced', 0],
        ['graphicsSettings', 17134],
        ['gamingCaptures', 15063],
        ['gameMode', 15063],
        ['notifications', 0],
        ['appsFeatures', 0],
        ['privacyGeneral', 0],
        ['privacyDiagnostics', 0],
        ['windowsUpdate', 0],
        ['deviceSecurity', 17134],
      ];
      return { build, tools: all.filter(([, min]) => build >= min).map(([x]) => x) };
    },
    async reads() {
      // Like `pc_tune::reads` with an empty `VERIFIED_READS`: nothing is read yet. Tests set
      // `__tmCareReads` to play rows that passed their hand test.
      const played = (
        globalThis as { __tmCareReads?: Partial<Record<OptRead['id'], OptReadValue>> }
      ).__tmCareReads;
      const ids = [
        'gameMode',
        'capture',
        'windowed',
        'gpuScheduling',
        'storageSense',
        'memoryIntegrity',
      ] as const;
      return ids.map((id) => ({ id, state: played?.[id] ?? 'notChecked' }));
    },
    async ramSpeed() {
      // Like `disk_opt_ram_speed` while `ramSpeed` is not verified: nothing. Tests set
      // `__tmCareRam` to play a verified read.
      return (globalThis as { __tmCareRam?: RamSpeed | null }).__tmCareRam ?? null;
    },
    async graphicsDriver() {
      // Tests set `__tmCareDriver` (or `null`) to play another driver; default: invented numbers.
      const g = globalThis as { __tmCareDriver?: GraphicsDriver | null };
      return g.__tmCareDriver === undefined
        ? { version: '32.0.15.6614', date: '2026-10-12' }
        : g.__tmCareDriver;
    },
    async processorClock() {
      // Tests set `__tmCareClock` to play a busy PC; default: an idle one, clocked down.
      return (globalThis as { __tmCareClock?: ClockState | null }).__tmCareClock ?? 'down';
    },
    async displayModes() {
      // Tests set `__tmCareDisplay` (or `null`) to play another display; default 60 of 144 Hz.
      const g = globalThis as { __tmCareDisplay?: { nowHz: number; maxHz: number } | null };
      return g.__tmCareDisplay === undefined ? { nowHz: 60, maxHz: 144 } : g.__tmCareDisplay;
    },
    async hasBattery() {
      // Tests set `__tmCareBattery` to play a laptop; default: a desktop without one.
      return (globalThis as { __tmCareBattery?: boolean | null }).__tmCareBattery ?? false;
    },
    async resetTweaks() {
      // Tests can name settings that were "changed in Windows since" (`__tmCareResetLeft`: left
      // as they are, no longer changed here) or that "cannot be written" (`__tmCareResetFailed`:
      // they stay changed here for another try).
      const leftIds = hookIds('__tmCareResetLeft');
      const failedIds = hookIds('__tmCareResetFailed');
      const report = { restored: [] as string[], failed: [] as string[], left: [] as string[] };
      for (const [id, first] of [...tweakOriginals]) {
        const tweak = tweaks.find((x) => x.id === id)!;
        if (failedIds.includes(id)) {
          report.failed.push(id);
          continue;
        }
        tweakOriginals.delete(id);
        tweak.changedHere = false;
        if (leftIds.includes(id)) {
          markStale('tweak', id);
          report.left.push(id);
          continue;
        }
        tweak.on = first.on;
        tweak.custom = first.custom;
        tweak.choice = first.choice;
        for (const e of careEntries) {
          if (e.kind === 'tweak' && e.subject === id && !e.stale) e.undone = true;
        }
        report.restored.push(id);
      }
      refreshUndo();
      return report;
    },
  };

  return {
    supported: true,
    optimize,
    // Tests set `__tmDiskTroubled` to a drive root to play a drive that reports problems.
    listDrives: async () => {
      const troubled = (globalThis as { __tmDiskTroubled?: string }).__tmDiskTroubled;
      return DRIVES.map((d) =>
        d.root === troubled ? { ...d, health: { ...d.health, status: 'warning' as const } } : d,
      );
    },
    async startScan(root, onProgress) {
      const scanId = ++nextId;
      const state: State = {
        tree: new FakeTree(root, SPEC, accessTracked(root)),
        cancelled: false,
        paused: false,
        dupCancelled: false,
        done: 0,
        manual: stepMs() <= 0,
      };
      scans.set(scanId, state);
      const total = state.tree.nodes[0]!;
      const result = new Promise<ScanSummary>((resolve) => {
        let step = 0;
        const steps = 6;
        const schedule = (ms: number) => {
          if (!state.manual) setTimeout(tick, ms);
        };
        const tick = () => {
          if (step >= steps) return;
          if (state.paused && !state.cancelled) return void schedule(50);
          step++;
          state.done = step / steps;
          const f = state.cancelled ? step / steps : Math.min(step / steps, 1);
          const p: ScanProgress = {
            files: Math.round(total.files * f),
            dirs: 12,
            bytes: Math.round(total.bytes * f),
            current: `${root}Nutzer\\Beispiel\\Bilder`,
          };
          onProgress(p);
          if (state.cancelled || step >= steps) {
            resolve({
              scanId,
              root,
              rootNode: { ...total, name: root },
              cancelled: state.cancelled,
              files: total.files,
              dirs: 12,
              bytes: total.bytes,
              logicalBytes: total.logicalBytes,
              cloudBytes: 0,
              skippedLinks: 1,
              accessTracked: accessTracked(root),
              notRead: [{ path: `${root}System\\Geschützt`, reason: 'denied' }],
              notReadTotal: 1,
              elapsedMs: 300,
            });
          } else schedule(stepMs());
        };
        state.tick = tick;
        (globalThis as { __tmDiskScanStep?: () => void }).__tmDiskScanStep = tick;
        schedule(stepMs());
      });
      return { scanId, result };
    },
    async cancelScan(id) {
      const state = get(id);
      state.cancelled = true;
      if (state.manual) state.tick?.();
    },
    async pauseScan(id, paused) {
      get(id).paused = paused;
    },
    async liveScan(id, minBytes) {
      const state = scans.get(id);
      if (!state) return [];
      // The fake reveals its top folders one after the other while the scan "runs".
      const t = state.tree;
      const top = t.children(0, 1, 0).filter((n) => n.kind === 'dir');
      const shown = top.slice(0, Math.ceil(top.length * state.done));
      const ids = new Set(shown.map((n) => n.id));
      // The folder revealed last is still being counted (like the native side, which marks a
      // folder finished only when its walk returns); the ones before it are complete.
      const running = state.done < 1;
      const counting = running ? shown.at(-1)?.id : undefined;
      const nodes = t
        .children(0, 2, minBytes)
        .filter((n) => n.kind === 'dir' && (ids.has(n.id) || ids.has(n.parentId ?? -1)))
        .map((n) => (n.id === counting || n.parentId === counting ? { ...n, pending: true } : n));
      const bytes = shown.reduce((s, n) => s + n.bytes, 0);
      return [{ ...t.copy(0), bytes, childCount: shown.length, pending: running }, ...nodes];
    },
    async dropScan(id) {
      scans.delete(id);
      // Like the native IPC round trip: the caller must not depend on this being instant.
      await new Promise((r) => setTimeout(r, 120));
    },
    async children(id, node, depth, minBytes) {
      return get(id).tree.children(node, depth, minBytes);
    },
    async node(id, node) {
      const t = get(id).tree;
      const n = t.nodes[node];
      if (!n || t.isRemoved(node)) return null;
      return { ...n, name: node === 0 ? t.nodes[0]!.name : n.name };
    },
    async query(id, q) {
      return get(id).tree.query(q);
    },
    async steamGames(id) {
      // The invented "Programme\Spiel" plays the part of an installed Steam game.
      const t = get(id).tree;
      const games: SteamGame[] = [];
      for (const hit of t.query({ scope: 'dirs', limit: 500 })) {
        if (hit.name !== 'Spiel') continue;
        games.push({
          appId: 4242,
          title: 'Beispielspiel',
          lastPlayed: FAKE_NOW - 700 * DAY,
          node: hit,
        });
      }
      return games;
    },

    async knownPlaces() {
      return [
        { id: 'temp', path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Temp' },
        { id: 'chrome', path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Chrome\\Cache' },
        { id: 'downloads', path: 'C:\\Nutzer\\Beispiel\\Downloads' },
      ];
    },
    async placeSizes() {
      return [
        {
          id: 'temp',
          path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Temp',
          sizeBytes: 3.4 * GB,
          partial: false,
        },
        {
          id: 'chrome',
          path: 'C:\\Nutzer\\Beispiel\\AppData\\Local\\Chrome\\Cache',
          sizeBytes: 0.9 * GB,
          partial: false,
        },
        {
          id: 'downloads',
          path: 'C:\\Nutzer\\Beispiel\\Downloads',
          sizeBytes: 12.3 * GB,
          partial: true,
        },
      ];
    },
    async recycleSize() {
      return 1.2 * GB;
    },
    async nodePath(id, node) {
      return get(id).tree.pathOf(node);
    },
    async reveal(id, node) {
      (globalThis as { __tmDiskRevealed?: string[] }).__tmDiskRevealed!.push(
        get(id).tree.pathOf(node),
      );
    },
    async canDelete(id, node) {
      return denyReason(get(id).tree, node);
    },
    async planDelete(id, nodes) {
      const tree = get(id).tree;
      const items: DeletePlan['items'] = [];
      const denied: DeletePlan['denied'] = [];
      for (const nid of [...new Set(nodes)]) {
        const why = denyReason(tree, nid);
        if (why) {
          denied.push({ nodeId: nid, name: tree.nameOf(nid), reason: why });
          continue;
        }
        const n = tree.nodes[nid]!;
        items.push({
          nodeId: nid,
          name: n.name,
          path: tree.pathOf(nid),
          isDir: n.kind === 'dir',
          bytes: n.bytes,
          files: n.files,
          flags: flagsOf(tree, nid),
          drive: drive(tree),
        });
      }
      // Entries inside another selected entry are covered by it.
      const covered = (nid: number) =>
        items.some((o) => o.nodeId !== nid && tree.pathOf(nid).startsWith(`${o.path}\\`));
      const kept = items.filter((i) => !covered(i.nodeId));
      const plan: DeletePlan = {
        planId: ++nextId,
        items: kept,
        denied,
        totalBytes: kept.reduce((s, i) => s + i.bytes, 0),
        totalFiles: kept.reduce((s, i) => s + i.files, 0),
        large: false,
        trashDoubleConfirm: false,
        permanentDoubleConfirm: true,
        trashLikely: kept.every((i) => i.drive === 'fixed'),
      };
      plan.large = plan.totalBytes > TRASH_LIMIT || plan.totalFiles > LARGE_FILES;
      plan.trashDoubleConfirm = needsDoubleConfirm(plan, 'trash');
      plan.permanentDoubleConfirm = needsDoubleConfirm(plan, 'permanent');
      plans.set(plan.planId, { scanId: id, plan, cancelled: false });
      return plan;
    },
    async runDelete(planId, mode, confirmedTwice, onProgress) {
      const stored = plans.get(planId);
      if (!stored) throw new Error('unknown-plan');
      if (needsDoubleConfirm(stored.plan, mode) && !confirmedTwice)
        throw new Error('confirmation-missing');
      const tree = get(stored.scanId).tree;
      const items: DeleteItemReport[] = [];
      let freed = 0;
      let files = 0;
      for (const [i, it] of stored.plan.items.entries()) {
        onProgress({
          itemsDone: i,
          itemsTotal: stored.plan.items.length,
          current: it.name,
          filesDeleted: files,
        });
        await wait(150);
        const base = {
          node: it.nodeId,
          name: it.name,
          filesDeleted: 0,
          bytes: 0,
          errors: [],
          errorsTotal: 0,
        };
        if (stored.cancelled) {
          items.push({ ...base, outcome: 'cancelled', reason: null });
          continue;
        }
        const why = denyReason(tree, it.nodeId);
        if (why) {
          items.push({ ...base, outcome: 'skipped', reason: why });
        } else if (mode === 'trash' && it.drive !== 'fixed') {
          items.push({ ...base, outcome: 'trashUnavailable', reason: null });
        } else if (it.name === 'Editor') {
          // A program that is running: its files cannot be removed.
          const exe = `${it.path}\\Editor.exe`;
          if (mode === 'trash')
            items.push({
              ...base,
              outcome: 'failed',
              reason: 'in-use',
              errors: [{ path: exe, reason: 'in-use' }],
              errorsTotal: 1,
            });
          else {
            files += it.files - 1;
            items.push({
              ...base,
              outcome: 'partial',
              reason: 'in-use',
              filesDeleted: it.files - 1,
              errors: [{ path: exe, reason: 'in-use' }],
              errorsTotal: 1,
            });
          }
        } else {
          tree.remove(it.nodeId);
          freed += it.bytes;
          files += it.files;
          items.push({
            ...base,
            outcome: 'deleted',
            reason: null,
            filesDeleted: it.files,
            bytes: it.bytes,
          });
        }
      }
      onProgress({
        itemsDone: items.length,
        itemsTotal: items.length,
        current: '',
        filesDeleted: files,
      });
      plans.delete(planId);
      // Like the native side: a deletion is noted in the history (category and size only).
      if (files > 0 || freed > 0)
        careEntries.push({
          id: careEntries.length + 1,
          at: FAKE_NOW,
          kind: 'cleanup',
          subject: cleanupScans.get(stored.scanId) ?? 'scan',
          label: '',
          bytes: freed,
          files,
          permanent: mode === 'permanent',
          on: null,
          canUndo: false,
          undone: false,
        });
      return {
        mode,
        items,
        cancelled: stored.cancelled,
        filesDeleted: files,
        freedBytes: freed,
        rootNode: { ...tree.nodes[0]! },
      };
    },
    async cancelDelete(planId) {
      const p = plans.get(planId);
      if (p) p.cancelled = true;
    },
    async findDuplicates(id, under) {
      const state = get(id);
      state.dupCancelled = false;
      await wait(150);
      if (state.dupCancelled) throw new Error('cancelled');
      const files = state.tree.query({ scope: 'files', under: under || undefined, limit: 500 });
      const bySize = new Map<number, DiskNode[]>();
      for (const f of files) bySize.set(f.logicalBytes, [...(bySize.get(f.logicalBytes) ?? []), f]);
      const groups: DupGroup[] = [...bySize.entries()]
        .filter(([, list]) => list.length > 1)
        .map(([size, list]) => ({ size, wasted: size * (list.length - 1), files: list }))
        .sort((a, b) => b.wasted - a.wasted);
      return groups;
    },
    async cancelDuplicates(id) {
      get(id).dupCancelled = true;
    },
  };
}
