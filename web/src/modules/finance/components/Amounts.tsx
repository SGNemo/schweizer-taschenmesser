/**
 * Sentences with amounts for the card "Geld" and its sheet. An amount inside a sentence never breaks; with
 * "Werte ausblenden" it is drawn as dots and read as "Betrag ausgeblendet" (A11Y open finding 3). The separator "·"
 * is hidden from screen readers, which hear a comma instead (open finding 10).
 */
import { Fragment, type ReactNode } from 'react';
import { dateTimeFormat } from '@/core/i18n/format';
import { getLang } from '@/core/i18n/lang';
import { parseDate } from '@/core/time/dates';
import styles from '../widgets/FreeWidget.module.css';
import { tFinance } from '@/strings.finance';

/** Placeholder for the i-th amount in a string built with `t.…`; `sentence()` swaps it for the amount. */
export const slot = (i: number): string => `⁣${i}⁣`;

export function Masked() {
  return (
    <>
      <span aria-hidden="true">••••</span>
      <span className="sr-only">{tFinance.sr.hiddenAmount}</span>
    </>
  );
}

/** The amount as text that never breaks. */
export const Num = ({ children }: { children: ReactNode }) => (
  <span className={styles.num}>{children}</span>
);

/** Renders `text` (built with `slot(i)`) with its amounts, masked while `hide` is on. */
export function sentence(text: string, amounts: readonly string[], hide: boolean): ReactNode {
  const parts = text.split(/⁣(\d+)⁣/);
  return parts.map((p, i) => {
    if (i % 2 === 1) {
      const amount = amounts[Number(p)] ?? '';
      return <Fragment key={i}>{hide ? <Masked /> : <Num>{amount}</Num>}</Fragment>;
    }
    const bits = p.split(' · ');
    return (
      <Fragment key={i}>
        {bits.map((b, j) => (
          <Fragment key={j}>
            {j > 0 ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="sr-only">, </span>
              </>
            ) : null}
            {b}
          </Fragment>
        ))}
      </Fragment>
    );
  });
}

/** Plain text of a slotted string, with "Betrag ausgeblendet" in place of masked amounts (live regions, toasts). */
export function plain(text: string, amounts: readonly string[], hide: boolean): string {
  return text.replace(/⁣(\d+)⁣/g, (_, n: string) =>
    hide ? tFinance.sr.hiddenAmount : (amounts[Number(n)] ?? ''),
  );
}

/** "1. Dez." / "1 Dec" */
export const shortDate = (d: string): string =>
  dateTimeFormat({ day: 'numeric', month: 'short' }).format(parseDate(d));
/** "Donnerstag, 19. November": the long form for names of buttons, links and groups. */
export const longDate = (d: string): string =>
  dateTimeFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(parseDate(d));
/** "Do., 19. Nov." */
export const weekdayDate = (d: string): string =>
  dateTimeFormat({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(d));
/** "Sonntag" */
export const weekdayName = (d: string): string =>
  dateTimeFormat({ weekday: 'long' }).format(parseDate(d));

/** A day of the month in a list: "15." / "15th". */
export function dayOfMonth(d: string): string {
  const n = Number(d.slice(8, 10));
  if (getLang() !== 'en') return `${n}.`;
  const tens = n % 100;
  const suffix =
    tens >= 11 && tens <= 13
      ? 'th'
      : n % 10 === 1
        ? 'st'
        : n % 10 === 2
          ? 'nd'
          : n % 10 === 3
            ? 'rd'
            : 'th';
  return `${n}${suffix}`;
}
