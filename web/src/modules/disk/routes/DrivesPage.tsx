import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import type { DriveInfo } from '@/core/platform/disk';
import type { CareHealth } from '@/core/platform/optimize';
import type { DiskIo } from '@/core/platform/system';
import { EmptyState, Icon, PageHeader, Skeleton, Tabs } from '@/ui';
import SystemTab from '../components/SystemTab';
import { Advice } from '../components/Advice';
import { trimFact } from '../logic/advice';
import { CleanupTab } from '../components/CleanupTab';
import { HistoryTab } from '../components/HistoryTab';
import { OptimizeTab } from '../components/OptimizeTab';
import { DiskHead } from '../components/DiskHead';
import { DriveCard } from '../components/DriveCard';
import { Glance, QuickOverview, TabHead, type GlanceJump } from '../components/QuickOverview';
import { ScanStatusLine, soFarOf } from '../components/ScanStatusLine';
import { useDriveHistory } from '../history';
import { useDiskStore } from '../store';
import styles from './DrivesPage.module.css';
import { tDisk } from '@/strings.disk';

/** Drives are re-read while the tab is open: the history and the live speed need fresh numbers. */
const REFRESH_MS = 5000;

const TABS = ['drives', 'tidy', 'optimize', 'system', 'history'] as const;
type Tab = (typeof TABS)[number];

/** The tabs "Autostart" and "Windows-Einstellungen" became groups of "Optimieren". */
const MOVED: Record<string, string> = { startup: '#start', tweaks: '#ruhiger' };

/**
 * "Dieser PC": tabs Laufwerke (scan entry), Aufräumen (suggestions), Optimieren (Befund,
 * autostart and documented Windows settings, each with the way back), System (live facts) and
 * Verlauf (what the page changed, with the way back), selected via `?tab=`. Old links
 * `?tab=startup` and `?tab=tweaks` land on "Optimieren" at their group.
 */
export default function ThisPcPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const raw = params.get('tab');
  const moved = raw ? MOVED[raw] : undefined;
  const tab: Tab = moved ? 'optimize' : (TABS.find((k) => k === raw) ?? 'drives');
  useEffect(() => {
    if (moved) void navigate({ search: '?tab=optimize', hash: moved }, { replace: true });
  }, [moved, navigate]);
  const list = useDriveList(tab === 'drives');
  // "Aufräumen öffnen" from the Befund: the tab's heading takes the focus once.
  const [focusTidy, setFocusTidy] = useState(false);
  const setTab = (k: Tab) => {
    setFocusTidy(false);
    setParams(k === 'drives' ? {} : { tab: k }, { replace: true });
  };
  const startScan = useStartScan();
  // A state tile of the overview row opens its tab; Autostart goes through the old link, which lands on
  // "Optimieren" with its group open and in view.
  const jump = (to: GlanceJump) => {
    if (to === 'startup') {
      setFocusTidy(false);
      setParams({ tab: 'startup' }, { replace: true });
    } else setTab(to);
  };
  return (
    <>
      <DiskHead drives={list.drives} failed={list.failed} />
      <PageHeader
        title={tDisk.title}
        views={
          <Tabs
            label={tDisk.tabsLabel}
            value={tab}
            options={TABS.map((k) => ({ value: k, label: tDisk.tabs[k] }))}
            onChange={setTab}
          />
        }
      />
      <Glance drives={list.drives} tab={tab} onJump={jump} />
      {tab === 'system' ? <SystemTab /> : null}
      {tab === 'tidy' ? (
        <CleanupTab onScan={startScan} onDrives={() => setTab('drives')} focusHeading={focusTidy} />
      ) : null}
      {tab === 'optimize' && !moved ? (
        <OptimizeTab
          onTidy={() => {
            setTab('tidy');
            setFocusTidy(true);
          }}
        />
      ) : null}
      {tab === 'history' ? <HistoryTab /> : null}
      {tab === 'drives' ? (
        <DrivesTab {...list} onScan={startScan} onTidy={() => setTab('tidy')} />
      ) : null}
      {/* The one privacy sentence of the page (P8), in place of one in every tab's paragraph. */}
      <p className={styles.privacy}>
        <Icon name="lock" size={16} />
        <span>{tDisk.help.privacy}</span>
      </p>
    </>
  );
}

/**
 * The module's scan while the user is on the drives page and the scan is not one of the drives'
 * (a clean-up place): running (Pause, Abbrechen, Zum Scan), ended or cancelled (Zum Ergebnis),
 * failed (the reason, Zum Scan). A drive's own scan shows its state in the drive's card instead.
 * One `ScanStatusLine` in every state, so the status text changes in place; its own component, so
 * the once-a-second figure re-renders this line and not the drive cards.
 */
