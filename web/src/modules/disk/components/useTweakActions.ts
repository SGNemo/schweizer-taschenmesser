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

/**
 * What the notice says after an undo: `null` = it was taken back, else the error code. A profile's
 * entry ("Profil zurücknehmen") says it in its own words (COPY `opt.profile.undo*`). Used by the
 * rows, the profile card, the notice and the history alike.
 */
export function undoMessage(code: string | null, profile?: CareProfile): string {
  const h = t.disk.history;
  const p = t.disk.opt.profile;
  if (code === null) return profile ? `${p.undone} ${p.undoneWindows}` : h.undoDone;
  if (code === 'changed-elsewhere') return profile ? p.undoStale : h.changedElsewhere;
  if (code === 'newer-change' && profile) return p.undoNewer;
  return h.undoFailed;
}

export interface TweakActions {
  busy: boolean;
  /**
   * Switches a setting; the notice offers "Rückgängig". `false` when another action runs. With
   * `profile` (the power plan of "Spielen"/"Akku") the journal notes the profile and the notice
   * says `opt.profile.applied`.
   */
  change: (
    tweak: TweakState,
    target: boolean | string,
    hooks?: ActionHooks,
    profile?: CareProfile,
  ) => boolean;
  /** Takes an entry back; `profile` for "Profil zurücknehmen" (its own refusal texts). */
  takeBack: (entryId: number, hooks?: ActionHooks, profile?: CareProfile) => boolean;
  resetAll: (hooks?: ActionHooks) => boolean;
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
    (entryId: number, hooks?: ActionHooks, profile?: CareProfile) =>
      run(
        () =>
          getPlatform()
            .disk.optimize.undo(entryId)
            .then(() => toast(undoMessage(null, profile)))
            .catch((e: unknown) =>
              toast(undoMessage(e instanceof Error ? e.message : '', profile)),
            ),
        hooks,
      ),
    [run, toast],
  );

  const change = useCallback(
    (tweak: TweakState, target: boolean | string, hooks?: ActionHooks, profile?: CareProfile) => {
      const x = t.disk.tweaks;
      const title = tweakTitle(tweak.id);
      return run(
        () =>
          getPlatform()
            .disk.optimize.setTweak(
              ...((profile ? [tweak.id, target, profile] : [tweak.id, target]) as [
                string,
                boolean | string,
                CareProfile?,
              ]),
            )
            .then((entryId) => {
              if (profile) {
                const p = t.disk.opt.profile;
                if (entryId === null) return toast(p.allSet);
                // No focus hook: the element it would aim at may be gone by then.
                return toast(p.applied(p[profile].name, 1), {
                  label: t.disk.history.undo,
                  run: () => takeBack(entryId, undefined, profile),
                });
              }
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

  return { busy, change, takeBack, resetAll };
}
