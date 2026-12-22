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
import { startHomeWidgets } from '@/quickCapture/homeWidgets';
import { isToolWindow } from '@/core/tools/window';
import { checkDb } from '@/core/db/health';
import { importNativePanics } from '@/core/diagnostics/nativeLog';
import { installErrorLog, recordError } from '@/core/diagnostics/errorLog';
import { initSafeMode, isSafeMode } from '@/core/safemode/safeMode';
import { FatalErrorScreen, RootErrorBoundary } from '@/layout/FatalErrorScreen';
import { RecoveryScreen } from '@/layout/RecoveryScreen';
import { initLang } from '@/core/i18n/lang';
import { db, DB_NAME } from '@/core/db/db';
import {
  dismissStorageNotice,
  installStorageAlerts,
  showStorageNotice,
} from '@/core/db/storageAlerts';
import { StorageNotice } from '@/layout/StorageNotice';
import { watchBackFirst } from '@/core/shell/backStack';
import { installFileDropGuard } from '@/core/shell/fileDropGuard';
import { App } from './App';
import './ui/global.css';
import { preloadAiSchemas } from '@/core/ai/loadSchemas';
import { preloadSettingFields } from '@/core/settings/loadFields';

installErrorLog();
installFileDropGuard();
watchBackFirst();
// Another window upgraded the database, an upgrade waits for other windows, or the disk is full: a notice that
// stays until it is handled (in a root of its own, so it also shows while the start waits for the database).
installStorageAlerts({ database: db, target: window, notify: showStorageNotice });
const noticeHost = document.createElement('div');
document.body.append(noticeHost);
createRoot(noticeHost).render(<StorageNotice />);

// This module runs only once every file of the start has loaded: a later start of this tab that fails to load
// may reload once again (index.html).
try {
  sessionStorage.removeItem('tm-boot-retry');
} catch {
  // blocked storage: index.html never reloads then
}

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
  dismissStorageNotice('blocked'); // the open went through: nothing waits any more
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
  // The modules' assistant schemas are lazy chunks: fetch them once the first screen is up (not in a tool window).
  if (!isToolWindow()) {
    preloadAiSchemas();
    preloadSettingFields();
  }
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
        startHomeWidgets();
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
