import { useCallback, useState } from 'react';
import { motionReduced } from '@/core/shell/topbarCollapse';
import { actedRecently } from './act';

/** The celebration lasts less than this (CONCEPT-KIT §6); the kit's animation is 600 ms. */
export const ARRIVAL_MS = 700;

const NONE: readonly string[] = [];

interface Seen<V> {
  key: string | undefined;
  visible: boolean;
  /** The vars last drawn while visible. */
  last: { key: string; vars: V } | undefined;
  run: { to: string; from: V; acted: readonly string[] } | null;
}

/**
 * The kit's one celebration (CONCEPT-KIT §6): when the vars change while the picture is visible and right after the
 * user's own act on one of `moduleIds` (`markAct`), the drawing gets
 * `prev` (the vars drawn before), the spot marks the one new part with `data-new`, and the kit plays its arrival once.
 * Never by time alone or from a sync (no act), never on the first drawing, never after coming back into view, never with less motion asked for; a second change
 * while one runs plays nothing (the picture jumps to the true state). Call `end` when the animation ends; a drawing
 * that marked nothing ends it at once (`settle`).
 */
export function useArrival<V>(
  vars: V | null | undefined,
  visible: boolean,
  moduleIds: readonly string[],
): {
  prev: V | undefined;
  celebrating: boolean;
  /** The modules acted on when the run started (the panorama gives `prev` to their parts only). */
  acted: readonly string[];
  end: () => void;
  /** Call with the drawn markup: a celebration that marked nothing new ends at once. */
  settle: (markup: string | undefined) => void;
} {
  const key = vars == null ? undefined : JSON.stringify(vars);
  const [seen, setSeen] = useState<Seen<V>>({
    key: undefined,
    visible: false,
    last: undefined,
    run: null,
  });
  // derived during render (no effect): the state follows the vars and the visibility
  if (seen.key !== key || seen.visible !== visible) {
    let next: Seen<V>;
    if (!visible) next = { key, visible, last: undefined, run: null };
    else if (vars == null || key === undefined) next = { ...seen, key, visible };
    else {
      const before = seen.visible ? seen.last : undefined;
      let run: Seen<V>['run'] = null;
      // one thing per act: a change while one runs jumps to the true state
      if (before && before.key !== key && !seen.run && !motionReduced() && actedRecently(moduleIds))
        run = {
          to: key,
          from: before.vars,
          acted: moduleIds.filter((id) => actedRecently([id])),
        };
      next = { key, visible, last: { key, vars }, run };
    }
    setSeen(next);
  }
  const end = useCallback(() => setSeen((s) => (s.run ? { ...s, run: null } : s)), []);
  const prev = seen.run && seen.run.to === key ? seen.run.from : undefined;
  const celebrating = prev !== undefined;
  const settle = (markup: string | undefined) => {
    if (celebrating && markup !== undefined && !markup.includes('data-new')) end();
  };
  return { prev, celebrating, end, settle, acted: prev !== undefined ? seen.run!.acted : NONE };
}
