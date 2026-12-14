import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { formatTimestamp } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import type { DriveInfo } from '@/core/platform/disk';
import type {
  CareEntry,
  CareTool,
  CareTools,
  DisplayModes,
  GraphicsDriver,
  OptRead,
  RamSpeed,
  StartupItem,
  TweakState,
} from '@/core/platform/optimize';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, ErrorState, SkeletonRows } from '@/ui';
import {
  ansehenRows,
  befundLines,
  gpuSchedGuide,
  machineGuide,
  playRows,
  sinceRows,
  windowsRows,
  type BefundLine,
} from '../logic/optimize';
import { useFold } from '../optimizeFolds';
import { Befund } from './Befund';
import { Measures } from './Measures';
import { Profiles } from './Profiles';
import { TabHead } from './QuickOverview';
import { Since } from './Since';
import { useTweakActions } from './useTweakActions';
import styles from './OptimizeTab.module.css';
import { tDisk } from '@/strings.disk';

/** What the tab read; `null` = not (yet) read or the read failed. Memory only, never stored. */
interface Reads {
  startup: StartupItem[] | null;
  startupFailed: boolean;
  tweaks: TweakState[] | null;
  tweaksFailed: boolean;
  history: CareEntry[] | null;
  drives: DriveInfo[] | null;
  display: DisplayModes | null;
  battery: boolean | null;
  tools: CareTools | null;
  /** The gated reads of the gaming rows (unverified ones come back `notChecked`, unread). */
  gated: OptRead[] | null;
  /** D2 (only once verified) and R1 of "Nur zum Ansehen". */
  ram: RamSpeed | null;
  driver: GraphicsDriver | null;
  /** When the last full read ended (`now()`), `null` before the first. */
  readAt: number | null;
}

const EMPTY: Reads = {
  startup: null,
  startupFailed: false,
  tweaks: null,
  tweaksFailed: false,
  history: null,
  drives: null,
  display: null,
  battery: null,
  tools: null,
  gated: null,
  ram: null,
  driver: null,
  readAt: null,
};

type Fold = [boolean, (open: boolean) => void];

/**
 * A fold shown open for this view when `forced` (an old link), whatever is stored, and without
 * storing anything; the person's own click stores as usual and ends the override.
 */
function useViewFold([stored, set]: Fold, forced: boolean): Fold {
  const [local, setLocal] = useState<boolean | null>(forced ? true : null);
  const toggle = useCallback(
    (open: boolean) => {
      setLocal(null);
      set(open);
    },
    [set],
  );
  return [local ?? stored, toggle];
}

const value = <T,>(r: PromiseSettledResult<T>): T | null =>
  r.status === 'fulfilled' ? r.value : null;

/**
 * The reads of the tab: all of them once when it opens and on "Nachsehen" (never on a timer);
 * after a change only what it touched (the list and the history). Every read of a Befund input
 * moves "gelesen um".
 */
function useReads() {
  const [reads, setReads] = useState<Reads>(EMPTY);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const readAll = useCallback(async () => {
    const { disk } = getPlatform();
    const o = disk.optimize;
    const [startup, tweaks, history, drives, display, battery, tools, gated, ram, driver] =
      await Promise.allSettled([
        o.startupList(),
        o.tweaks(),
        o.history(),
        disk.listDrives(),
        o.displayModes(),
        o.hasBattery(),
        o.careTools(),
        o.reads(),
        o.ramSpeed(),
        o.graphicsDriver(),
      ]);
    if (!alive.current) return;
    setReads({
      startup: value(startup),
      startupFailed: startup.status === 'rejected',
      tweaks: value(tweaks),
      tweaksFailed: tweaks.status === 'rejected',
      history: value(history)?.entries ?? null,
      drives: value(drives),
      display: value(display),
      battery: value(battery),
      tools: value(tools),
      gated: value(gated),
      ram: value(ram),
      driver: value(driver),
      readAt: now(),
    });
  }, []);

  /**
   * "Nachsehen" of the card "Autostart für alle Konten": the autostart list again (nothing else);
   * a failed read keeps the list and answers `false`.
   */
  const readMachine = useCallback(async () => {
    const list = await getPlatform()
      .disk.optimize.startupList()
      .catch(() => null);
    if (list && alive.current) setReads((x) => ({ ...x, startup: list, startupFailed: false }));
    return list !== null;
  }, []);

  /** "Nachsehen" of a verified gaming row: only the gated reads again. */
  const readGated = useCallback(async () => {
    const gated = await getPlatform()
      .disk.optimize.reads()
      .catch(() => null);
    if (alive.current) setReads((r) => ({ ...r, gated }));
  }, []);

  const readHistory = useCallback(async () => {
    const history = await getPlatform()
      .disk.optimize.history()
      .then((h) => h.entries)
      .catch(() => null);
    if (alive.current) setReads((r) => ({ ...r, history }));
  }, []);

  const readStartup = useCallback(async () => {
    const r = await getPlatform()
      .disk.optimize.startupList()
      .then((list) => ({ list, failed: false }))
      .catch(() => ({ list: null, failed: true }));
    if (alive.current)
      setReads((x) => ({ ...x, startup: r.list, startupFailed: r.failed, readAt: now() }));
    await readHistory();
  }, [readHistory]);

  const readTweaks = useCallback(async () => {
    const r = await getPlatform()
      .disk.optimize.tweaks()
      .then((list) => ({ list, failed: false }))
      .catch(() => ({ list: null, failed: true }));
    if (alive.current)
      setReads((x) => ({ ...x, tweaks: r.list, tweaksFailed: r.failed, readAt: now() }));
    await readHistory();
  }, [readHistory]);

  return { reads, readAll, readStartup, readTweaks, readGated, readMachine };
}

