import { formatBytes } from '@/core/i18n/format';
import { useEffect, useState, type ReactNode, type Ref } from 'react';
import { getPlatform } from '@/core/platform';
import type { DiskNode, DriveInfo } from '@/core/platform/disk';
import type { CareTool, StartupItem } from '@/core/platform/optimize';
import type { BatteryInfo } from '@/core/platform/system';
import { useUiStore } from '@/stores/ui';
import { Card, HelpHint, Icon, LeadPlate, patternStyles, type IconName, SectionTitle } from '@/ui';
import { useCleanupStore, type CleanupPhase } from '../cleanupStore';
import { useDiskStore } from '../store';
import { percent, type DriveLevel } from '../format';
import { fillLevel } from '../logic/drives';
import { totalBytes } from '../logic/cleanup';
import styles from './QuickOverview.module.css';
import { tDisk } from '@/strings.disk';

/**
 * A tab's heading with its explanation on demand (CONCEPT ui-ideas-2026-12 P8): the paragraph that stood on top of
 * the tab is a `HelpHint` beside the heading; a quiet action may stand at the end of the row.
 */
export function TabHead({
  id,
  title,
  help,
  action,
  headingRef,
}: {
  id: string;
  title: string;
  help?: string;
  action?: ReactNode;
  /** The heading takes the focus when the page asks for it (it gets `tabIndex={-1}` then). */
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className={styles.head}>
      <SectionTitle id={id} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
        {title}
      </SectionTitle>
      {help ? <HelpHint text={help} label={tDisk.help.on(title)} /> : null}
      {action ? <div className={styles.headAction}>{action}</div> : null}
    </div>
  );
}

/** Where a state tile leads: a tab of the page (`startup` = "Optimieren" at its autostart group). */
export type GlanceJump = 'drives' | 'tidy' | 'startup' | 'system';

export interface GlanceTile {
  id: 'storage' | 'autostart' | 'tidy' | 'battery';
  icon: IconName;
  title: string;
  /** The state in one or two words; the tile's colour never says it alone. */
  word: string;
  jump: GlanceJump;
  /** 0–100 for a ring that carries the value (used space, charge). */
  ring?: number;
  ringLabel?: string;
  /** Asks for attention: a drive is almost full. Shown with an icon beside the word. */
  attention?: boolean;
}

export interface GlanceInput {
  drives: readonly DriveInfo[] | null;
  /** `null`: not read (other systems, a failed read): the tile stays away. */
  startup: readonly StartupItem[] | null;
  tidy: { phase: CleanupPhase; bytes: number; count: number };
  battery: BatteryInfo | null;
}

const LEVEL_RANK: Record<DriveLevel, number> = { ok: 0, tight: 1, full: 2 };

/**
 * The overview row of "Dieser PC" (CONCEPT ui-ideas-2026-12 D1, the shape of Gerätestatus): Speicher (the tightest
 * drive's word, the system drive's used space as the ring), Autostart (the own entries that start with Windows, the
 * count the Befund uses), Aufräumen (what this session's search found) and Akku. A tile without a reading is left
 * out. Pure.
 */
