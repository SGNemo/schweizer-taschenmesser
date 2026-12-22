import { useState } from 'react';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { formatMoney, formatTotals } from '@/core/money';
import { addDaysStr, daysBetween, formatDay } from '@/core/time/dates';
import { useValuesMasked } from '@/core/focus/reveal';
import { relativeDays } from '@/core/i18n/format';
import { t } from '@/strings';
import { Amount, Card, Segmented, SectionTitle } from '@/ui';
import { Bars, Donut } from '@/ui/charts';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import type { Subscription } from '../schema';
import {
  byDay,
  costShares,
  mainCurrency,
  NO_CATEGORY,
  otherCurrencyCount,
  sumByCurrency,
  upcomingCharges,
  UPCOMING_DAYS,
  yearlyRanking,
  type ShareBy,
  type ShareKey,
} from '../overview';
import { DeadlinesCard, PricesCard, UnusedCard } from './ActionCards';
import styles from './OverviewView.module.css';

type Row = Subscription & { id: string };

/** Bars of the yearly ranking before the rest is one sentence (a long list of bars reads like a table). */
export const RANKING_BARS = 8;

/**
 * „Übersicht“ (round „Tiefe & Politur“): where the money goes (donut by kind or by subscription), the notice periods with „In den Plan“, what each subscription costs in a year, price changes and the
 * ones marked „Kaum genutzt“ (the last three only when there is something). Editing stays in the dialog. Charts are
 * drawn in the main currency only; other currencies are named in one line, never added in.
 */
export function OverviewView<R extends Row>({
  subs,
  day,
  onOpen,
  onPlan,
  marks,
}: {
  subs: readonly R[];
  day: string;
  onOpen: (s: R) => void;
  /** „In den Plan“ for a deadline; absent while the planner is off. */
  onPlan?: (s: R, deadline: string) => void;
  /** The plan marks of the subscriptions (`usePlanMarks`): a planned deadline shows its mark instead of a button. */
  marks?: ReadonlyMap<string, PlanMarkState>;
}) {
  const v = t.subscriptions.ext.overview;
  const mask = useAmountMask();
  const currency = mainCurrency(subs, day);
  const money = (c: number) => formatMoney(c, currency);
  const ranking = currency ? yearlyRanking(subs, day, currency) : [];
  const shown = ranking.slice(0, RANKING_BARS);
  const rest = ranking.slice(RANKING_BARS);

  return (
    <div className={styles.grid} data-testid="subscriptions-overview">
      <SharesCard subs={subs} day={day} withSwitch />
      <DeadlinesCard subs={subs} day={day} onOpen={onOpen} onPlan={onPlan} marks={marks} />

      <Card title={v.yearTitle} className={styles.card}>
        <Bars
          title={v.yearTitle}
          data={shown.map((r) => ({ id: r.sub.id, label: r.sub.name, value: r.yearly }))}
          format={money}
          sensitive
          emptyText={v.nothingRunning}
          data-testid="subscriptions-year"
        />
        {rest.length > 0 ? (
          <p className={styles.note}>
            {mask(v.moreInYear(rest.length, money(rest.reduce((sum, r) => sum + r.yearly, 0))))}
          </p>
        ) : null}
      </Card>
      <PricesCard subs={subs} day={day} onOpen={onOpen} />
      <UnusedCard subs={subs} day={day} onOpen={onOpen} />
    </div>
  );
}

/** Height of the strip's drawing (viewBox units); the width is one slot per day. */
const STAGE_H = 40;
const SLOT = 10;

/**
 * „Nächste 30 Tage“ as the list's stage (CONCEPT ui-ideas-2026-12 A1, P1/P6): one bar per day with a charge on a
 * 30-day strip from today, its height the day's amount (square-root scaled, so a yearly 69 € does not flatten every
 * 9,99 €), under it today and the strip's last day, above it the count and the sum. The picture replaces the text
 * timeline; „Bilder: Aufgeräumt“ (`tidy`) shows that timeline instead. Screen readers get the timeline as a list in
 * both cases. „Werte ausblenden“ draws every bar at one height (only the days stay readable) and masks the sum.
 * Rows of the strip are not buttons: the list right under it opens each subscription.
 */
