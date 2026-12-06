import { Link } from 'react-router';
import { Icon, Progress, type IconName } from '@/ui';
import { moodOf, type DeviceLine } from '../lines';
import styles from './Board.module.css';

/** The badge's icon: a check for a good state, the alert for "needs a look", else the line's own icon. */
export const badgeIcon = (line: DeviceLine): IconName => {
  const mood = moodOf(line);
  return mood === 'fine' ? 'ok' : mood === 'look' ? 'alert' : line.icon;
};

/**
 * One status line of the page "Gerätestatus" as a row of a group card: a round state badge, the name, the state word,
 * the context and – where the line carries a number – a thin bar. The whole row is one link to the settings. The
 * settings start page keeps its own `StatusLineLink`; this one only lives here.
 *
 * The three text parts are the first three `span`s of the link (name, state, context), in that order.
 */
export function StatusCardLine({ line }: { line: DeviceLine }) {
  const mood = moodOf(line);
  const icon = badgeIcon(line);
  return (
    <Link
      to={line.to}
      className={styles.line}
      data-testid={line.testId}
      data-attention={line.attention}
      data-mood={mood}
    >
      <div className={styles.badge} data-mood={mood} aria-hidden="true">
        <Icon name={icon} size={18} />
      </div>
      <div className={styles.text}>
        <span className={styles.name}>
          {/* The badge already shows the line's icon for a fact or a missing thing; else the name carries it. */}
          {icon === line.icon ? null : <Icon name={line.icon} size={16} />}
          {line.title}
        </span>
        <span className={styles.status}>{line.status}</span>
        <span className={styles.context}>{line.context}</span>
        {line.meter ? (
          // The row's words already say the value: the bar stays out of the link's accessible name (no double read).
          <div className={styles.meter} aria-hidden="true">
            <Progress
              thin
              minFill={0.02}
              value={line.meter.value}
              max={line.meter.max}
              tone={line.meter.tone}
              label={line.meter.label}
              valueText={line.meter.text}
            />
          </div>
        ) : null}
      </div>
    </Link>
  );
}
