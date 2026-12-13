import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { startAutoBackup } from '@/core/backup/auto';
import { startRemoteBusyReport } from '@/core/remote/busy';
import { startModuleServices } from '@/core/modules/services';
import { startSync } from '@/core/sync/service';
import { startNativeSchedule } from '@/core/notifications/nativeSchedule';
import { startConnectorSync } from '@/core/connectors/service';
import { startPushSync } from '@/core/notifications/push';
import { initPlatform } from '@/core/platform';
import { startUpdateChecks } from '@/core/update/controller';
import { recordRunningBuild } from '@/core/changelog/lastBuild';
import { startNotificationScheduler } from '@/core/notifications/scheduler';
import { initCore } from '@/core/startup';
import { decideFreshStart } from '@/core/setup/detect';
import { startLocalApi } from '@/core/localapi/service';
import { startQuickCaptureDesktop } from '@/quickCapture/desktop';
import { isToolWindow } from '@/core/tools/window';
import { checkDb } from '@/core/db/health';
import { importNativePanics } from '@/core/diagnostics/nativeLog';
import { installErrorLog, recordError } from '@/core/diagnostics/errorLog';
import { initSafeMode, isSafeMode } from '@/core/safemode/safeMode';
import { FatalErrorScreen, RootErrorBoundary } from '@/layout/FatalErrorScreen';
import { RecoveryScreen } from '@/layout/RecoveryScreen';
import { initLang } from '@/core/i18n/lang';
import { db, DB_NAME } from '@/core/db/db';
import { installStorageAlerts } from '@/core/db/storageAlerts';
import { tDiag } from '@/strings.diagnostics';
import { useUiStore } from '@/stores/ui';
import { installFileDropGuard } from '@/core/shell/fileDropGuard';
import { App } from './App';
import './ui/global.css';

installErrorLog();
installFileDropGuard();
// Another tab upgraded the database, an upgrade waits for other tabs, or the disk is full: say so and what to do.
installStorageAlerts({
  database: db,
  target: window,
  notify: (alert) => {
    const s = tDiag.get().storage;
    const { toast } = useUiStore.getState();
    if (alert === 'versionchange')
      toast(s.versionChange, { label: s.reload, run: () => location.reload() });
    else toast(alert === 'blocked' ? s.blocked : s.quota);
  },
});

/** An installation from before the language choice already has its database. */
async function hasExistingData(): Promise<boolean> {
  if (typeof indexedDB === 'undefined' || !('databases' in indexedDB)) return false;
  const dbs = await indexedDB.databases();
  return dbs.some((d) => d.name === DB_NAME);
}

// The platform (browser or native shell) is chosen first: everything below asks `getPlatform()`.
// The UI language (and its texts) is ready before the first render, the recovery screen included.
void Promise.all([initPlatform(), initLang(hasExistingData)]).then(async () => {
  await initSafeMode();
  await importNativePanics(); // panics of the last native run (desktop), reported once
  const root = createRoot(document.getElementById('root')!);
  // A database that cannot be opened or read gets the recovery screen instead of a blank crash.
  const problem = await checkDb();
  if (problem) {
    recordError('database', `${problem.name}: ${problem.message}`);
    root.render(
      <StrictMode>
        <RecoveryScreen problem={problem} />
      </StrictMode>,
    );
    return;
  }
  // "Fresh installation?" is decided before the page can write anything (a first to-do would count as
  // data); a failure surfaces in `initCore` below.
  const start = decideFreshStart();
  await start.catch(() => undefined);
  root.render(
    <StrictMode>
      <RootErrorBoundary>
        <App />
      </RootErrorBoundary>
    </StrictMode>,
  );
  void initCore(start)
    .then(() => {
      // A detached tool window (`/tool/:id`) needs the database, not a second set of background services.
      if (isToolWindow()) return;
      startNotificationScheduler();
      // Safe mode: no module background work, no connectors, no local API.
      if (!isSafeMode()) {
        startModuleServices();
        startNativeSchedule();
        startConnectorSync();
        startLocalApi();
        void startQuickCaptureDesktop();
      }
      startSync();
      startPushSync();
      startUpdateChecks();
      void recordRunningBuild().catch(() => undefined);
      startAutoBackup();
      startRemoteBusyReport();
    })
    .catch(async (e: unknown) => {
      recordError('startup', e);
      const late = await checkDb();
      root.render(
        <StrictMode>
          {late ? (
            <RecoveryScreen problem={late} />
          ) : (
            <FatalErrorScreen error={e instanceof Error ? e : new Error(String(e))} />
          )}
        </StrictMode>,
      );
    });
});