export function glanceTiles(input: GlanceInput): GlanceTile[] {
  const g = tDisk.glance;
  const tiles: GlanceTile[] = [];
  const drives = input.drives ?? [];
  if (drives.length > 0) {
    const level = drives
      .map((d) => fillLevel(percent(d.totalBytes - d.freeBytes, d.totalBytes), d.freeBytes))
      .reduce<DriveLevel>((a, b) => (LEVEL_RANK[b] > LEVEL_RANK[a] ? b : a), 'ok');
    const main = drives.find((d) => d.isSystem) ?? drives[0]!;
    tiles.push({
      id: 'storage',
      icon: 'disk',
      title: g.storage,
      word: g.storageWord[level]!,
      jump: 'drives',
      ring: percent(main.totalBytes - main.freeBytes, main.totalBytes),
      ringLabel: g.storageRing,
      attention: level === 'full',
    });
  }
  if (input.startup) {
    const n = input.startup.filter((i) => i.scope === 'user' && i.enabled).length;
    tiles.push({
      id: 'autostart',
      icon: 'power',
      title: g.autostart,
      word: g.autostartWord(n),
      jump: 'startup',
    });
  }
  const { phase, bytes, count } = input.tidy;
  tiles.push({
    id: 'tidy',
    icon: 'sparkles',
    title: g.tidy,
    word:
      phase === 'done'
        ? count > 0
          ? g.tidyFound(formatBytes(bytes))
          : g.tidyWord.none!
        : g.tidyWord[phase]!,
    jump: 'tidy',
  });
  if (input.battery) {
    const b = input.battery;
    tiles.push({
      id: 'battery',
      icon: 'battery',
      title: g.battery,
      word: g.batteryWord(b.charging, b.pluggedIn),
      jump: 'system',
      ...(b.percent === null ? {} : { ring: b.percent, ringLabel: g.batteryRing }),
    });
  }
  return tiles;
}

/** The readings of the overview row that the page does not have already; once per visit and again per tab change. */
function useGlanceReads(tab: string): {
  startup: StartupItem[] | null;
  battery: BatteryInfo | null;
} {
  const [startup, setStartup] = useState<StartupItem[] | null>(null);
  const [battery, setBattery] = useState<BatteryInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const { disk, system } = getPlatform();
    if (disk.optimize.windows)
      disk.optimize
        .startupList()
        .then((l) => alive && setStartup(l))
        .catch(() => alive && setStartup(null));
    system
      .info()
      .then((i) => alive && setBattery(i.battery))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [tab]);
  return { startup, battery };
}

/**
 * The row of state tiles above every tab of "Dieser PC" (P1): a picture only where it carries the value (the ring);
 * with "Bilder: Aufgeräumt" the ring stands as its number. Each tile is a button that opens its tab; the tile of the
 * open tab is marked as current.
 */
