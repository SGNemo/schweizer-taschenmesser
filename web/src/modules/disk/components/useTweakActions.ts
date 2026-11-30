import { useCallback, useRef, useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { CareProfile, TweakState } from '@/core/platform/optimize';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { resetMessage } from '../logic/tweaks';

/** The title of a setting (read at render time); an id without a text shows as itself. */
export const tweakTitle = (id: string): string => t.disk.tweaks.title[id] ?? id;

/** What to do when an action ends, right before the list is read again. */
export interface ActionHooks {
  settle?: () => void;
}

export interface TweakActions {
  busy: boolean;
  /** Switches a setting; the notice offers "Rückgängig". `false` when another action runs. */
  change: (tweak: TweakState, target: boolean | string, hooks?: ActionHooks) => boolean;
  takeBack: (entryId: number, hooks?: ActionHooks) => boolean;
  resetAll: (hooks?: ActionHooks) => boolean;
  /**
   * A profile's change: the power plan to `target` with the profile noted in the journal; the
   * notice says `opt.profile.applied` and offers "Rückgängig" (= "Profil zurücknehmen").
   */
  applyProfile: (
    plan: TweakState,
    target: string,
    profile: CareProfile,
    name: string,
    hooks?: ActionHooks,
  ) => boolean;
  /** "Profil zurücknehmen": the undo of the profile's entry, with the profile's own refusals. */
  undoProfile: (entryId: number, hooks?: ActionHooks) => boolean;
}

/**
 * The one way the tab changes a Windows setting – the rows and the Befund's "Ausbalanciert wählen"
 * alike: one action at a time (a second press is not taken; the controls stay enabled so they keep
 * the focus), the notice with "Rückgängig", and the list read again afterwards (`reload`).
 */
export function useTweakActions(reload: () => Promise<void>): TweakActions {
  const toast = useUiStore((s) => s.toast);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  const run = useCallback(
    (job: () => Promise<unknown>, hooks: ActionHooks = {}): boolean => {
      if (running.current) return false;
      running.current = true;
      setBusy(true);
      void job().finally(() => {
        running.current = false;
        setBusy(false);
        hooks.settle?.();
        void reload();
      });
      return true;
    },
    [reload],
  );

  const takeBack = useCallback(
    (entryId: number, hooks?: ActionHooks) =>
      run(
        () =>
          getPlatform()
            .disk.optimize.undo(entryId)
            .then(() => toast(t.disk.history.undoDone))
            .catch((e: unknown) =>
              toast(
                e instanceof Error && e.message === 'changed-elsewhere'
                  ? t.disk.history.changedElsewhere
                  : t.disk.history.undoFailed,
              ),
            ),
        hooks,
      ),
    [run, toast],
  );

  const change = useCallback(
    (tweak: TweakState, target: boolean | string, hooks?: ActionHooks) => {
      const x = t.disk.tweaks;
      const title = tweakTitle(tweak.id);
      return run(
        () =>
          getPlatform()
            .disk.optimize.setTweak(tweak.id, target)
            .then((entryId) => {
              if (entryId === null) return;
              toast(
                typeof target === 'boolean'
                  ? x.switched(title, target)
                  : x.chosen(title, tweak.options.find((o) => o.id === target)?.label ?? ''),
                { label: t.disk.history.undo, run: () => takeBack(entryId, hooks) },
              );
            })
            .catch(() => toast(x.setFailed)),
        hooks,
      );
    },
    [run, takeBack, toast],
  );

  const resetAll = useCallback(
    (hooks?: ActionHooks) =>
      run(
        () =>
          getPlatform()
            .disk.optimize.resetTweaks()
            .then((r) => toast(resetMessage(r, tweakTitle, t.disk.tweaks)))
            .catch(() => toast(t.disk.tweaks.setFailed)),
        hooks,
      ),
    [run, toast],
  );

  const undoProfile = useCallback(
    (entryId: number, hooks?: ActionHooks) => {
      const p = t.disk.opt.profile;
      return run(
        () =>
          getPlatform()
            .disk.optimize.undo(entryId)
            .then(() => toast(`${p.undone} ${p.undoneWindows}`))
            .catch((e: unknown) => {
              const code = e instanceof Error ? e.message : '';
              toast(
                code === 'changed-elsewhere'
                  ? p.undoStale
                  : code === 'newer-change'
                    ? p.undoNewer
                    : t.disk.history.undoFailed,
              );
            }),
        hooks,
      );
    },
    [run, toast],
  );

  const applyProfile = useCallback(
    (plan: TweakState, target: string, profile: CareProfile, name: string, hooks?: ActionHooks) =>
      run(
        () =>
          getPlatform()
            .disk.optimize.setTweak(plan.id, target, profile)
            .then((entryId) => {
              if (entryId === null) return;
              toast(t.disk.opt.profile.applied(name, 1), {
                label: t.disk.history.undo,
                run: () => undoProfile(entryId, hooks),
              });
            })
            .catch(() => toast(t.disk.tweaks.setFailed)),
        hooks,
      ),
    [run, undoProfile, toast],
  );

  return { busy, change, takeBack, resetAll, applyProfile, undoProfile };
}
