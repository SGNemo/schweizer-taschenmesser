import { useCallback, useEffect, useRef, useState } from 'react';
import { tryProfile, type TryResult } from '../engine';
import type { Profile } from '../schema';

/** One side of a try-out: waiting for its turn, writing, the answer with its figures, or why there is none. */
export type TrySide =
  | { state: 'waiting' }
  | { state: 'writing'; text: string }
  | { state: 'done'; text: string; ms: number; tokens: number }
  | { state: 'failed'; error: string; detail?: string; model?: string }
  | { state: 'stopped'; text: string };

export interface TryOut {
  profile?: TrySide;
  base?: TrySide;
  running: boolean;
  /** The profile answers first, then (with `compare`) the base model: one model in memory, the same file. */
  run(profile: Profile, question: string, compare: boolean): Promise<void>;
  /** Stops both sides. */
  cancel(): void;
  /** Stops a run and clears both sides (another profile opened). */
  reset(): void;
}

/**
 * The playground's try-out. Lives in the page (not the pane), so an answer keeps writing and stays when the narrow
 * screen switches to „Einstellen“ and back.
 */
export function useTryOut(): TryOut {
  const [profile, setProfile] = useState<TrySide>();
  const [base, setBase] = useState<TrySide>();
  const [running, setRunning] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const run = useCallback(async (draft: Profile, question: string, compare: boolean) => {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setRunning(true);
    setProfile({ state: 'writing', text: '' });
    setBase(compare ? { state: 'waiting' } : undefined);

    const side = async (which: 'profile' | 'base', setSide: (s: TrySide) => void) => {
      // A run that was reset (another profile opened) writes nothing any more.
      const set = (s: TrySide) => {
        if (abort.current === controller) setSide(s);
      };
      let text = '';
      set({ state: 'writing', text });
      const start = performance.now();
      const result: TryResult = await tryProfile(draft, question, which, {
        signal: controller.signal,
        onToken: (piece) => {
          text += piece;
          set({ state: 'writing', text });
        },
      });
      if (result.ok) {
        set({
          state: 'done',
          text: result.text,
          ms: performance.now() - start,
          tokens: result.tokensOut,
        });
        return true;
      }
      if (result.error === 'aborted') {
        set({ state: 'stopped', text });
        return false;
      }
      set({
        state: 'failed',
        error: result.error,
        ...(result.detail ? { detail: result.detail } : {}),
        ...(result.model ? { model: result.model } : {}),
      });
      return false;
    };

    try {
      const ok = await side('profile', setProfile);
      if (compare) {
        if (ok && !controller.signal.aborted) await side('base', setBase);
        // „Abbrechen“ stops both: the waiting side never starts. After a failure it is not asked at all.
        else if (abort.current === controller)
          setBase(controller.signal.aborted ? { state: 'stopped', text: '' } : undefined);
      }
    } finally {
      if (abort.current === controller) {
        abort.current = null;
        setRunning(false);
      }
    }
  }, []);

  const cancel = useCallback(() => abort.current?.abort(), []);
  const reset = useCallback(() => {
    abort.current?.abort();
    abort.current = null;
    setRunning(false);
    setProfile(undefined);
    setBase(undefined);
  }, []);

  return { profile, base, running, run, cancel, reset };
}
