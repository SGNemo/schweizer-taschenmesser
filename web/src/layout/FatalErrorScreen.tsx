import { t } from '@/strings';
import { Component, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getAboutInfo, versionLabel } from '@/core/about/info';
import { recordError, scrub } from '@/core/diagnostics/errorLog';
import { issueUrl, reportBug, reportFacts, type ReportFacts } from '@/core/diagnostics/report';
import { getPlatform } from '@/core/platform';
import { createTripleTap, requestSafeModeOnce } from '@/core/safemode/safeMode';
import { tDiag } from '@/strings.diagnostics';
import { Button, Card, Logo } from '@/ui';
import { isLoadError, PageLoadingCard } from './PageLoadingCard';
import styles from './RecoveryScreen.module.css';

const MAX_DETAIL_LINES = 60;

/**
 * The error with its whole stack, for „Details kopieren“: the frames keep the app's own file, line and column (no
 * origin, no query), so a report can name the code; everything else goes through `scrub` like the diagnostics.
 */
const frames = (stack: string): string[] =>
  stack
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '')
    .slice(0, MAX_DETAIL_LINES)
    .map((l) => scrub(l.replace(/(?:https?|chrome-extension|moz-extension):\/\/[^/\s)]+/g, '')));

export function errorDetails(error: Error, build: string): string {
  const head = `${error.name}: ${scrub(error.message).slice(0, 300)}`;
  const stack = frames(typeof error.stack === 'string' ? error.stack : '').join('\n');
  // Dev-Preview: where the failed database transaction was opened (`traceTransactions` in core/db/db.ts).
  const opened = (error as { txStack?: unknown }).txStack;
  const own = stack.startsWith(head) ? stack.slice(head.length).trim() : stack;
  const parts = [`${head}\nBuild: ${build}`];
  if (own) parts.push(own);
  if (typeof opened === 'string')
    parts.push(['Transaction opened:', ...frames(opened).slice(1)].join('\n'));
  return parts.join('\n\n');
}

/**
 * Last resort when the whole app fails. A triple tap on the logo (the way into safe mode on a phone
 * without a keyboard) and a visible button both restart with all modules off for one start.
 */
export function FatalErrorScreen({ error }: { error: Error }) {
  const d = tDiag.use().fatal;
  const tap = useMemo(() => createTripleTap(() => requestSafeModeOnce()), []);
  const [facts, setFacts] = useState<ReportFacts>();
  const [build, setBuild] = useState('');
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  useEffect(() => {
    // Read ahead: the report window then opens right in the click (a browser blocks a window opened later).
    void reportFacts()
      .then(setFacts)
      .catch(() => undefined);
    void getAboutInfo()
      .then((i) => setBuild(`${versionLabel(i)} ${i.platform}`))
      .catch(() => undefined);
  }, []);
  const context = `${error.name}: ${error.message}`;
  const report = () => {
    if (facts) void getPlatform().app.openUrl(issueUrl(facts, context));
    else void reportBug(context);
  };
  const copyDetails = () => {
    getPlatform()
      .clipboard.writeText(errorDetails(error, build))
      .then(
        () => setCopy('done'),
        () => setCopy('failed'),
      );
  };
  return (
    <main className={styles.page}>
      <div className={styles.panel}>
        <div className={styles.head}>
          <button
            type="button"
            className={styles.logoButton}
            onClick={tap}
            aria-hidden
            tabIndex={-1}
          >
            <Logo size={48} title={t.appName} />
          </button>
          <h1>{d.title}</h1>
        </div>
        <Card role="alert" data-testid="fatal-error">
          <p>{d.body}</p>
          <p className={styles.detail}>
            {error.name}: {scrub(error.message).slice(0, 200)}
          </p>
          <div className={styles.row}>
            <Button variant="primary" onClick={() => location.reload()}>
              {d.reload}
            </Button>
            <Button onClick={() => requestSafeModeOnce()}>{d.safeMode}</Button>
            <Button onClick={report}>{tDiag.get().report.label}</Button>
            <Button onClick={copyDetails}>
              {copy === 'done' ? d.copied : copy === 'failed' ? d.copyFailed : d.copyDetails}
            </Button>
          </div>
          {/* No clipboard (blocked, or no permission): the details stay readable for a screenshot. */}
          {copy === 'failed' && (
            <pre className={`${styles.detail} ${styles.stack}`} data-testid="fatal-details">
              {errorDetails(error, build)}
            </pre>
          )}
          <p className={styles.hint}>{d.safeHint}</p>
        </Card>
      </div>
    </main>
  );
}

export class RootErrorBoundary extends Component<{ children: ReactNode }, { error?: Error }> {
  override state: { error?: Error } = {};

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error): void {
    recordError('app', error);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    // A lazy part whose code did not arrive (stale page after an update) is no crash: the calm card with
    // „Neu laden“, as inside the app (layout/LoadErrorBoundary). Real errors keep the error screen.
    if (isLoadError(error))
      return (
        <main className={styles.page}>
          <PageLoadingCard failed text={t.pwa.staleChunk} />
        </main>
      );
    return <FatalErrorScreen error={error} />;
  }
}
