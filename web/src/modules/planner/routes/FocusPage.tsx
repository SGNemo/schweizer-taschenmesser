import { Navigate, useParams, useSearchParams } from 'react-router';
import { planFocusPath } from '../focus';

/**
 * The old focus screen (`/planner/focus/:item[?step=1]`), kept registered for links and rounds stored before package 1b:
 * the round runs in the day room now, at its row. `:item` is a unit id (`<key>#<k>`) – the room gets the key as `item`
 * and the part as `part`; `run` starts or shows the round there, `step` opens „Los“.
 */
export default function PlannerFocusRedirect() {
  const { item = '' } = useParams();
  const [params] = useSearchParams();
  const to = `${planFocusPath(decodeURIComponent(item))}${params.get('step') === '1' ? '&step=1' : ''}`;
  return <Navigate to={to} replace />;
}
