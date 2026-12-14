import { SensitiveValue } from '../SensitiveValue';
import styles from './HeroFigure.module.css';

/**
 * The big number of a module head: value (a number, an amount or a time, with its unit) and one context line below
 * ("a context line for every number"). QA 7 K3: in the head the label is never drawn above the value – it is only the
 * name a screen reader hears; never a sentence or a name as the value (`e2e/seed/head-figure.seed.spec.ts`).
 * `type` follows `identity.type`: `thin` = Nothing-style light numerals, `mono` = tabular mono for times.
 * `sensitive` marks a money figure: with "Werte ausblenden" on, the value is a placeholder until it is tapped
 * (`SensitiveValue`), in the head as in the widgets; the context line stays (it must not carry an amount then).
 */
/**
 * The unit after a real space, so the value reads „9 offen“, never „9offen“ (copy, screen reader, find in page); a
 * degree sign stays at the number („14°“).
 */
function Unit({ unit }: { unit: string }) {
  return (
    <>
      {unit.startsWith('°') ? null : ' '}
      <small className={styles.unit} data-part="unit">
        {unit}
      </small>
    </>
  );
}

export function HeroFigure({
  label,
  value,
  unit,
  detail,
  type = 'sans',
  sensitive = false,
  tone,
  testId,
  valueLabel,
}: {
  label?: string;
  value: string;
  unit?: string;
  detail?: string;
  type?: 'sans' | 'thin' | 'mono' | 'serif';
  sensitive?: boolean;
  /** `danger`: the amount is below zero (red only for exceeded; the minus sign says it in text). */
  tone?: 'danger';
  testId?: string;
  /** What a screen reader says instead of the value ("Höchstwert 4°, Tiefstwert −3°" for "4° / −3°"). */
  valueLabel?: string;
}) {
  return (
    <div className={styles.figure} data-type={type}>
      {label ? <span className={styles.label}>{label}</span> : null}
      <span className={styles.value} data-tone={tone} data-testid={testId} data-part="value">
        {sensitive ? (
          <SensitiveValue className={styles.mask} compact>
            {value}
            {unit ? <Unit unit={unit} /> : null}
          </SensitiveValue>
        ) : valueLabel ? (
          <>
            <span aria-hidden="true">
              {value}
              {unit ? <Unit unit={unit} /> : null}
            </span>
            <span className="sr-only">{valueLabel}</span>
          </>
        ) : (
          <>
            {value}
            {unit ? <Unit unit={unit} /> : null}
          </>
        )}
      </span>
      {detail ? <span className={styles.detail}>{detail}</span> : null}
    </div>
  );
}
