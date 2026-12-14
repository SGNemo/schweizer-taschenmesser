import { useId, useRef, useState, type ReactNode } from 'react';
import { Button, Icon, type IconName } from '@/ui';
import styles from './GuidedCard.module.css';
import { tDisk } from '@/strings.disk';

export type GuidedState = 'idle' | 'checking' | 'done';

/**
 * A measure only Windows changes (CONCEPT §5, mockup `p2-guided`): title, lead, at most three
 * numbered steps, "In Windows öffnen" (secondary – the Befund keeps the one primary action) and,
 * only with `onCheck`, "Nachsehen", which re-reads this card's own value. States: idle (the
 * steps), checking ("Nemo sieht nach …"), done (the result line); `details` in every state. The status line
 * is a polite live region that is always in the page, so the result is said once.
 */
export function GuidedCard({
  title,
  lead,
  steps,
  icon,
  onOpen,
  onCheck,
  result,
  details,
  testId,
}: {
  title: string;
  lead: string;
  /** At most three; more are not shown. */
  steps: readonly string[];
  icon: IconName;
  /** Opens the Windows page of the measure (a fixed `Tool`). */
  onOpen: () => void;
  /** Re-reads this card's value; without it there is no "Nachsehen" (an unverified read). */
  onCheck?: () => Promise<void>;
  /** The result line once read again; `null` = nothing to say. */
  result: string | null;
  /** Shown below the status line in every state (e.g. the list of entries). */
  details?: ReactNode;
  testId?: string;
}) {
  const g = tDisk.opt.guide;
  const id = useId();
  const [state, setState] = useState<GuidedState>('idle');
  const running = useRef(false);
  const check = () => {
    if (!onCheck || running.current) return;
    running.current = true;
    setState('checking');
    void onCheck()
      .catch(() => undefined)
      .finally(() => {
        running.current = false;
        setState('done');
      });
  };
  const done = state === 'done' && result !== null;
  return (
    <article
      className={styles.card}
      aria-labelledby={`${id}-title`}
      data-testid={testId}
      data-state={state}
    >
      <div className={styles.head}>
        <span className={styles.plate} aria-hidden="true">
          <Icon name={icon} size={20} />
        </span>
        <h4 id={`${id}-title`} className={styles.title}>
          {title}
        </h4>
      </div>
      <p className={styles.lead}>{lead}</p>
      {done ? null : (
        <ol className={styles.steps}>
          {steps.slice(0, 3).map((s, i) => (
            <li key={s} className={styles.step}>
              <span className={styles.stepNo} aria-hidden="true">
                {i + 1}
              </span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
      )}
      <p
        className={done ? styles.result : state === 'checking' ? styles.status : 'sr-only'}
        role="status"
      >
        {state === 'checking' ? g.checking : done ? result : ''}
      </p>
      {details ?? null}
      <div className={styles.actions}>
        <Button size="sm" aria-label={tDisk.opt.openInWindowsLabel(title)} onClick={onOpen}>
          {g.open}
          <Icon name="external" size={16} />
        </Button>
        {onCheck ? (
          <Button
            size="sm"
            aria-label={tDisk.opt.checkLabel(title)}
            disabled={state === 'checking'}
            onClick={check}
          >
            {g.check}
          </Button>
        ) : null}
      </div>
    </article>
  );
}
