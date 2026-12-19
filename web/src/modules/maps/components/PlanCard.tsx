import { tMaps } from '@/strings.maps';
import { Button } from '@/ui';
import { distanceMeters, roughSeconds } from '../logic';
import { formatTime, type Shown } from '../pageShared';
import { describeStep, type Plan } from '../routing';
import styles from '../routes/maps.module.css';
import { RouteHead, distanceText } from './TransitCard';

function stepText(step: Plan['steps'][number]): string {
  const d = describeStep(step);
  const p = tMaps.plan;
  const onto = d.name ? ` ${p.onto(d.name)}` : '';
  switch (d.kind) {
    case 'depart':
      return `${p.depart}${onto}`;
    case 'arrive':
      return p.arrive;
    case 'roundabout':
      return `${p.roundabout}${onto}`;
    case 'continue':
      return `${p.continue}${onto}`;
    default:
      return `${p.turn[d.direction ?? 'straight']}${onto}`;
  }
}

/** A calculated route: its figures, the steps, or why there is none. */
export function PlanCard({ shown, onHide }: { shown: Shown; onHide: () => void }) {
  const { route, status, plan } = shown;
  const p = tMaps.plan;
  const message =
    status === 'busy'
      ? p.busy
      : status === 'noroute'
        ? p.noRoute
        : status === 'blocked'
          ? p.blocked
          : status === 'error'
            ? p.unreachable
            : undefined;
  return (
    <section
      className={styles.card}
      data-testid="map-plan"
      aria-label={route.name}
      aria-live="polite"
    >
      {/* Until the plan is there, the rough figures (straight line, average speed), marked "ca.". */}
      <RouteHead
        route={route}
        distance={plan?.distance ?? distanceMeters(route.from, route.to)}
        seconds={plan?.duration ?? roughSeconds(route.mode, distanceMeters(route.from, route.to))}
        rough={!plan}
      />
      {message ? <p className={styles.note}>{message}</p> : null}
      {plan ? (
        <>
          <p className={styles.srOnly} data-testid="map-plan-summary">
            {p.summary(
              (() => {
                const d = distanceText(plan.distance);
                return `${d.value} ${d.unit}`;
              })(),
              formatTime(plan.duration),
            )}
          </p>
          <h3 className={styles.stepsTitle}>{p.steps}</h3>
          <ol className={styles.steps} data-testid="map-plan-steps">
            {plan.steps.map((s, i) => (
              <li key={i}>{stepText(s)}</li>
            ))}
          </ol>
          <p className={styles.note}>{p.attribution}</p>
        </>
      ) : null}
      <div className={styles.actions}>
        <Button variant="ghost" onClick={onHide}>
          {p.hide}
        </Button>
      </div>
    </section>
  );
}
