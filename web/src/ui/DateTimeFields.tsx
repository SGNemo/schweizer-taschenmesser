import { useEffect, useId, useRef, useState } from 'react';
import { humanDateHint, today } from '@/core/time/dates';
import { t } from '@/strings';
import { tFields } from '@/strings.fields';
import { IconButton } from './Button';
import { Icon } from './icons';
import {
  datePlaceholder,
  formatDateInput,
  formatTimeInput,
  parseDateInput,
  parseTimeInput,
} from './dateInput';
import { focusIfFirstInvalid } from './Fields';
import fieldStyles from './Fields.module.css';
import styles from './DateTimeFields.module.css';

interface Props {
  label: string;
  /** `YYYY-MM-DD` (`DayField`) or `HH:mm` (`TimeField`); empty = no value. */
  value: string;
  /** Called with the stored form once the text is a date or time, and with `''` when the field was emptied. */
  onChange: (value: string) => void;
  hint?: string;
  /** An error the form found on save (the field's own "not a date" message wins while the text is unreadable). */
  error?: string;
  required?: boolean;
  labelHidden?: boolean;
  'data-autofocus'?: boolean;
}

interface DayProps extends Props {
  /**
   * First allowed day (`YYYY-MM-DD`). An earlier day, typed or stored, is not reported and blocks the form like
   * unreadable text ("Frühestens am 01.10.2026."); the system's calendar starts there.
   */
  min?: string;
}

/** Shared body: a text field that shows `format(value)` and reports `parse(text)`. */
function ParsedField({
  label,
  value,
  onChange,
  hint,
  error: formError,
  required,
  labelHidden,
  format,
  parse,
  placeholder,
  invalid,
  inputMode,
  picker,
  check,
  ...rest
}: Props & {
  format: (value: string) => string;
  parse: (text: string) => string | undefined;
  /** A readable value that is still not allowed (a day before `min`): the message, or undefined when it is fine. */
  check?: (value: string) => string | undefined;
  placeholder: string;
  invalid: string;
  inputMode: 'numeric' | 'text';
  /** Gets the id of the field's label, to say which field a button beside it belongs to. */
  picker?: (labelId: string, reset: () => void) => React.ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  // While someone types, the field shows their text; otherwise the stored value in the region's form.
  const [draft, setDraft] = useState<string | null>(null);
  const [unread, setError] = useState(false);
  // An empty required field on submit (QA 8 F2): "Bitte ausfüllen" in the field's line, not the browser's bubble.
  // A value set from outside (a chip, a slot) takes it away, as typing does.
  const [missing, setMissing] = useState(false);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setMissing(false);
  }
  const text = draft ?? format(value);
  // Text that is no date (or time) must never be saved as the last value that happened to parse on the way
  // ("3.9.202" after "3.9.20"): while it stands, the form cannot be submitted, by Enter or by "Speichern".
  const parsedDraft = draft !== null && draft.trim() !== '' ? parse(draft) : undefined;
  const unreadable = draft !== null && draft.trim() !== '' && parsedDraft === undefined;
  // A readable value outside the allowed range (typed, or stored and then left behind by its limit) blocks too.
  const outside = check?.(draft !== null && draft.trim() !== '' ? (parsedDraft ?? '') : value);
  const problem = unreadable ? invalid : outside && (draft === null || parsedDraft) ? outside : '';
  // A stored value says so at once; typed text only once the field is left (no message mid-typing).
  const error = unread || missing || !!formError || (!!outside && draft === null);
  useEffect(() => {
    input.current?.setCustomValidity(problem);
  }, [problem]);
  const reset = () => {
    setDraft(null);
    setError(false);
  };
  const describedBy =
    [hint ? `${id}-hint` : '', error ? `${id}-err` : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={fieldStyles.field}>
      <label
        id={`${id}-label`}
        htmlFor={id}
        className={labelHidden ? 'sr-only' : fieldStyles.label}
      >
        {label}
      </label>
      <div className={styles.row}>
        <input
          {...rest}
          ref={input}
          id={id}
          className={fieldStyles.control}
          type="text"
          inputMode={inputMode}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onInvalid={(e) => {
            // Our own line says it (the empty field, or the unreadable text), never the browser's bubble.
            const el = e.currentTarget;
            if (el.validity.valueMissing) setMissing(true);
            // Typed text that is no date (or out of range) shows its line now; a stored value shows it already.
            else if (el.validity.customError) setError(draft !== null);
            else return;
            e.preventDefault();
            focusIfFirstInvalid(el);
          }}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            setError(false);
            setMissing(false);
            const parsed = parse(next);
            if (parsed && !check?.(parsed)) onChange(parsed);
            else if (next.trim() === '' && !required) onChange('');
          }}
          onBlur={() => {
            if (draft === null) return;
            const empty = draft.trim() === '';
            const parsed = parse(draft);
            if (parsed && check?.(parsed)) setError(true);
            else if (parsed || (empty && !required)) setDraft(null);
            else if (empty) {
              // A required field never stays empty behind the user's back: the last value returns.
              setDraft(null);
              setMissing(false);
            } else setError(true);
          }}
        />
        {picker?.(`${id}-label`, reset)}
      </div>
      {hint ? (
        <span id={`${id}-hint`} className={fieldStyles.hint}>
          {hint}
        </span>
      ) : null}
      {error ? (
        <span id={`${id}-err`} className={fieldStyles.error} role="alert">
          {(unread && unreadable ? invalid : problem || formError) ||
            (missing ? t.form.required : '')}
        </span>
      ) : null}
    </div>
  );
}

