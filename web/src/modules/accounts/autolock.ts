/**
 * Locks the vault after inactivity and when the app goes to the background. Timers are injectable
 * so the behaviour can be tested with fake time.
 */
import { getPlatform } from '@/core/platform';
import { getSettings } from '@/core/settings/settings';
import { now } from '@/core/time/now';
import { defaultSettings, settingsSchema, type AccountsSettings } from './settings';
import { isUnlocked, useSession } from './session';
import { lockVault } from './vault';

const SCOPE = 'module.accounts';
const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
const BACKGROUND_GRACE_MS = 30_000;

export const loadAccountsSettings = (): Promise<AccountsSettings> =>
  getSettings(SCOPE, settingsSchema, defaultSettings);

/** When the idle lock will fire (epoch ms) while it is armed. Read-only, for the status in the page head. */
let idleDeadline: number | undefined;
export const getAutoLockDeadline = (): number | undefined => idleDeadline;

export interface AutoLockDeps {
  settings(): Promise<AccountsSettings>;
  onBackground(cb: () => void): () => void;
  lock(): void;
}

const defaultDeps = (): AutoLockDeps => ({
  settings: loadAccountsSettings,
  onBackground: (cb) => getPlatform().lifecycle.onBackground(cb),
  lock: lockVault,
});

/**
 * Arms the locks while the vault is unlocked; disarms them when it locks. Call once at startup –
 * it reacts to the session store.
 *
 * Fail closed: unreadable settings arm the defaults instead of nothing, and one arming runs at a time
 * (an unlock and a session update in quick succession must not arm twice and leak a timer).
 * Timers do not run while the device sleeps or the tab is frozen, so the deadlines are checked again
 * whenever the app becomes visible or gets the focus back.
 */
export function startAutoLock(deps: AutoLockDeps = defaultDeps()): () => void {
  let disarm: (() => void) | undefined;
  let arming: Promise<void> | undefined;
  let stopped = false;

  const readSettings = async (): Promise<AccountsSettings> => {
    try {
      return await deps.settings();
    } catch {
      return defaultSettings;
    }
  };

  const doArm = async () => {
    const { autoLockMinutes, backgroundLock } = await readSettings();
    if (stopped || !isUnlocked() || disarm) return; // locked again meanwhile / already armed
    const idleMs = Number(autoLockMinutes) * 60_000;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let grace: ReturnType<typeof setTimeout> | undefined;
    let graceDeadline: number | undefined;
    let stopBackground = (): void => undefined;
    const idleOver = () => idleDeadline !== undefined && now() >= idleDeadline;
    const restart = (e?: Event) => {
      // The first key or click after a sleep in which the window stayed visible and focused: the
      // deadline already passed, so this activity must not extend it – nor reach the stale UI
      // (listening in the capture phase, before e.g. the copy shortcuts of an open entry).
      if (idleOver()) {
        e?.stopImmediatePropagation();
        deps.lock();
        return;
      }
      clearTimeout(idle);
      idle = setTimeout(deps.lock, idleMs);
      idleDeadline = now() + idleMs;
    };
    // Back in front: a deadline that passed while timers were frozen locks now; coming back inside
    // the grace period cancels the pending background lock.
    const onReturn = () => {
      if (document.visibilityState !== 'visible') return;
      const graceOver = graceDeadline !== undefined && now() >= graceDeadline;
      clearTimeout(grace);
      graceDeadline = undefined;
      if (graceOver || idleOver()) deps.lock();
    };
    // Set before anything is registered, so a failure halfway can still remove what is there.
    disarm = () => {
      clearTimeout(idle);
      clearTimeout(grace);
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, restart, true);
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onReturn);
      stopBackground();
      idleDeadline = undefined;
      disarm = undefined;
    };
    restart();
    for (const type of ACTIVITY_EVENTS) {
      window.addEventListener(type, restart, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onReturn);
    stopBackground = deps.onBackground(() => {
      if (backgroundLock === 'now') deps.lock();
      else {
        clearTimeout(grace);
        graceDeadline = now() + BACKGROUND_GRACE_MS;
        grace = setTimeout(() => {
          graceDeadline = undefined;
          deps.lock();
        }, BACKGROUND_GRACE_MS);
      }
    });
  };

  const arm = (): void => {
    if (arming || disarm) return;
    let failed = false;
    arming = doArm()
      .catch(() => {
        // The locks could not be set up: an open vault without them is the worse outcome.
        failed = true;
        disarm?.();
        deps.lock();
      })
      .finally(() => {
        arming = undefined;
        // locked and unlocked again while the settings were read: the new session needs its locks too
        if (!failed && !stopped && isUnlocked() && !disarm) arm();
      });
  };

  const unsubscribe = useSession.subscribe((state) => {
    if (state.session.status === 'unlocked') arm();
    else disarm?.();
  });
  if (isUnlocked()) arm();
  return () => {
    stopped = true;
    unsubscribe();
    disarm?.();
  };
}
