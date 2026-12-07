import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react';
import styles from './DoneTick.module.css';

/** The pop lasts `--dur-slow` (250 ms); the fallback clears it if `animationend` never comes (motion off, tab hidden). */
const POP_FALLBACK_MS = 400;

/**
 * The one "done" tick of a list row (ToDos, lists, planner, plan panels, bookmarks, overview cards, routine steps): a
 * quiet ring, tinted with the module's hue once done; drawn at 26 px, answering on 44 × 44, and with no more layout
 * footprint than the drawn ring so it never makes a compact row taller. Still a native checkbox (Space, role, name).
 * A selection box is not a tick: that stays the square `Checkbox`.
 */
export function DoneTick({
  label,
  labelVisible,
  checked,
  onChange,
  disabled,
  className,
  ...rest
}: (
  | {
      /** The accessible name, on the input as `aria-label` (no text beside the ring). */
      label: string;
      labelVisible?: false;
    }
  | {
      /** Shown beside the ring and the input's name (clicking the text ticks too); may carry masked amounts. */
      label: ReactNode;
      labelVisible: true;
    }
) & {
  checked: boolean;
  onChange: (checked: boolean, e: ChangeEvent<HTMLInputElement>) => void;
  disabled?: boolean;
  className?: string;
} & Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'checked' | 'onChange' | 'disabled' | 'className'
  >) {
  const [pop, setPop] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const slot = (
    <span
      className={labelVisible ? styles.slot : `${styles.slot} ${className ?? ''}`.trim()}
      data-pop={pop ? '' : undefined}
      onAnimationEnd={() => setPop(false)}
    >
      <input
        type="checkbox"
        className={styles.input}
        aria-label={labelVisible ? undefined : label}
        checked={checked}
        disabled={disabled}
        onChange={(e) => {
          const on = e.target.checked;
          // The feel-good moment only when the user ticks on; unticking and done-on-mount stay still.
          if (on) {
            setPop(true);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setPop(false), POP_FALLBACK_MS);
          } else setPop(false);
          onChange(on, e);
        }}
        {...rest}
      />
      <span className={styles.box} aria-hidden="true">
        <svg className={styles.glyph} viewBox="0 0 16 16" focusable="false">
          <path d="M2 8.5l4 4 8-8.5" />
        </svg>
      </span>
      <span className={styles.halo} aria-hidden="true" />
    </span>
  );
  if (!labelVisible) return slot;
  return (
    <label className={`${styles.labelled} ${className ?? ''}`.trim()}>
      {slot}
      <span className={styles.text}>{label}</span>
    </label>
  );
}
