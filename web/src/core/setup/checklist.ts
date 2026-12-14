import { useEffect, useState } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { applicableSteps, allSetupSteps, buildSetupCtx, detectDone } from './registry';
import { newSteps, stepProgress, type SetupState, type StepProgress } from './state';
import { useSetupState } from './hooks';
import { MIGRATE_STEP_ID, useMigrateOverview } from './migrate';
import type { SetupStepDef } from './types';

export interface ChecklistItem {
  id: string;
  title: string;
  progress: StepProgress;
  /** Added by a later release than the one the user last went through. */
  isNew: boolean;
  /** "Was fehlt noch": open points under the row (ids only; the card resolves the wording). */
  sub?: ChecklistSub[];
}

export interface ChecklistSub {
  id: string;
  done: boolean;
  /** Ticked by hand (nothing in the app can see it). */
  manual: boolean;
}

export interface Checklist {
  total: number;
  done: number;
  /** Open, skipped and new steps – what is left to do. */
  open: ChecklistItem[];
}

/** Pure: what the dashboard card shows. Steps completed elsewhere (`autoDone`) count as done. */
export function buildChecklist(
  allSteps: readonly Pick<SetupStepDef, 'id' | 'title' | 'since' | 'hint'>[],
  state: SetupState,
  autoDone: ReadonlySet<string> = new Set(),
  /** Points per step id; a step with an open point stays on the list even when it was settled. */
  subs: Readonly<Record<string, readonly ChecklistSub[]>> = {},
): Checklist {
  const steps = allSteps.filter((s) => !s.hint);
  const fresh = new Set(newSteps(steps, state).map((s) => s.id));
  const items = steps.map((s): ChecklistItem => {
    const sub = subs[s.id];
    const base = stepProgress(state, s.id, autoDone.has(s.id));
    const progress = base === 'done' && sub?.some((x) => !x.done) ? 'open' : base;
    return {
      id: s.id,
      title: s.title,
      progress,
      isNew: fresh.has(s.id),
      ...(sub && sub.length > 0 ? { sub: [...sub] } : {}),
    };
  });
  return {
    total: items.length,
    done: items.filter((i) => i.progress === 'done').length,
    open: items.filter((i) => i.progress !== 'done'),
  };
}

/**
 * What is still open, by name (QA round 8, E2: one measure – the questions count „Frage x von 5“, the steps after
 * them are named, never „x von 14“): the first `max` titles and how many more.
 */
export function openNames(
  open: readonly Pick<ChecklistItem, 'title'>[],
  max = 3,
): { names: string[]; more: number } {
  return { names: open.slice(0, max).map((i) => i.title), more: Math.max(0, open.length - max) };
}

/** Whether the dashboard card is shown at all. */
export function showChecklist(state: SetupState, list: Checklist): boolean {
  if (state.checklistHidden || state.status === 'notStarted') return false;
  return list.open.length > 0;
}

/**
 * Whether the overview's setup line shows (QA round 7, Ü3): `showChecklist`, and not once modules hold entries –
 * unless the move from another app („Umzug“, which brings entries by design) is still open.
 */
export function showChecklistLine(
  state: SetupState,
  list: Checklist,
  hasEntries: boolean,
): boolean {
  return (
    showChecklist(state, list) && (!hasEntries || list.open.some((i) => i.id === MIGRATE_STEP_ID))
  );
}

/** Live checklist; `undefined` until the applicable steps are known. */
export function useChecklist(steps: readonly SetupStepDef[] = allSetupSteps) {
  const state = useSetupState();
  const modules = useModuleStates();
  const migrate = useMigrateOverview();
  const [list, setList] = useState<Checklist | undefined>();

  useEffect(() => {
    if (!state || !modules || !migrate) return;
    let live = true;
    void (async () => {
      const ctx = { ...(await buildSetupCtx()), modules };
      const applicable = await applicableSteps(steps, ctx);
      const done = await detectDone(applicable, ctx);
      if (live)
        setList(buildChecklist(applicable, state, done, { [MIGRATE_STEP_ID]: migrate.items }));
    })();
    return () => {
      live = false;
    };
  }, [state, modules, migrate, steps]);

  return state && list ? { state, list } : undefined;
}
