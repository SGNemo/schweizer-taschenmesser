import { Link } from 'react-router';
import { usePlannable } from '@/core/modules/contributions';
import { today } from '@/core/time/now';
import { fitStep, pickFitting, type LeaveState } from '../leave';
import { useTitleLabel } from './ItemTitle';
import styles from '../widgets/widgets.module.css';
import { tCalendar } from '@/strings.calendar';

/**
 * „Wartemodus“ under the next appointment: until it is time to leave, one calm line with what still fits in (an open
 * ToDo of today with an estimate that fits, else a step length); at the leave time „Jetzt losgehen“. Only ToDos are
 * offered: the waiting time is for a small task, never for money, the vault or a routine's turn.
 */
export function LeaveLine({ state, travel }: { state: LeaveState; travel: number }) {
  if (state.phase === 'go')
    return (
      <p className={styles.leaveLine} data-testid="leave-line">
        {tCalendar.leave.goLine(travel)}
      </p>
    );
  return <WaitLine free={state.minutes} />;
}

function WaitLine({ free }: { free: number }) {
  const day = today();
  const list = usePlannable({ today: day, until: day });
  const label = useTitleLabel();
  const todos = (list ?? []).filter((i) => i.moduleId === 'todos');
  const task = list ? pickFitting(todos, free) : undefined;
  const step = fitStep(free);
  return (
    <p className={styles.leaveLine} data-testid="leave-line">
      {task ? (
        <>
          {tCalendar.leave.fitsTask}{' '}
          <Link to={task.to}>
            {label(task.title)} · {tCalendar.leave.travelOption(task.durationMin!)}
          </Link>
        </>
      ) : step ? (
        tCalendar.leave.fitsStep(step)
      ) : (
        tCalendar.leave.fitsNothing
      )}
    </p>
  );
}
