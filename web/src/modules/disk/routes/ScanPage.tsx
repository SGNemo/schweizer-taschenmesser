import { formatBytes } from '@/core/i18n/format';
import { Link, Navigate } from 'react-router';
import { Card, HelpHint, PageHeader, Stat } from '@/ui';
import { LiveView } from '../components/LiveView';
import { ScanStatusLine, soFarOf } from '../components/ScanStatusLine';
import { ScanView } from '../components/ScanView';
import { formatCount, formatDuration } from '../format';
import { useDiskStore } from '../store';
import styles from './ScanPage.module.css';
import { tDisk } from '@/strings.disk';

/**
 * A running scan: one calm status line (Pause, Abbrechen) and the growing live picture. Only the
 * fields shown are subscribed, so the ten progress events a second from Rust do not re-render
 * the page (the store passes one on at most every second anyway).
 */
function Running() {
  const progress = useDiskStore((s) => s.progress);
  const paused = useDiskStore((s) => s.paused);
  const scanId = useDiskStore((s) => s.scanId);
  const cancel = useDiskStore((s) => s.cancel);
  const togglePause = useDiskStore((s) => s.togglePause);
  return (
    <>
      <ScanStatusLine
        state={paused ? tDisk.scan.paused : tDisk.scan.scanning}
        detail={soFarOf(progress)}
        actions={{ paused, onPause: () => void togglePause(), onCancel: () => void cancel() }}
      />
      {scanId !== null ? <LiveView scanId={scanId} /> : null}
    </>
  );
}

function Result() {
  const summary = useDiskStore((s) => s.summary)!;
  return (
    <>
      {summary.cancelled ? <p role="status">{tDisk.scan.cancelled}</p> : null}
      <Card>
        <div className={styles.stats}>
          <Stat
            label={tDisk.scan.totalUsed}
            value={formatBytes(summary.bytes)}
            testId="scan-total"
          />
          <Stat label={tDisk.scan.fileSize} value={formatBytes(summary.logicalBytes)} />
          <Stat label={tDisk.scan.files} value={formatCount(summary.files)} />
          <Stat label={tDisk.scan.folders} value={formatCount(summary.dirs)} />
        </div>
        <p className={styles.muted}>
          {tDisk.scan.duration(formatDuration(summary.elapsedMs))}{' '}
          <HelpHint text={tDisk.scan.sizeHelp} />
        </p>
        {summary.cloudBytes > 0 ? (
          <p className={styles.muted}>{tDisk.scan.cloud(formatBytes(summary.cloudBytes))}</p>
        ) : null}
        {summary.skippedLinks > 0 ? (
          <p className={styles.muted}>{tDisk.scan.links(summary.skippedLinks)}</p>
        ) : null}
      </Card>
      <ScanView summary={summary} />
      {summary.notReadTotal > 0 ? (
        <Card title={tDisk.scan.notRead}>
          <p className={styles.muted}>{tDisk.scan.notReadHint}</p>
          <ul className={styles.notRead} data-testid="not-read">
            {summary.notRead.slice(0, 50).map((n) => (
              <li key={n.path}>
                <code>{n.path}</code> – {tDisk.scan.reason[n.reason]}
              </li>
            ))}
          </ul>
          {summary.notReadTotal > 50 ? (
            <p className={styles.muted}>{tDisk.scan.notReadMore(summary.notReadTotal - 50)}</p>
          ) : null}
        </Card>
      ) : null}
    </>
  );
}

export default function ScanPage() {
  const phase = useDiskStore((s) => s.phase);
  const root = useDiskStore((s) => s.root);
  const error = useDiskStore((s) => s.error);
  if (phase === 'idle' || !root) return <Navigate to="/disk" replace />;
  return (
    <>
      <PageHeader title={tDisk.scan.title(root)}>
        <Link to="/disk" className={styles.back}>
          {tDisk.scan.back}
        </Link>
      </PageHeader>
      {phase === 'scanning' ? <Running /> : null}
      {phase === 'failed' ? <p role="alert">{tDisk.scan.failed(error ?? '')}</p> : null}
      {phase === 'done' ? <Result /> : null}
    </>
  );
}
