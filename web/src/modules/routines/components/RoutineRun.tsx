import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useUiStore } from '@/stores/ui';
import { Button, Dialog, DoneTick, FormActions, LeadPlate, StepDots, type IconName } from '@/ui';
import { markDone } from '../actions';
import {
  allStepsDone,
  doneSteps,
  stepsOf,
  toggleStepPatch,
  whoseTurn,
  type StoredRoutine,
} from '../logic';
import type { Daypart } from '../schema';
import { routineRepo } from '../repo';
import styles from './RoutineRun.module.css';
import { tRoutines } from '@/strings.routines';

/**
 * „Los“: the steps of one routine, ticked one by one. A tick is stored at once (closing keeps it, another device
 * sees it); the last tick is „Erledigt“ for the whole routine, with „Rückgängig“ in the toast. Nothing counts days
 * or runs: the line says only how many steps of this turn are ticked. On top (R1) the plate says whose turn it is (or
 * the time of day) and the step dots show the turn at a glance; under "Bilder: Aufgeräumt" the line alone says it.
 */
export function RoutineRun({
  id,
  onClose,
  onEdit,
}: {
  /** The routine to go through; null = closed. */
  id: string | null;
  onClose: () => void;
  onEdit: (r: StoredRoutine) => void;
}) {
  const routine = useLiveQuery(async () => (id ? routineRepo.get(id) : undefined), [id]);
  const r = routine && routine.id === id && !routine.deletedAt ? routine : undefined;
  return (
    <Dialog open={id !== null && !!r} onClose={onClose} title={r?.name ?? ''}>
      {/* A new turn (ticked elsewhere meanwhile) starts with a fresh list: nothing shown carries over. */}
      {r ? <Steps key={`${r.id}:${r.dueDate}`} r={r} onClose={onClose} onEdit={onEdit} /> : null}
    </Dialog>
  );
}

/** The picture of a time of day (P2: it says when, never decoration), on the cards and in the steps; none = any time. */
export const DAYPART_ICONS: Record<Daypart | 'any', IconName> = {
  morning: 'sunrise',
  midday: 'sun',
  evening: 'moon',
  any: 'clock',
};

function Steps({
  r,
  onClose,
  onEdit,
}: {
  r: StoredRoutine;
  onClose: () => void;
  onEdit: (r: StoredRoutine) => void;
}) {
  const steps = stepsOf(r);
  const stored = doneSteps(r);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const who = whoseTurn(r);
  // A tick shows at once, before the stored row comes back; an entry the stored row agrees with is dropped.
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const pending = Object.entries(shown).filter(([id, on]) => stored.has(id) !== on);
  if (pending.length !== Object.keys(shown).length) setShown(Object.fromEntries(pending));
  const done = new Set(stored);
  for (const [id, on] of pending) {
    if (on) done.add(id);
    else done.delete(id);
  }

  async function toggle(stepId: string, checked: boolean) {
    setShown((s) => ({ ...s, [stepId]: checked }));
    // Done elsewhere in the meantime (widget, plan, another device): this list belongs to a turn that is over.
    const live = await routineRepo.get(r.id);
    if (!live || live.dueDate !== r.dueDate) return;
    const patch = toggleStepPatch(
      { ...r, progress: { day: r.dueDate, done: [...done] } },
      stepId,
      checked,
    );
    await routineRepo.update(r.id, patch);
    const next = { ...r, ...patch };
    // `done` already holds the ticks shown so far, so quick ticks in a row are not lost.
    if (checked && allStepsDone(next)) {
      onClose();
      await markDone(next);
    }
  }

  async function finish() {
    onClose();
    await markDone(r);
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.top}>
        {who ? (
          <LeadPlate name={who} label={tRoutines.turnOf(who)} />
        ) : (
          <LeadPlate icon={DAYPART_ICONS[r.daypart ?? 'any']} />
        )}
        <div className={styles.state}>
          {/* The dots repeat the line below in shapes: the line is what a screen reader hears. */}
          {tidy ? null : (
            <span aria-hidden="true">
              <StepDots steps={steps.map((s) => (done.has(s.id) ? 'done' : 'open'))} />
            </span>
          )}
          <p className={styles.progress} role="status" data-testid="routine-run-progress">
            {tRoutines.run.progress(done.size, steps.length)}
          </p>
        </div>
      </div>
      <fieldset className={styles.steps}>
        <legend className="sr-only">{tRoutines.run.steps}</legend>
        {steps.map((s, i) => (
          <DoneTick
            key={s.id}
            labelVisible
            label={s.text}
            checked={done.has(s.id)}
            // The first open step has the focus: Space ticks it, Tab goes on.
            data-autofocus={
              !done.has(s.id) && steps.findIndex((x) => !done.has(x.id)) === i ? true : undefined
            }
            onChange={(checked) => void toggle(s.id, checked)}
          />
        ))}
      </fieldset>
      <FormActions
        start={
          <Button variant="ghost" onClick={() => onEdit(r)}>
            {tRoutines.run.edit}
          </Button>
        }
      >
        <Button onClick={onClose}>{tRoutines.run.later}</Button>
        <Button variant="primary" onClick={() => void finish()}>
          {tRoutines.run.allDone}
        </Button>
      </FormActions>
    </div>
  );
}