/** The system's calendar can be opened from a button only where the browser has `showPicker` (no dead button). */
const CAN_PICK =
  typeof HTMLInputElement !== 'undefined' && 'showPicker' in HTMLInputElement.prototype;

/**
 * A date field in the app's own format (UI audit 2026-11, B10): the text follows the format setting
 * ("31.12.2026", "12/31/2026"), not the system's locale as a native date input does. It reads what people type
 * ("3.9.", "03092026", the ISO form), and the button opens the system's calendar. The value is `YYYY-MM-DD`.
 * Without a `hint` it says what the date means ("Montag, in 6 Tagen").
 */
export function DayField({ hint, min, ...props }: DayProps) {
  const tx = tFields.use();
  const native = useRef<HTMLInputElement>(null);
  return (
    <ParsedField
      {...props}
      check={
        min
          ? (day) => (day !== '' && day < min ? tx.tooEarly(formatDateInput(min)) : undefined)
          : undefined
      }
      hint={hint ?? (props.value ? humanDateHint(props.value) : undefined)}
      format={formatDateInput}
      parse={parseDateInput}
      placeholder={datePlaceholder(tx.letters)}
      invalid={`${tx.invalidDate} ${formatDateInput(today())}`}
      inputMode="numeric"
      picker={(labelId, reset) =>
        !CAN_PICK ? null : (
          <span className={styles.picker}>
            {/* Named by what it does and described by the field's label: `getByLabel('Datum')` stays the field. */}
            <IconButton
              label={tx.pickDate}
              aria-describedby={labelId}
              onClick={() => {
                try {
                  native.current?.showPicker();
                } catch {
                  // The browser refused (no user activation, detached): the text field still takes the date.
                }
              }}
            >
              <Icon name="calendar" />
            </IconButton>
            {/* The system's calendar, opened by the button; never in the tab order, never read out. */}
            <input
              ref={native}
              className={styles.native}
              type="date"
              tabIndex={-1}
              aria-hidden="true"
              // The text field's line says what is wrong; this hidden input never shows a bubble of its own.
              onInvalid={(e) => e.preventDefault()}
              min={min}
              value={props.value}
              onChange={(e) => {
                if (!e.target.value || (min && e.target.value < min)) return;
                // The picked day replaces whatever text stood in the field, an unreadable one included.
                reset();
                props.onChange(e.target.value);
              }}
            />
          </span>
        )
      }
    />
  );
}

/** A time field in the app's own format ("14:30", "2:30 PM"); reads "9", "930", "9.30", "9:30 pm". The value is `HH:mm`. */
export function TimeField({
  example = '09:30',
  ...props
}: Props & {
  /** The time the empty field shows as its example (`HH:mm`), e.g. one after the start in an "Ende" field. */
  example?: string;
}) {
  const tx = tFields.use();
  return (
    <ParsedField
      {...props}
      format={formatTimeInput}
      parse={parseTimeInput}
      placeholder={formatTimeInput(example)}
      invalid={`${tx.invalidTime} ${formatTimeInput(example)}`}
      inputMode="text"
    />
  );
}