const AUTOSTART_TOGGLE = 'disk-opt-autostart-toggle';
const BEFUND_CHECK = 'disk-opt-befund-check';
const BEFUND_TITLE = 'disk-opt-befund-title';

/** Brings the autostart disclosure into view and gives it the focus. */
function focusAutostartToggle() {
  const el = document.getElementById(AUTOSTART_TOGGLE);
  el?.scrollIntoView({ block: 'start' });
  el?.focus();
}

/**
 * Tab "Optimieren" (PC optimieren, packages 1–3): Befund, Profile ("Spielen", "Akku"), "Seit
 * deiner ersten Änderung" and "Alle Maßnahmen" (Start, Spielen, Energie, Ruhiger und privater,
 * Macht Windows selbst, Nur zum Ansehen). It replaces the tabs "Autostart" and
 * "Windows-Einstellungen"; their old links land here (`#start` opens the autostart list,
 * `#ruhiger` the calm settings, for this view only). Every change goes through the journal and
 * can be taken back; nothing runs by itself.
 */
export function OptimizeTab({ onTidy }: { onTidy: () => void }) {
  const optimize = getPlatform().disk.optimize;
  const toast = useUiStore((s) => s.toast);
  const { reads, readAll, readStartup, readTweaks, readGated, readMachine } = useReads();
  /** The polite "gelesen um" is said only when a "Nachsehen" has ended; any other read clears it. */
  const [announce, setAnnounce] = useState(false);
  /** A "Nachsehen" is running. */
  const [checking, setChecking] = useState(false);
  const rereadTweaks = useCallback(() => {
    setAnnounce(false);
    return readTweaks();
  }, [readTweaks]);
  const actions = useTweakActions(rereadTweaks);
  const { hash, pathname, search } = useLocation();
  const navigate = useNavigate();
  const befundFold = useFold('befund');
  const storedStart = useFold('start');
  const spielen = useFold('spielen');
  const energie = useFold('energie');
  const storedRuhiger = useFold('ruhiger');
  const windowsFold = useFold('windows');
  // Facts to look at: folded on the first visit (CONCEPT §2.4); the stored choice wins after.
  const ansehen = useFold('ansehen', { closed: true });
  // An old link (`?tab=startup` → `#start`, `?tab=tweaks` → `#ruhiger`) opens its group for this
  // view only: the stored fold is not touched until the person folds it themselves.
  const [linked] = useState(hash);
  const start = useViewFold(storedStart, linked === '#start');
  const ruhiger = useViewFold(storedRuhiger, linked === '#ruhiger');
  const [autostartOpen, setAutostartOpen] = useState(linked === '#start');
  /** Focus the autostart disclosure once it is in the page (after "Ansehen"). */
  const focusToggle = useRef(false);
  /** A Befund action whose line may go: once read again and gone, the focus moves up. */
  const befundFocus = useRef<BefundLine['id'] | null>(null);
  const o = tDisk.opt;

  useEffect(() => {
    if (optimize.windows) void readAll();
  }, [optimize, readAll]);

  // The old link's group comes into view once drawn (its top: a group can be taller than the
  // window); then the hash goes, so a reload starts with the remembered folds.
  const drawn = linked === '#ruhiger' ? reads.tweaks !== null : reads.readAt !== null;
  useEffect(() => {
    if (!drawn || (hash !== '#start' && hash !== '#ruhiger')) return;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
    void navigate({ pathname, search }, { replace: true });
  }, [drawn, hash, pathname, search, navigate]);

  const startOpen = start[0];
  useEffect(() => {
    if (!focusToggle.current || !autostartOpen || !startOpen) return;
    focusToggle.current = false;
    focusAutostartToggle();
  }, [autostartOpen, startOpen]);

  const loading = reads.readAt === null;
  const plan = reads.tweaks?.find((x) => x.id === 'powerPlan') ?? null;
  const befund = befundLines({
    startup: reads.startup,
    drives: reads.drives,
    display: reads.display,
    plan,
    hasBattery: reads.battery,
  });
  const lineIds = befund.lines.map((l) => l.id).join(' ');
  const befundOpen = befundFold[0];
  // After a Befund action, on the first read that follows: if its line is gone, the focus goes
  // to "Nachsehen" (or the heading while the Befund is folded), never to the page body.
  useEffect(() => {
    const id = befundFocus.current;
    if (id === null) return;
    befundFocus.current = null;
    if (lineIds.split(' ').includes(id)) return;
    document.getElementById(befundOpen ? BEFUND_CHECK : BEFUND_TITLE)?.focus();
  }, [reads, lineIds, befundOpen]);

  if (!optimize.windows)
    return (
      <div className={styles.tab}>
        <p className={styles.lead}>{o.onlyWindows}</p>
      </div>
    );

  const check = () => {
    // Empty the status first and fill it when the read ends, so a second check in the same minute
    // is said again.
    setAnnounce(false);
    setChecking(true);
    void readAll().finally(() => {
      setChecking(false);
      setAnnounce(true);
    });
  };

  const failed = !loading && reads.startupFailed && reads.tweaksFailed;
  const since = reads.history ? sinceRows(reads.history, reads.startup, reads.tweaks) : [];
  const canOpenDisplay = reads.tools?.tools.includes('displayAdvanced') ?? false;

  const openAutostart = () => {
    start[1](true);
    setAutostartOpen(true);
    // Already open: no effect runs again, so the focus moves right here.
    if (autostartOpen && start[0]) focusAutostartToggle();
    else focusToggle.current = true;
  };

  const chooseBalanced = (id: string) => {
    if (!plan) return;
    actions.change(plan, id, {
      settle: () => {
        befundFocus.current = 'saver';
      },
    });
  };

  const openTool = (tool: CareTool) => {
    optimize.openTool(tool).catch(() => toast(o.openFailed));
  };
  const openDisplay = () => openTool('displayAdvanced');
  const play = playRows({ reads: reads.gated, display: reads.display, tools: reads.tools });
  const windows = {
    rows: windowsRows({ reads: reads.gated, tools: reads.tools }),
    machine: machineGuide(reads.startup),
    gpuSched: gpuSchedGuide(reads.gated),
    tools: reads.tools,
  };
  const facts = ansehenRows({ reads: reads.gated, ram: reads.ram, driver: reads.driver });

  return (
    <div className={styles.tab}>
      <TabHead id="disk-optimize" title={tDisk.tabs.optimize} help={o.lead} />
      {loading ? (
        <div role="status">
          <span className="sr-only">{o.loading}</span>
          <SkeletonRows count={3} />
        </div>
      ) : failed ? (
        <div className={styles.section}>
          <ErrorState title={o.failed} />
          <p className="sr-only" role="status">
            {checking ? o.loading : ''}
          </p>
          <div>
            <Button onClick={check}>{o.check}</Button>
          </div>
        </div>
      ) : (
        <>
          <Befund
            befund={befund}
            readAt={reads.readAt ? formatTimestamp(reads.readAt, { timeStyle: 'short' }) : null}
            announce={announce}
            onCheck={check}
            ids={{ check: BEFUND_CHECK, title: BEFUND_TITLE }}
            open={befundFold[0]}
            onToggle={befundFold[1]}
            actions={{
              onAutostart: openAutostart,
              onTidy,
              ...(canOpenDisplay ? { onRefresh: openDisplay } : {}),
              onBalanced: chooseBalanced,
            }}
          />
          <Profiles
            input={{
              plan,
              hasBattery: reads.battery,
              reads: reads.gated,
              display: reads.display,
              tools: reads.tools,
            }}
            history={reads.history}
            actions={actions}
            onOpenTool={openTool}
          />
          {since.length > 0 ? <Since rows={since} /> : null}
          <Measures
            startup={reads.startup}
            startupFailed={reads.startupFailed}
            onStartupChanged={() => {
              setAnnounce(false);
              void readStartup();
            }}
            tweaks={reads.tweaks}
            tweaksFailed={reads.tweaksFailed}
            onTweaksChanged={() => void rereadTweaks()}
            tweakActions={actions}
            folds={{ start, spielen, energie, ruhiger, windows: windowsFold, ansehen }}
            autostartOpen={autostartOpen}
            onAutostartOpen={setAutostartOpen}
            autostartToggle={AUTOSTART_TOGGLE}
            play={play}
            windows={windows}
            ansehen={facts}
            onOpenTool={openTool}
            onCheckReads={readGated}
            onCheckMachine={readMachine}
            onReadClock={() => optimize.processorClock()}
          />
        </>
      )}
    </div>
  );
}