export function UpcomingStage<R extends Row>({
  subs,
  day,
  tidy,
  onOpen,
}: {
  subs: readonly R[];
  day: string;
  tidy: boolean;
  onOpen: (s: R) => void;
}) {
  const v = t.subscriptions.ext.overview;
  const hide = useValuesMasked();
  const charges = upcomingCharges(subs, day);
  const groups = byDay(charges);
  const byId = new Map(subs.map((s) => [s.id, s]));
  const dayLabel = (date: string) => {
    const d = daysBetween(day, date);
    return d <= 1 ? capitalize(relativeDays(d)) : formatDay(date, 'EEE, d. MMM');
  };
  const sum = (
    <p className={styles.sum}>
      {tidy ? v.upcomingSum(charges.length) : v.upcomingCount(charges.length)}{' '}
      <b data-testid="upcoming-sum">
        <Amount>{formatTotals(sumByCurrency(charges))}</Amount>
      </b>
    </p>
  );
  if (charges.length === 0)
    return (
      <section
        className={styles.stage}
        aria-label={v.upcomingTitle}
        data-testid="subscriptions-upcoming"
      >
        <p className={styles.note}>{v.upcomingEmpty}</p>
      </section>
    );

  // The text timeline: the picture's fallback under „Aufgeräumt“, a screen reader's reading of the strip otherwise.
  const timeline = (
    <ol className={tidy ? styles.days : 'sr-only'}>
      {groups.map((g) => (
        <li key={g.date} className={tidy ? styles.day : undefined}>
          <span className={styles.date}>{dayLabel(g.date)}</span>
          <ul className={styles.charges}>
            {g.items.map((c) => {
              const s = byId.get(c.id);
              return (
                <li key={`${c.id}-${c.date}`}>
                  {tidy ? (
                    <button type="button" className={styles.charge} onClick={() => s && onOpen(s)}>
                      <span className={styles.name}>{c.name}</span>
                      <Amount className={styles.amount}>
                        {formatMoney(c.amountMinor, c.currency)}
                      </Amount>
                    </button>
                  ) : (
                    <>
                      {c.name} <Amount>{formatMoney(c.amountMinor, c.currency)}</Amount>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ol>
  );

  // One bar per day; the sum of its charges sets the height (all currencies together: only the shape counts here,
  // the figures stand in the sum line and the list).
  const totalsPerDay = groups.map((g) => ({
    offset: daysBetween(day, g.date),
    value: Math.sqrt(g.items.reduce((n, c) => n + c.amountMinor, 0)),
  }));
  const max = Math.max(...totalsPerDay.map((d) => d.value), 1);
  const last = addDaysStr(day, UPCOMING_DAYS - 1);
  return (
    <section
      className={styles.stage}
      aria-label={v.upcomingTitle}
      data-testid="subscriptions-upcoming"
    >
      <SectionTitle>{v.upcomingTitle}</SectionTitle>
      {sum}
      {tidy ? null : (
        <div className={styles.strip} aria-hidden="true">
          <svg
            className={styles.stripSvg}
            viewBox={`0 0 ${UPCOMING_DAYS * SLOT} ${STAGE_H}`}
            preserveAspectRatio="none"
            focusable="false"
          >
            {totalsPerDay.map((d) => {
              const h = hide ? STAGE_H * 0.6 : Math.max(STAGE_H * 0.15, (d.value / max) * STAGE_H);
              return (
                <rect
                  key={d.offset}
                  className={styles.stripBar}
                  x={d.offset * SLOT + 2}
                  y={STAGE_H - h}
                  width={SLOT - 4}
                  height={h}
                />
              );
            })}
          </svg>
          <span className={styles.stripAxis}>
            <span>{capitalize(relativeDays(0))}</span>
            <span>{formatDay(last, 'd. MMM')}</span>
          </span>
        </div>
      )}
      {timeline}
    </section>
  );
}

/**
 * „Wofür du zahlst“ beside the list on a wide page (CONCEPT A1, P7): the donut by kind, without the switch (that and
 * the split by subscription stay in „Übersicht“).
 */
export function SharesCard<R extends Row>({
  subs,
  day,
  withSwitch = false,
}: {
  subs: readonly R[];
  day: string;
  withSwitch?: boolean;
}) {
  const v = t.subscriptions.ext.overview;
  const [chosen, setBy] = useState<ShareBy>('category');
  const by: ShareBy = withSwitch ? chosen : 'category';
  const currency = mainCurrency(subs, day);
  const money = (c: number) => formatMoney(c, currency);
  const others = currency ? otherCurrencyCount(subs, day, currency) : 0;
  const shares = currency ? costShares(subs, day, by, currency) : [];
  const label = (id: string, raw: string) =>
    by === 'provider'
      ? raw
      : id === NO_CATEGORY
        ? v.noCategory
        : t.subscriptions.ext.category[id as Exclude<ShareKey, typeof NO_CATEGORY>];
  return (
    <Card title={v.sharesTitle} className={styles.card}>
      {withSwitch ? (
        <Segmented
          label={v.byLabel}
          value={by}
          options={[
            { value: 'category', label: v.byCategory },
            { value: 'provider', label: v.byProvider },
          ]}
          onChange={setBy}
        />
      ) : null}
      <Donut
        title={by === 'category' ? v.sharesByCategory : v.sharesByProvider}
        data={shares.map((s) => ({ id: s.id, label: label(s.id, s.label), value: s.value }))}
        centreLabel={v.perMonth}
        format={money}
        sensitive
        emptyText={v.nothingRunning}
        data-testid="subscriptions-donut"
      />
      {others > 0 ? <p className={styles.note}>{v.otherCurrencies(others)}</p> : null}
    </Card>
  );
}

const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