function ScanLine() {
  const phase = useDiskStore((s) => s.phase);
  const root = useDiskStore((s) => s.root);
  const progress = useDiskStore((s) => s.progress);
  const paused = useDiskStore((s) => s.paused);
  const error = useDiskStore((s) => s.error);
  const cancelled = useDiskStore((s) => s.summary?.cancelled ?? false);
  const cancel = useDiskStore((s) => s.cancel);
  const togglePause = useDiskStore((s) => s.togglePause);
  if (!root || phase === 'idle') return null;
  if (phase === 'scanning')
    return (
      <ScanStatusLine
        state={paused ? tDisk.scan.pausedOf(root) : tDisk.scan.runningOf(root)}
        detail={soFarOf(progress)}
        to="/disk/scan"
        linkText={tDisk.scan.toScan}
        actions={{ paused, onPause: () => void togglePause(), onCancel: () => void cancel() }}
      />
    );
  // Failed: there is no result, only the reason, and the scan page to try again.
  if (phase === 'failed')
    return (
      <ScanStatusLine
        state={tDisk.scan.failedOf(root)}
        detail={tDisk.scan.failed(error ?? '')}
        to="/disk/scan"
        linkText={tDisk.scan.toScan}
      />
    );
  return (
    <ScanStatusLine
      state={cancelled ? tDisk.scan.cancelledOf(root) : tDisk.scan.endedOf(root)}
      to="/disk/scan"
      linkText={tDisk.scan.toResult}
    />
  );
}

interface DriveList {
  drives: DriveInfo[] | null;
  failed: boolean;
  io: DiskIo[];
}

/**
 * Drives for the head and the drives tab: one read every few seconds while visible; the live I/O only for
 * the drives tab (`withIo`), the System tab reads its own.
 */
function useDriveList(withIo: boolean): DriveList {
  const [drives, setDrives] = useState<DriveInfo[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [io, setIo] = useState<DiskIo[]>([]);
  const record = useDriveHistory((s) => s.record);

  useEffect(() => {
    let alive = true;
    const disk = getPlatform().disk;
    const system = getPlatform().system;
    const load = () => {
      if (document.hidden) return;
      disk
        .listDrives()
        .then((d) => {
          if (!alive) return;
          setDrives(d);
          record(d);
        })
        .catch(() => alive && setFailed(true));
      if (withIo)
        system
          .diskIo()
          .then((r) => alive && setIo(r))
          .catch(() => undefined);
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [record, withIo]);
  return { drives, failed, io };
}

/** Starts the scan of a folder and leads to it; a running scan is not dropped. */
function useStartScan(): (root: string) => void {
  const navigate = useNavigate();
  const start = useDiskStore((s) => s.start);
  const toast = useUiStore((s) => s.toast);
  return (root) => {
    const { phase, root: scanRoot } = useDiskStore.getState();
    if (phase === 'scanning') {
      // A second scan would drop the running one: lead to it instead, nothing is lost.
      if (root !== scanRoot) toast(tDisk.scan.alreadyRunning);
      void navigate('/disk/scan');
      return;
    }
    void start(root);
    void navigate('/disk/scan');
  };
}

/** Read-only facts for the drive cards (is TRIM on), read once per visit; Windows only. */
function useCareHealth(): CareHealth | null {
  const [health, setHealth] = useState<CareHealth | null>(null);
  useEffect(() => {
    let alive = true;
    const optimize = getPlatform().disk.optimize;
    if (!optimize.windows) return;
    optimize
      .health()
      .then((h) => alive && setHealth(h))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return health;
}

function DrivesTab({
  drives,
  failed,
  io,
  onScan: startScan,
  onTidy,
}: DriveList & { onScan: (root: string) => void; onTidy: () => void }) {
  const scanRoot = useDiskStore((s) => s.root);
  const health = useCareHealth();
  // A drive's scan is shown in its card; only a clean-up place's scan needs the line above. While
  // the drives still load, nothing flashes above the grid (unless loading failed).
  const scanOnCard = drives ? drives.some((d) => d.root === scanRoot) : !failed;

  return (
    <>
      {drives && drives.length > 0 ? <Advice drives={drives} /> : null}
      <TabHead id="disk-drives" title={tDisk.tabs.drives} help={tDisk.help.drives} />
      {scanOnCard ? null : <ScanLine />}
      {failed ? <p role="alert">{tDisk.failedDrives}</p> : null}
      {!drives && !failed ? (
        <div role="status" aria-label={tDisk.loading}>
          <Skeleton width="60%" height="1.25rem" />
        </div>
      ) : null}
      {drives && drives.length === 0 ? <EmptyState title={tDisk.empty} /> : null}
      {drives && drives.length > 0 ? (
        <ul className={styles.grid} aria-labelledby="disk-drives">
          {drives.map((d) => (
            <li key={d.root}>
              <DriveCard
                drive={d}
                io={io.find((x) => x.root === d.root)}
                onScan={() => startScan(d.root)}
                onTidy={onTidy}
                trim={trimFact(d, health)}
              />
            </li>
          ))}
        </ul>
      ) : null}
      <QuickOverview />
    </>
  );
}
