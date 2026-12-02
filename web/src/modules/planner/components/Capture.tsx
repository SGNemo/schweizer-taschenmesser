import { type FormEvent, type ReactNode, type Ref, useId } from 'react';
import { t } from '@/strings';
import { Button, Chip, TextField } from '@/ui';
import type { FieldKind } from '../fieldKind';
import styles from '../routes/planner.module.css';
import { KindAnnouncer, KindPreview } from './KindPreview';

/**
 * The planner's one field (planner hub R1): a thing to enter, or a sentence the planner reads („Donnerstag frei“).
 * Three example chips under it fill the field and focus it; they never submit. The page owns the text and what is
 * done with it. States: empty (the button waits), reading (the local model reads: the field is read-only), error
 * (nothing was stored: the text is still there and the field says so). Package 3: a sure kind shows K1 in the
 * examples' place.
 */
export function Capture({
  value,
  onChange,
  onSubmit,
  reading,
  error,
  focusOnOpen,
  labelHidden,
  examples: withExamples = true,
  formRef,
  onPastePlan,
  preview,
  onAsTask,
  previewAbove,
  quietSubmit = false,
  lead,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: (e: FormEvent) => void;
  /** The local model reads the sentence: the field waits. */
  reading: boolean;
  /** The entry was not stored. */
  error?: boolean;
  /** Inside a dialog: the field takes the focus when the dialog opens (`data-autofocus`). */
  focusOnOpen?: boolean;
  /** The label is said by what surrounds the field (a dialog's title). */
  labelHidden?: boolean;
  /** `false`: the field without its example chips (the phone's last row; the plus's sheet carries them). */
  examples?: boolean;
  formRef?: Ref<HTMLFormElement>;
  /**
   * „Plan einfügen“ (use case „Tag kippt“): a pasted block of lines or JSON is a plan, not one entry – the page opens
   * its preview with the text instead of squeezing it into one line. True when it took the text.
   */
  onPastePlan?: (text: string) => boolean;
  /**
   * Kinds in the field (package 3): the sure reading of the line – the preview line K1 replaces the examples (never
   * both), Enter stores it; K3 / Alt+Enter = `onAsTask`.
   */
  preview?: FieldKind;
  onAsTask?: () => void;
  /** The phone's last row: the line stands above the field, never under the keyboard. */
  previewAbove?: boolean;
  /** The desktop's head holds the filled „Einplanen“ (QA 7 HD3): „Eintragen“ stays secondary, one filled button. */
  quietSubmit?: boolean;
  /**
   * The lead chip before the input (A2, package 9): drawn by the page, given the kind K1 shows when it is no task
   * (the chip is then struck through and not applied). Backspace in the empty field removes it.
   */
  lead?: { chip: (struckFor?: string) => ReactNode; onRemove: () => void };
}) {
  const examples = Object.values(t.planner.add.examples);
  const errorId = useId();
  const kindId = useId();
  const line =
    preview && onAsTask ? <KindPreview reading={preview} onAsTask={onAsTask} id={kindId} /> : null;
  return (
    // The phone's last row draws the line above the field (CSS order) – in the DOM it stays after it, so Tab reaches
    // „Als Aufgabe eintragen“ after the field (A11Y).
    <div className={previewAbove ? styles.lineAbove : undefined}>
      <KindAnnouncer reading={preview} />
      <form
        ref={formRef}
        onSubmit={onSubmit}
        className={styles.add}
        data-keep-visible
        aria-busy={reading || undefined}
      >
        {lead
          ? lead.chip(
              preview && preview.kind !== 'steps' ? t.planner.kinds.name[preview.kind] : undefined,
            )
          : null}
        <div className={styles.grow}>
          <TextField
            label={t.planner.add.label}
            labelHidden={labelHidden}
            placeholder={t.planner.add.placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onPaste={(e) => {
              const pasted = e.clipboardData.getData('text');
              if (onPastePlan?.(pasted)) e.preventDefault();
            }}
            onKeyDown={(e) => {
              // K3 from the keyboard: the line becomes a plain ToDo.
              if (e.key === 'Enter' && e.altKey && preview && onAsTask) {
                e.preventDefault();
                onAsTask();
              }
              // The chip goes with Backspace in the empty field (A11Y „Appointment“).
              if (e.key === 'Backspace' && !value && lead) {
                e.preventDefault();
                lead.onRemove();
              }
            }}
            readOnly={reading}
            // The message stands under the whole row (S09: „Eintragen“ lines up with the input, not with a line
            // under it), so the field points to it instead of using its own error line.
            aria-invalid={error || undefined}
            aria-describedby={
              [error ? errorId : '', line ? kindId : ''].filter(Boolean).join(' ') || undefined
            }
            enterKeyHint="done"
            data-autofocus={focusOnOpen || undefined}
          />
        </div>
        {/* Filled only with text to enter: at rest the room's start is the one filled button (planner-day-look LOOK §1.1). */}
        <Button
          type="submit"
          variant={value.trim() && !quietSubmit ? 'primary' : 'secondary'}
          disabled={!value.trim() || reading}
        >
          {t.planner.add.submit}
        </Button>
      </form>
      {error ? (
        <p id={errorId} className={styles.addError} role="alert" data-testid="planner-add-error">
          {t.planner.add.error}
        </p>
      ) : null}
      {line}
      {withExamples && !line ? (
        <div className={styles.examples} role="group" aria-label={t.planner.add.examplesLead}>
          <span className={styles.examplesLead} aria-hidden="true">
            {t.planner.add.examplesLead}
          </span>
          {examples.map((example) => (
            <Chip
              key={example}
              label={example}
              onClick={() => {
                onChange(example);
                // The chip fills the field; the person reads, changes and sends it there.
                const form = typeof formRef === 'object' ? formRef?.current : undefined;
                form?.querySelector('input')?.focus({ preventScroll: true });
              }}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
