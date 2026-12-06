import { useEffect, useState } from 'react';
import { Dialog, Switch } from '@/ui';
import { planSwitches, type PlanSwitch } from '../actions';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * „Im Plan zeigen …“ (planner day room 2a, COPY G7): every routine with its switch (`planSwitches`). Each switch is one
 * undoable action through the module's own field (`onShowInPlan`); the list is read again after each change.
 */
export function RoutinesChooser({
  open,
  onClose,
  onSwitch,
}: {
  open: boolean;
  onClose: () => void;
  /** One switch, one undoable action (`showInPlan` through the page, which also ends the offer). */
  onSwitch: (things: PlanSwitch[], show: boolean) => Promise<boolean>;
}) {
  const [list, setList] = useState<PlanSwitch[] | undefined>();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    void planSwitches().then((x) => live && setList(x));
    return () => {
      live = false;
    };
  }, [open, version]);

  return (
    <Dialog open={open} onClose={onClose} title={tPlanner.routines.chooser}>
      <ul className={styles.routinesChooser} data-testid="routines-chooser">
        {(list ?? []).map((x) => (
          <li key={`${x.moduleId}:${x.entityId}`}>
            <Switch
              label={x.title}
              tone="neutral"
              checked={x.shown}
              onChange={(show) => void onSwitch([x], show).then(() => setVersion((v) => v + 1))}
            />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
