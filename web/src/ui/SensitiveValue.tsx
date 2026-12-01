import type { ReactNode } from 'react';
import { useHideValues } from '@/core/focus/hideValues';
import { useReveal } from '@/core/focus/reveal';
import { NoReadAid } from '@/core/text/ReadableText';
import { t } from '@/strings';
import { Icon } from './icons';
import styles from './SensitiveValue.module.css';

/**
 * Wraps a money figure (or a block of them). With the device setting "Werte ausblenden" on, it shows a
 * neutral placeholder instead; one tap reveals it until the view is left. Inside a `RevealScope` (a module page, a
 * card of the overview) the tap reveals every amount of that scope (`ui/Amount`, the charts); hidden again elsewhere,
 * no timer (that would be one more stimulus). While revealed the tapped control offers a quiet "Wieder ausblenden". Screen readers get "ausgeblendet", never the number.
 * Use in a widget: `<SensitiveValue>{formatMoney(x, cur)}</SensitiveValue>`. Wrap only real data, not
 * loading or empty states.
 * `note` is shown below the placeholder only while hidden (e.g. a context line without amounts).
 * `compact` leaves the visible hint out (the eye and the dots stay, the hint is the button's name): the module head,
 * where the sentence took the title's room on the phone.
 */
export function SensitiveValue({
  children,
  note,
  compact,
  className,
}: {
  children: ReactNode;
  note?: string;
  compact?: boolean;
  className?: string;
}) {
  const hide = useHideValues();
  const { revealed, owner, reveal, rehide } = useReveal();
  if (!hide) return <>{children}</>;
  if (revealed)
    return (
      <>
        {children}
        {owner ? (
          <button
            type="button"
            className={styles.again}
            onClick={rehide}
            data-testid="sensitive-rehide"
          >
            <Icon name="eyeOff" size={16} />
            {t.widgets.valueRehide}
          </button>
        ) : null}
      </>
    );
  return (
    <>
      <button
        type="button"
        className={`${styles.mask} ${className ?? ''}`}
        onClick={reveal}
        aria-label={`${t.widgets.valueHidden}. ${t.widgets.valueReveal}`}
        title={compact ? t.widgets.valueReveal : undefined}
        data-testid="sensitive-value"
      >
        <Icon name="eyeOff" size={16} />
        <NoReadAid>
          <span aria-hidden="true">••••</span>
        </NoReadAid>
        {compact ? null : (
          <span className={styles.hint} aria-hidden="true">
            {t.widgets.valueReveal}
          </span>
        )}
      </button>
      {note ? <p className={styles.note}>{note}</p> : null}
    </>
  );
}
