/** Building blocks of the settings pages: one row layout for every setting, groups and the danger zone. */
import { ReadableText } from './ReadableText';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { t } from '@/strings';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { HelpHint } from './HelpHint';
import { Icon } from './icons';
import styles from './SettingsParts.module.css';

/**
 * Label and short description on the left, the control on the right (stacked on narrow containers).
 * `id` is the deep-link anchor (`<section>--<field>`). The control keeps its own accessible name
 * (`labelHidden`), so the visible label is not announced twice.
 */
export function SettingRow({
  id,
  label,
  description,
  hint,
  stacked,
  leading,
  children,
}: {
  id?: string;
  label: string;
  description?: string;
  hint?: string;
  /** Control below the text instead of beside it (wide controls such as tile pickers). */
  stacked?: boolean;
  /** Decoration before the text (an icon plate of a module or tool); rows without it are unchanged. */
  leading?: ReactNode;
  children?: ReactNode;
}) {
  const text = (
    <div className={styles.text}>
      <span className={styles.label}>
        {label}
        {hint ? <HelpHint text={hint} label={t.help.label} /> : null}
      </span>
      {description ? (
        <span className={styles.description}>
          <ReadableText text={description} />
        </span>
      ) : null}
    </div>
  );
  return (
    <div id={id} className={[styles.row, stacked ? styles.stacked : ''].join(' ')}>
      {leading ? (
        <div className={styles.lead}>
          {leading}
          {text}
        </div>
      ) : (
        text
      )}
      {children ? <div className={styles.control}>{children}</div> : null}
    </div>
  );
}

export interface PickTile<V extends string> {
  value: V;
  /** The option's name; it is the button's accessible name (the picture is hidden from assistive tech). */
  label: string;
  /** A miniature of what the choice looks like (CONCEPT P2/P9); the caller leaves it out under "Bilder: Aufgeräumt". */
  picture?: ReactNode;
  testId?: string;
}

/**
 * A setting's choices as preview tiles (CONCEPT P9 "choose, do not type"), the "Bilder" picker's shape for the other
 * pickers of the look. Same semantics as `Segmented` (a named group of buttons with `aria-pressed`, the choice applies
 * at once), so a test or a screen reader finds the same names. Without pictures the tiles are plain words. The chosen
 * tile carries a tick beside its name and an accent ring, never colour alone. Put it in a `stacked` row.
 */
export function PickTiles<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly PickTile<V>[];
  onChange: (value: V) => void;
}) {
  return (
    <div
      className={styles.pick}
      role="group"
      aria-label={label}
      data-count={options.length}
      data-pictures={options.some((o) => o.picture) ? '' : undefined}
    >
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            className={styles.pickTile}
            aria-pressed={on}
            data-testid={o.testId}
            onClick={() => onChange(o.value)}
          >
            {o.picture ? (
              <span className={styles.pickArt} aria-hidden="true">
                {o.picture}
              </span>
            ) : null}
            <span className={styles.pickLabel}>
              {on ? <Icon name="check" size={16} /> : null}
              {o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * The live result of a choice under its control ("Beispiel: 31.12.2026 · 14:30 · 1.234,56 €"): one line instead of a
 * long option text per choice. Read out when it changes.
 */
export function SettingSample({ label, children }: { label: string; children: ReactNode }) {
  return (
    <output className={styles.sample} aria-live="polite">
      <span className={styles.sampleLabel}>{label}</span> <span>{children}</span>
    </output>
  );
}

/**
 * A titled block of a settings category. `bare` skips the card for content that brings its own cards
 * (the older sync / backup / AI sections). `plain` (settings identity v3.1) sets the rows on the page with a hairline
 * above and between them instead of a card: groups are told apart by their heading and the space between them, not
 * by a stack of cards.
 */
export function SettingsGroup({
  id,
  title,
  description,
  hint,
  bare,
  plain,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  hint?: string;
  bare?: boolean;
  plain?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={styles.group} aria-labelledby={id}>
      <header className={styles.groupHead}>
        {/* The heading carries the deep-link anchor; the page highlights its section. */}
        <h2 id={id}>{title}</h2>
        {hint ? <HelpHint text={hint} label={t.help.label} /> : null}
      </header>
      {description ? <p className={styles.groupDescription}>{description}</p> : null}
      {bare ? children : <div className={plain ? styles.plain : styles.card}>{children}</div>}
    </section>
  );
}

/**
 * Destructive actions, set apart from the normal rows: a tone step under a heading with the warning icon
 * (Identity 4.0, no frame; follow-up 14 of 0b-8). The danger colour stays on the heading and the actions' buttons.
 */
export function DangerZone({
  id,
  on = 'raised',
  children,
}: {
  id?: string;
  /**
   * What it lies on: a raised card (sunken step, the default) or the page itself (raised step; inside a raised
   * settings group card outside a settings tab it falls back to sunken).
   */
  on?: 'raised' | 'page';
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section id={id} className={styles.danger} data-on={on} aria-labelledby={titleId}>
      <h3 id={titleId} className={styles.dangerTitle}>
        <Icon name="alert" size={16} />
        {t.settings.danger.title}
      </h3>
      {children}
    </section>
  );
}

/** A click this soon after the second question appears is ignored (a double click is not two yeses). */
const ARM_MS = 600;

/**
 * Confirmation for irreversible actions: the first click on `confirmLabel` only asks once more
 * ("Bist du sicher?"); the action runs on the second, separate click. That second button works
 * only after a short moment, so one hasty double click can never confirm twice. `onConfirm` runs
 * once.
 */
export function DoubleConfirmDialog({
  open,
  onClose,
  title,
  confirmLabel,
  onConfirm,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  confirmLabel: string;
  onConfirm: () => void | Promise<void>;
  children?: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setArmed(true), ARM_MS);
    return () => {
      clearTimeout(timer);
      setArmed(false);
    };
  }, [asking]);
  const close = () => {
    setAsking(false);
    onClose();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      title={title}
      footer={
        asking ? (
          <>
            <Button onClick={() => setAsking(false)} data-autofocus>
              {t.settings.danger.back}
            </Button>
            <Button
              variant="danger"
              disabled={!armed || busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                } finally {
                  setBusy(false);
                }
              }}
            >
              {confirmLabel}
            </Button>
          </>
        ) : (
          <>
            <Button onClick={close}>{t.actions.cancel}</Button>
            <Button variant="danger" onClick={() => setAsking(true)}>
              {confirmLabel}
            </Button>
          </>
        )
      }
    >
      {children}
      {asking ? (
        <div role="alert" data-testid="confirm-again">
          <p>
            <strong>{t.settings.danger.againTitle}</strong>
          </p>
          <p>{t.settings.danger.againText}</p>
        </div>
      ) : null}
    </Dialog>
  );
}
