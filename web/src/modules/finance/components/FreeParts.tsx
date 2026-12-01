/**
 * Parts of "Noch frei" shared by the card "Geld" and the finance page (hand-off 06): the line under the figure, the
 * figure itself and the budget/goal rows Budgets contributes. Both surfaces render them from the one `useFree()` result.
 */
import { Link } from 'react-router';
import type { MoneyRow } from '@/core/modules/types';
import { addDaysStr, today } from '@/core/time/dates';
import { t } from '@/strings';
import { Icon, Progress, SensitiveValue } from '@/ui';
import type { FreeResult } from '../free';
import type { FreeView } from '../freeView';
import { Masked, Num, sentence, shortDate, slot, weekdayDate } from './Amounts';
import styles from '../widgets/FreeWidget.module.css';

/** The line under the figure (COPY §1), as a slotted string and its amounts. */
export function freeLine(
  free: FreeResult,
  income: string,
  money: (m: number) => string,
): { text: string; amounts: string[] } {
  const horizon = shortDate(free.horizon);
  if (free.state === 'waiting') return { text: t.finance.free.lineWaiting, amounts: [] };
  if (free.state === 'belowZero')
    return { text: t.finance.free.lineBelow(horizon, slot(0)), amounts: [money(-free.freeMinor)] };
  if (free.state === 'zero') return { text: t.finance.free.lineZero(horizon), amounts: [] };
  if (free.state === 'todayUsedUp') {
    if (free.weekMinor > 0)
      return { text: t.finance.free.lineUsedUp(slot(0)), amounts: [money(free.weekMinor)] };
    return {
      text: t.finance.free.lineUsedUpWeekEnd(weekdayDate(addDaysStr(today(), 1))),
      amounts: [],
    };
  }
  if (free.lastDay)
    return free.noIncome
      ? { text: t.finance.free.lineLastDayNoIncome(slot(0)), amounts: [money(free.freeMinor)] }
      : { text: t.finance.free.lineLastDay(income, slot(0)), amounts: [money(free.freeMinor)] };
  if (free.noIncome)
    return {
      text: t.finance.free.lineNoIncome(slot(0), free.days),
      amounts: [money(free.freeMinor)],
    };
  return {
    text: t.finance.free.lineIncome(income, shortDate(free.mainIncome!.due), slot(0), free.days),
    amounts: [money(free.freeMinor)],
  };
}

function RowBar({
  value,
  max,
  hide,
  tone,
}: {
  value: number;
  max: number;
  hide: boolean;
  tone?: 'warning';
}) {
  // A bar never tells more than the masked text beside it: an empty track while hidden (CONCEPT §8).
  return (
    <span className={styles.rowBar} aria-hidden="true">
      <Progress thin value={hide ? 0 : value} max={max} label="" tone={hide ? undefined : tone} />
    </span>
  );
}

export function MoneyRowItem({
  row,
  hide,
  money,
  bar = true,
}: {
  row: MoneyRow;
  hide: boolean;
  money: (m: number, c: string) => string;
  /** The thin bar under the row; the finance page leaves it out (its words say it, Budgets draws the bars). */
  bar?: boolean;
}) {
  if (row.kind === 'goal')
    return (
      <li>
        <Link to={row.to} className={`${styles.row} ${styles.goalRow}`}>
          <span className={styles.rowText}>
            <span className={styles.rowName}>
              <Icon name="target" size={16} />
              <span className={styles.nm}>{row.title}</span>
            </span>
            <span className={styles.rowMeta}>
              {hide ? (
                <Masked />
              ) : (
                <Num>
                  {t.finance.card.goal(
                    money(row.savedMinor, row.currency),
                    money(row.targetMinor, row.currency),
                  )}
                </Num>
              )}
            </span>
          </span>
          {bar ? <RowBar value={row.savedMinor} max={row.targetMinor} hide={hide} /> : null}
        </Link>
      </li>
    );
  const over = row.tone === 'over';
  return (
    <li>
      <Link to={row.to} className={styles.row}>
        <span className={styles.rowText}>
          <span className={styles.rowName}>
            <span className={styles.nm}>{row.title}</span>
          </span>
          <span className={styles.rowMeta}>
            <span aria-hidden="true">· </span>
            <span className="sr-only">, </span>
            {over ? (
              hide ? (
                <Masked />
              ) : (
                <span className={styles.warnText}>
                  {sentence(
                    t.finance.card.over(slot(0)),
                    [money(-row.remainingMinor, row.currency)],
                    false,
                  )}
                </span>
              )
            ) : (
              <>
                {sentence(
                  t.finance.card.left(slot(0)),
                  [money(row.remainingMinor, row.currency)],
                  hide,
                )}
                {row.tone === 'warn' && !hide ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="sr-only">, </span>
                    <span className={styles.warnText}>{t.budgets.almostUsed}</span>
                  </>
                ) : null}
              </>
            )}
          </span>
        </span>
        {bar ? (
          <RowBar
            value={Math.min(row.spentMinor, row.limitMinor)}
            max={row.limitMinor}
            hide={hide}
            tone={row.tone === 'ok' ? undefined : 'warning'}
          />
        ) : null}
      </Link>
    </li>
  );
}

/**
 * The big figure of "Noch frei" with its spoken form ("Noch frei heute: 54,43 €"). With "Werte ausblenden" the view's
 * `SensitiveValue` stands in its place: one tap reveals every amount of the page or card (and offers "Wieder ausblenden").
 */
export function FreeFigure({
  free,
  view,
  figureMinor,
  income,
  money,
}: {
  free: FreeResult;
  view: FreeView;
  figureMinor: number;
  income: string;
  money: (m: number) => string;
}) {
  const periodWord =
    view === 'today'
      ? t.finance.free.srPeriodToday
      : view === 'week'
        ? t.finance.free.srPeriodWeek
        : t.finance.free.srPeriodUntil(shortDate(free.horizon));
  return (
    <SensitiveValue>
      <p className={styles.figure} data-testid="free-figure">
        <span className="sr-only">
          {free.state === 'waiting'
            ? t.finance.free.srWaiting(money(figureMinor), income)
            : t.finance.free.srFigure(periodWord, money(figureMinor))}
        </span>
        <span aria-hidden="true">{money(figureMinor)}</span>
      </p>
    </SensitiveValue>
  );
}
