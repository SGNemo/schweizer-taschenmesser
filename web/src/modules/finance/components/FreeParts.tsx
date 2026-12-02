/**
 * Parts of "Noch frei" shared by the card "Geld" and the finance page (hand-off 06): the line under the figure, the
 * figure itself and the budget/goal rows Budgets contributes. Both surfaces render them from the one `useFree()` result.
 */
import { Link } from 'react-router';
import type { MoneyRow } from '@/core/modules/types';
import { addDaysStr } from '@/core/time/dates';
import { t } from '@/strings';
import { Icon, Progress, SensitiveValue } from '@/ui';
import type { FreeResult } from '../free';
import { freeFigure, freeOver, type FreeView } from '../freeView';
import { Masked, Num, sentence, shortDate, slot, weekdayDate } from './Amounts';
import styles from '../widgets/FreeWidget.module.css';

/** Today's date as the result holds it: the horizon is its last day, `days` counts today. */
const dayOf = (free: FreeResult): string => addDaysStr(free.horizon, -(free.days - 1));

/**
 * The line under the figure (COPY §1), as a slotted string and its amounts. It speaks of the view the switch shows
 * (QA 7 G1): "Heute ist nichts mehr frei" belongs to "Heute", never under "Woche" or "bis …". Pure: the day comes from
 * the result.
 */
export function freeLine(
  free: FreeResult,
  view: FreeView,
  income: string,
  money: (m: number) => string,
): { text: string; amounts: string[] } {
  const L = t.finance.free;
  const horizon = shortDate(free.horizon);
  // The states about the whole stretch read the same under every view.
  if (free.state === 'waiting') return { text: L.lineWaiting, amounts: [] };
  if (free.state === 'belowZero')
    return { text: L.lineBelow(horizon, slot(0)), amounts: [money(-free.freeMinor)] };
  if (free.state === 'zero') return { text: L.lineZero(horizon), amounts: [] };
  const day = dayOf(free);
  if (free.lastDay)
    return free.noIncome
      ? { text: L.lineLastDayNoIncome(slot(0)), amounts: [money(free.freeMinor)] }
      : { text: L.lineLastDay(income, slot(0)), amounts: [money(free.freeMinor)] };
  const usedUp = free.state === 'todayUsedUp';
  if (view === 'week') {
    const weekEnd = addDaysStr(day, free.weekDays - 1);
    if (free.weekMinor <= 0)
      return { text: L.lineWeekUsedUp(weekdayDate(addDaysStr(weekEnd, 1))), amounts: [] };
    return {
      text: usedUp
        ? L.lineWeekFromTomorrow(weekdayDate(weekEnd), slot(0))
        : L.lineWeek(weekdayDate(weekEnd), slot(0)),
      amounts: [money(free.dayRateMinor)],
    };
  }
  if (view === 'until')
    return {
      text: free.noIncome
        ? L.lineUntilNoIncome(free.days)
        : L.lineUntil(income, shortDate(free.mainIncome!.due), free.days),
      amounts: [],
    };
  if (usedUp) {
    if (free.weekMinor > 0)
      return { text: L.lineUsedUp(slot(0)), amounts: [money(free.weekMinor)] };
    return { text: L.lineUsedUpWeekEnd(weekdayDate(addDaysStr(day, 1))), amounts: [] };
  }
  if (free.noIncome)
    return { text: L.lineNoIncome(slot(0), free.days), amounts: [money(free.freeMinor)] };
  return {
    text: L.lineIncome(income, shortDate(free.mainIncome!.due), slot(0), free.days),
    amounts: [money(free.freeMinor)],
  };
}

/**
 * The figure as words: the amount, or "12,90 € über" where the view went past 0 (QA 7 G2) instead of a clamped
 * 0,00 €. `real` = a real overdraft (`belowZero`), the only case the figure takes the danger colour.
 */
export function figureText(
  free: FreeResult,
  view: FreeView,
  money: (m: number) => string,
): { text: string; over: boolean; real: boolean } {
  const over = freeOver(free, view);
  if (over > 0)
    return { text: t.finance.free.over(money(over)), over: true, real: free.state === 'belowZero' };
  return { text: money(freeFigure(free, view)), over: false, real: false };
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
  income,
  money,
}: {
  free: FreeResult;
  view: FreeView;
  income: string;
  money: (m: number) => string;
}) {
  const fig = figureText(free, view, money);
  const periodWord =
    view === 'today'
      ? t.finance.free.srPeriodToday
      : view === 'week'
        ? t.finance.free.srPeriodWeek
        : t.finance.free.srPeriodUntil(shortDate(free.horizon));
  return (
    <SensitiveValue>
      <p
        className={`${styles.figure} ${fig.real ? styles.figureOver : ''}`}
        data-testid="free-figure"
        data-over={fig.over ? (fig.real ? 'real' : 'calm') : undefined}
      >
        <span className="sr-only">
          {free.state === 'waiting'
            ? t.finance.free.srWaiting(fig.text, income)
            : t.finance.free.srFigure(periodWord, fig.text)}
        </span>
        <span aria-hidden="true">{fig.text}</span>
      </p>
    </SensitiveValue>
  );
}