export function Glance({
  drives,
  tab,
  onJump,
}: {
  drives: readonly DriveInfo[] | null;
  tab: string;
  onJump: (to: GlanceJump) => void;
}) {
  const reads = useGlanceReads(tab);
  const phase = useCleanupStore((s) => s.phase);
  const places = useCleanupStore((s) => s.places);
  const tiles = glanceTiles({
    drives,
    startup: reads.startup,
    tidy: { phase, bytes: totalBytes(places), count: places.length },
    battery: reads.battery,
  });
  const current = (j: GlanceJump) => (j === 'startup' ? 'optimize' : j) === tab;
  return (
    <section className={styles.glance} aria-label={tDisk.glance.label} data-testid="disk-glance">
      <ul className={styles.glanceList}>
        {tiles.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className={styles.glanceTile}
              data-glance={t.id}
              aria-current={current(t.jump) ? 'true' : undefined}
              onClick={() => onJump(t.jump)}
            >
              <LeadPlate
                icon={t.icon}
                {...(t.ring === undefined ? {} : { ring: t.ring, label: t.ringLabel })}
              />
              <span className={styles.glanceText}>
                <span className={styles.glanceTitle}>{t.title}</span>
                <span className={styles.glanceWord}>
                  {t.attention ? <Icon name="alert" size={16} /> : null}
                  {t.word}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One place of Windows a quick tile opens. */
export interface WindowsPlace {
  id: string;
  icon: IconName;
  name: string;
  /** A short fact beside the name (the recycle bin's size). */
  detail?: string;
  open: () => Promise<void>;
}

/** Quick tiles that open a place of Windows (fixed list, checked natively); a failed opening is said in a toast. */
export function PlaceTiles({ places, label }: { places: readonly WindowsPlace[]; label: string }) {
  const toast = useUiStore((s) => s.toast);
  return (
    <ul className={styles.places} aria-label={label}>
      {places.map((p) => (
        <li key={p.id}>
          <button
            type="button"
            className={styles.place}
            data-place={p.id}
            onClick={() => void p.open().catch(() => toast(tDisk.places.openFailed))}
          >
            <LeadPlate icon={p.icon} />
            <span className={styles.placeText}>
              <span className={styles.placeName}>{p.name}</span>
              {p.detail ? <span className={styles.placeDetail}>{p.detail}</span> : null}
            </span>
            <Icon name="external" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The recycle bin's size, read once; `null` until read or when it cannot be. */
export function useRecycleSize(): number | null {
  const [size, setSize] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    getPlatform()
      .disk.recycleSize()
      .then((b) => alive && setSize(b))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return size;
}

/** The tools this Windows build has; `null` until read (then every tile is offered). */
function useCareTools(): readonly CareTool[] | null {
  const [tools, setTools] = useState<readonly CareTool[] | null>(null);
  useEffect(() => {
    let alive = true;
    getPlatform()
      .disk.optimize.careTools()
      .then((t) => alive && setTools(t.tools))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return tools;
}

/**
 * Below the drives: quick tiles into Windows (Papierkorb, Autostart, Speicher, Task-Manager; Windows only) and the
 * biggest folders of this session's last scan.
 */
export function QuickOverview() {
  const [biggest, setBiggest] = useState<DiskNode[]>([]);
  const scanId = useDiskStore((s) => s.scanId);
  const phase = useDiskStore((s) => s.phase);
  const rootNode = useDiskStore((s) => s.summary?.rootNode);

  useEffect(() => {
    let alive = true;
    if (scanId === null || phase !== 'done' || !rootNode) return;
    getPlatform()
      .disk.children(scanId, rootNode.id, 1, 0)
      .then((list) => {
        if (!alive) return;
        const dirs = list.filter((n) => n.kind === 'dir' && n.name);
        setBiggest([...dirs].sort((a, b) => b.bytes - a.bytes).slice(0, 5));
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [scanId, phase, rootNode]);

  const q = tDisk.quick;
  return (
    <>
      <WindowsPlaces />
      {biggest.length > 0 ? (
        <Card title={q.biggest} className={styles.biggest}>
          <p className={styles.meta}>{q.biggestHint}</p>
          <ul className={patternStyles.plainList}>
            {biggest.map((n) => (
              <li key={n.id} className={styles.biggestRow}>
                <span>{n.name}</span>
                <span className={styles.meta}>{formatBytes(n.bytes)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}

/** The drives tab's quick tiles; other systems have none of these places. */
function WindowsPlaces() {
  const { disk, system } = getPlatform();
  const recycle = useRecycleSize();
  const tools = useCareTools();
  if (!disk.optimize.windows) return null;
  const p = tDisk.places;
  const tool =
    (t: CareTool): (() => Promise<void>) =>
    () =>
      disk.optimize.openTool(t);
  const has = (t: CareTool) => tools === null || tools.includes(t);
  const places: WindowsPlace[] = [
    ...(has('recycleBin')
      ? [
          {
            id: 'recycle',
            icon: 'trash' as const,
            name: p.recycle,
            ...(recycle === null ? {} : { detail: formatBytes(recycle) }),
            open: tool('recycleBin'),
          },
        ]
      : []),
    ...(has('startupApps')
      ? [{ id: 'startup', icon: 'power' as const, name: p.startup, open: tool('startupApps') }]
      : []),
    ...(has('storageSettings')
      ? [{ id: 'storage', icon: 'disk' as const, name: p.storage, open: tool('storageSettings') }]
      : []),
    {
      id: 'taskManager',
      icon: 'activity',
      name: p.taskManager,
      open: () => system.openTaskManager(),
    },
  ];
  return (
    <section className={styles.section} aria-labelledby="disk-places">
      <TabHead id="disk-places" title={p.title} help={p.help} />
      <PlaceTiles places={places} label={p.title} />
    </section>
  );
}
