import { runAppMigrations } from '@/core/db/appMigrations';
import { copyTodoLinksAtStart } from '@/core/entitylinks/migrate';
import { loadModuleStates } from '@/core/modules/activation';
import { runMigrations } from '@/core/modules/migrate';
import { availableManifests } from '@/core/modules/available';
import { applyDefaultsEra } from '@/core/focus/defaults';
import { holdDefaults, markFreshDefaults } from '@/core/modules/defaults';
import { markChangelogReadOnFreshInstall } from '@/core/changelog/freshInstall';
import { decideFreshStart, ensureSetupState } from '@/core/setup/detect';
import { startAutomation } from '@/core/automation/start';
import { startHistory } from '@/core/settings/history';
import { liveQuery } from 'dexie';
import { applyMainCurrency, isCurrencyCode, STORED_CURRENCY } from '@/core/money';
import { settingsRepo } from '@/core/settings/settings';
import { startAppLock } from '@/core/applock/start';
import { startScreenGuard } from '@/core/security/screen';
import { startProfileScheduler } from '@/core/settings/profiles';
import { useUiStore } from '@/stores/ui';

let stopHistory: (() => void) | undefined;
let stopCurrency: (() => void) | undefined;
let stopScheduler: (() => void) | undefined;
let stopAutomation: (() => void) | undefined;
let stopAppLock: (() => void) | undefined;
let stopScreenGuard: (() => void) | undefined;

/**
 * The main currency lives in the synced `core` settings (`currency`), so every device of a person shows and books the
 * same one; `core/money.ts` keeps a synchronous copy for formatting. Here, not in `core/settings/currency.ts`, so the
 * start path loads no extra file.
 */
function startMainCurrency(): () => void {
  const sub = liveQuery(() => settingsRepo.get('core')).subscribe({
    next: (row) => {
      const code = (row as { currency?: unknown } | undefined)?.currency;
      // No row or no choice yet: the euro, the app's currency before it could be chosen.
      applyMainCurrency(typeof code === 'string' && isCurrencyCode(code) ? code : STORED_CURRENCY);
    },
    error: () => undefined,
  });
  return () => sub.unsubscribe();
}

/**
 * One-time app start work: storage persistence and pending module migrations. `start` is the "fresh
 * installation?" answer; `main.tsx` decides it before the first render, so nothing the page writes counts.
 */
export async function initCore(
  start: Promise<boolean> | boolean = decideFreshStart(),
): Promise<void> {
  // The change history listens from the very start, so a change made while the app is still waking up counts too.
  if (!stopHistory && typeof localStorage !== 'undefined') stopHistory = startHistory();
  // The main currency (synced setting) follows into `core/money.ts` from the start, also when another device changes it.
  if (!stopCurrency && typeof indexedDB !== 'undefined') stopCurrency = startMainCurrency();
  // The app lock (device-local, off by default) arms its idle and background timers; the locked state at
  // start is already set before the first render (`core/applock/state.ts`).
  if (!stopAppLock && typeof document !== 'undefined') stopAppLock = startAppLock();
  // "Bildschirmschutz: überall" (Android) from the very start, before any data shows.
  if (!stopScreenGuard && typeof localStorage !== 'undefined') stopScreenGuard = startScreenGuard();
  // A really empty app (no setup state, no data) is a fresh installation: it gets the calm defaults. The answer is
  // noted in `_meta` when it is decided, so a first start closed or reloaded before the steps below keeps it.
  // The live module states (and with them the routes) wait until the default set is noted (QA 8, Z9); released
  // whatever happens, so a failing start still shows its error instead of an empty page.
  const releaseDefaults = holdDefaults();
  let fresh: boolean;
  try {
    fresh = await start;
    await applyDefaultsEra(fresh, (view) => useUiStore.getState().setHomeView(view));
    // The same fresh installation notes its default set of modules (device-local, never a synced row).
    await markFreshDefaults(fresh);
  } finally {
    releaseDefaults();
  }
  // ...and has read the changes of the build it starts with: "Neu" only after an update (QA 8, R3). Not awaited
  // (the changelog is its own chunk); a failure only leaves the quiet mark on.
  void markChangelogReadOnFreshInstall(fresh).catch(() => undefined);
  // Decides `dismissed` (installation with data) vs `notStarted` before any module work writes; it takes
  // the answer decided above, as the page may have written entries (a first to-do) since.
  await ensureSetupState(undefined, undefined, !fresh);
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Best effort only.
  }
  // Dev-Preview: an empty app is no longer filled by itself; the welcome card offers
  // "Mit Testdaten ansehen" next to "Einrichtung starten" (A10, round 5), so a tester sees the setup.
  const states = await loadModuleStates();
  // This device's module versions, synced so other devices know which version wrote an arriving field
  // (`deviceVersions.ts`). Before the migrations, so their writes count as the new version's; written only when a
  // version changed, a failure never blocks the start.
  try {
    // Lazy: keeps the module off the critical start path (bundle budget).
    const { recordDeviceVersions } = await import('@/core/modules/deviceVersions');
    await recordDeviceVersions(availableManifests());
  } catch (e) {
    console.warn('[device-versions] not recorded:', e instanceof Error ? e.name : 'Error');
  }
  // One module whose migration fails as a whole is logged and tried again at the next start (its version stays);
  // it never blocks the others or the start itself.
  for (const m of availableManifests()) {
    if (!states[m.id]) continue;
    try {
      await runMigrations(m);
    } catch (e) {
      console.error(`[migrate] ${m.id} failed:`, e instanceof Error ? e.name : 'Error');
    }
  }
  // Forward copies between merged/retired modules (also run after every sync pull and restore).
  await runAppMigrations();
  // The links a ToDo stores in its own field also become rows of the link table: at every start, whatever
  // sync does (a copy is stamped like its source, so it never beats a removal). Not awaited: start-up and
  // the background services do not wait for the scan.
  void copyTodoLinksAtStart();
  // Profile schedules run once the data is ready, while the app is open.
  if (!stopScheduler && typeof localStorage !== 'undefined')
    stopScheduler = startProfileScheduler();
  // Rules (off until switched on in Settings): watch writes, schedule triggers, module checks.
  if (!stopAutomation && typeof document !== 'undefined') stopAutomation = startAutomation();
}
