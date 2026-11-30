import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { formatTimestamp } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import type { DriveInfo } from '@/core/platform/disk';
import type {
  CareEntry,
  CareTools,
  DisplayModes,
  StartupItem,
  TweakState,
} from '@/core/platform/optimize';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, ErrorState, SkeletonRows } from '@/ui';
import { befundLines, sinceRows } from '../logic/optimize';
import { useFold } from '../optimizeFolds';
import { Befund } from './Befund';
import { Measures } from './Measures';
import { Since } from './Since';
import styles from './OptimizeTab.module.css';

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
  readAt: null,
};

const value = <T,>(r: PromiseSettledResult<T>): T | null =>
  r.status === 'fulfilled' ? r.value : null;

/**
 * The reads of the tab: all of them once when it opens and on "Nachsehen" (never on a timer);
 * after a change only what it touched (the list and the history).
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
    const [startup, tweaks, history, drives, display, battery, tools] = await Promise.allSettled([
      o.startupList(),
      o.tweaks(),
      o.history(),
      disk.listDrives(),
      o.displayModes(),
      o.hasBattery(),
      o.careTools(),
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
      readAt: now(),
    });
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
    if (alive.current) setReads((x) => ({ ...x, startup: r.list, startupFailed: r.failed }));
    await readHistory();
  }, [readHistory]);

  const readTweaks = useCallback(async () => {
    const r = await getPlatform()
      .disk.optimize.tweaks()
      .then((list) => ({ list, failed: false }))
      .catch(() => ({ list: null, failed: true }));
    if (alive.current) setReads((x) => ({ ...x, tweaks: r.list, tweaksFailed: r.failed }));
    await readHistory();
  }, [readHistory]);

  return { reads, readAll, readStartup, readTweaks };
}

const AUTOSTART_TOGGLE = 'disk-opt-autostart-toggle';

/**
 * Tab "Optimieren" (PC optimieren, package 1): Befund, "Seit deiner ersten Änderung" and "Alle
 * Maßnahmen" (Start, Energie, Ruhiger und privater). It replaces the tabs "Autostart" and
 * "Windows-Einstellungen"; their old links land here (`#start` opens the autostart list,
 * `#ruhiger` the calm settings). Every change goes through the journal and can be taken back;
 * nothing runs by itself.
 */
export function OptimizeTab({ onTidy }: { onTidy: () => void }) {
  const optimize = getPlatform().disk.optimize;
  const toast = useUiStore((s) => s.toast);
  const { reads, readAll, readStartup, readTweaks } = useReads();
  const [announce, setAnnounce] = useState(false);
  const { hash } = useLocation();
  const befundFold = useFold('befund');
  const start = useFold('start');
  const energie = useFold('energie');
  const ruhiger = useFold('ruhiger');
  const [autostartOpen, setAutostartOpen] = useState(hash === '#start');
  /** Focus the autostart disclosure once it is in the page (after "Ansehen"). */
  const focusToggle = useRef(false);
  const o = t.disk.opt;

  useEffect(() => {
    if (optimize.windows) void readAll();
  }, [optimize, readAll]);

  // An old link (`?tab=startup` → `#start`, `?tab=tweaks` → `#ruhiger`) opens its group.
  const [openStart, openRuhiger] = [start[1], ruhiger[1]];
  useEffect(() => {
    if (hash === '#start') openStart(true);
    if (hash === '#ruhiger') openRuhiger(true);
  }, [hash, openStart, openRuhiger]);
  // …and brings it into view once it is drawn (its top, not its middle: a group can be taller
  // than the window).
  const drawn = hash === '#ruhiger' ? reads.tweaks !== null : reads.readAt !== null;
  const scrolled = useRef(false);
  useEffect(() => {
    if (!drawn || scrolled.current || (hash !== '#start' && hash !== '#ruhiger')) return;
    scrolled.current = true;
    document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [drawn, hash]);

  useEffect(() => {
    if (!focusToggle.current || !autostartOpen || !start[0]) return;
    focusToggle.current = false;
    const el = document.getElementById(AUTOSTART_TOGGLE);
    el?.scrollIntoView({ block: 'start' });
    el?.focus();
  }, [autostartOpen, start]);

  if (!optimize.windows)
    return (
      <div className={styles.tab}>
        <p className={styles.lead}>{o.onlyWindows}</p>
      </div>
    );

  const check = () => {
    setAnnounce(true);
    void readAll();
  };

  const loading = reads.readAt === null;
  const failed = !loading && reads.startupFailed && reads.tweaksFailed;
  const plan = reads.tweaks?.find((x) => x.id === 'powerPlan') ?? null;
  const befund = befundLines({
    startup: reads.startup,
    drives: reads.drives,
    display: reads.display,
    plan,
    hasBattery: reads.battery,
  });
  const since = reads.history ? sinceRows(reads.history, reads.startup, reads.tweaks) : [];
  const canOpenDisplay = reads.tools?.tools.includes('displayAdvanced') ?? false;

  const openAutostart = () => {
    focusToggle.current = true;
    start[1](true);
    setAutostartOpen(true);
    // Already open: the effect above does not run again, so move the focus here.
    if (autostartOpen && start[0]) {
      focusToggle.current = false;
      const el = document.getElementById(AUTOSTART_TOGGLE);
      el?.scrollIntoView({ block: 'start' });
      el?.focus();
    }
  };

  const chooseBalanced = (id: string) => {
    optimize
      .setTweak('powerPlan', id)
      .then((entryId) => {
        if (entryId === null) return;
        const label = plan?.options.find((x) => x.id === id)?.label ?? '';
        toast(t.disk.tweaks.chosen(t.disk.tweaks.title.powerPlan ?? '', label), {
          label: t.disk.history.undo,
          run: () => {
            optimize
              .undo(entryId)
              .then(() => toast(t.disk.history.undoDone))
              .catch((e: unknown) =>
                toast(
                  e instanceof Error && e.message === 'changed-elsewhere'
                    ? t.disk.history.changedElsewhere
                    : t.disk.history.undoFailed,
                ),
              )
              .finally(() => void readTweaks());
          },
        });
      })
      .catch(() => toast(t.disk.tweaks.setFailed))
      .finally(() => void readTweaks());
  };

  const openDisplay = () => {
    optimize.openTool('displayAdvanced').catch(() => toast(o.openFailed));
  };

  return (
    <div className={styles.tab}>
      <p className={styles.lead}>{o.lead}</p>
      {loading ? (
        <div>
          <span className="sr-only">{o.loading}</span>
          <SkeletonRows count={3} />
        </div>
      ) : failed ? (
        <div className={styles.section}>
          <ErrorState title={o.failed} />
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
            open={befundFold[0]}
            onToggle={befundFold[1]}
            actions={{
              onAutostart: openAutostart,
              onTidy,
              ...(canOpenDisplay ? { onRefresh: openDisplay } : {}),
              onBalanced: chooseBalanced,
            }}
          />
          {since.length > 0 ? <Since rows={since} /> : null}
          <Measures
            startup={reads.startup}
            startupFailed={reads.startupFailed}
            onStartupChanged={() => void readStartup()}
            tweaks={reads.tweaks}
            tweaksFailed={reads.tweaksFailed}
            onTweaksChanged={() => void readTweaks()}
            folds={{ start, energie, ruhiger }}
            autostartOpen={autostartOpen}
            onAutostartOpen={setAutostartOpen}
            autostartToggle={AUTOSTART_TOGGLE}
          />
        </>
      )}
    </div>
  );
}
