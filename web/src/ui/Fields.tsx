import {
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type Ref,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { t } from '@/strings';
import { humanDateHint } from '@/core/time/dates';
import { Icon } from './icons';
import styles from './Fields.module.css';

interface BaseProps {
  label: string;
  hint?: string;
  error?: string;
  /** Keep the label for screen readers only (inline "add" forms with a clear placeholder). */
  labelHidden?: boolean;
}

/** Label above, control, then hint and error sentence; wires `aria-describedby` for the control. */
function Field({
  id,
  label,
  labelHidden,
  hint,
  error,
  children,
}: BaseProps & { id: string; children: ReactNode }) {
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={labelHidden ? 'sr-only' : styles.label}>
        {label}
      </label>
      {children}
      {hint ? (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className={styles.error} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, hint?: string, error?: string) =>
  [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;

export function TextField({
  label,
  hint,
  error,
  labelHidden,
  className,
  ref,
  suffix,
  ...rest
}: BaseProps &
  InputHTMLAttributes<HTMLInputElement> & {
    ref?: Ref<HTMLInputElement>;
    /** A unit drawn at the field's end ("€"); decoration only, the label names the field. */
    suffix?: string;
  }) {
  const id = useId();
  const input = (
    <input
      id={id}
      ref={ref}
      className={[styles.control, suffix ? styles.withSuffix : '', className]
        .filter(Boolean)
        .join(' ')}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy(id, hint, error)}
      {...rest}
      placeholder={
        rest.placeholder ?? (rest.type === 'search' ? t.ui.searchPlaceholder : undefined)
      }
    />
  );
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error}>
      {suffix ? (
        <span className={styles.suffixWrap}>
          {input}
          <span className={styles.suffix} aria-hidden="true">
            {suffix}
          </span>
        </span>
      ) : (
        input
      )}
    </Field>
  );
}

/** A date input that says what the date means ("Montag, in 6 Tagen") unless a `hint` is given. */
export function DateField({
  hint,
  value,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> &
  BaseProps & { ref?: Ref<HTMLInputElement> }) {
  const text = typeof value === 'string' ? value : '';
  return (
    <TextField
      {...rest}
      type="date"
      value={value}
      hint={hint ?? (/^\d{4}-\d{2}-\d{2}$/.test(text) ? humanDateHint(text) : undefined)}
    />
  );
}

export function TextArea({
  label,
  hint,
  error,
  labelHidden,
  className,
  ...rest
}: BaseProps & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error}>
      <textarea
        id={id}
        className={[styles.control, styles.area, className].filter(Boolean).join(' ')}
        rows={3}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        {...rest}
      />
    </Field>
  );
}

/** Native select (best keyboard and mobile behaviour) with the shared look and a chevron. */
export function SelectField({
  label,
  hint,
  error,
  labelHidden,
  children,
  className,
  ...rest
}: BaseProps & SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  const id = useId();
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error}>
      <span className={styles.selectWrap}>
        <select
          id={id}
          className={[styles.control, styles.select, className].filter(Boolean).join(' ')}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, hint, error)}
          {...rest}
        >
          {children}
        </select>
        <span className={styles.chevron} aria-hidden="true">
          <Icon name="chevronDown" size={18} />
        </span>
      </span>
    </Field>
  );
}

export function Checkbox({
  label,
  labelHidden,
  description,
  tone = 'accent',
  ...rest
}: {
  label: ReactNode;
  /** Label for screen readers only (a checkbox inside a row). */
  labelHidden?: boolean;
  /** A second, quieter line under the label (what the choice does); the box then sits beside the title. */
  description?: ReactNode;
  /** `neutral`: ticked in grey, for a box in every row of a list (the page keeps its one accent, B7). */
  tone?: 'accent' | 'neutral';
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const id = useId();
  return (
    <label
      className={styles.check}
      data-detail={description ? 'true' : undefined}
      data-tone={tone === 'neutral' ? 'neutral' : undefined}
    >
      <input
        type="checkbox"
        {...(description
          ? { 'aria-labelledby': `${id}-t`, 'aria-describedby': `${id}-d` }
          : undefined)}
        {...rest}
      />
      {description ? (
        <span className={styles.checkText}>
          <span id={`${id}-t`} className={styles.checkTitle}>
            {label}
          </span>
          <span id={`${id}-d`} className={styles.checkDetail}>
            {description}
          </span>
        </span>
      ) : (
        <span className={labelHidden ? 'sr-only' : undefined}>{label}</span>
      )}
    </label>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  disabled,
  hint,
  labelHidden,
  tone = 'accent',
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  hint?: string;
  /** Label for screen readers only (the surrounding `SettingRow` shows the text). */
  labelHidden?: boolean;
  /**
   * `neutral`: on is a grey fill, not the accent. For a switch that repeats in every row of a list (UI audit
   * 2026-11, B7: eight orange switches read as the page's colour); on and off stay apart by position and fill.
   */
  tone?: 'accent' | 'neutral';
}) {
  const id = useId();
  return (
    <div className={styles.switch}>
      {labelHidden ? (
        <span id={id} className="sr-only">
          {label}
        </span>
      ) : (
        <span>
          <span id={id} className={styles.label}>
            {label}
          </span>
          {hint ? <span className={styles.hint}> · {hint}</span> : null}
        </span>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        disabled={disabled}
        className={styles.track}
        data-tone={tone === 'neutral' ? 'neutral' : undefined}
        onClick={() => onChange(!checked)}
      >
        <span className={styles.thumb} />
      </button>
    </div>
  );
}
