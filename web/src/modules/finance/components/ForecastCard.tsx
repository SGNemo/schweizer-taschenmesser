import { useState } from 'react';
import { formatMoney } from '@/core/money';
import { useSettings } from '@/core/settings/settings';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, Card, Icon, Segmented } from '@/ui';
import { useCurrency } from '../currency';
import { dailySeries, type ForecastHorizon } from '../forecast';
import { settings } from '../settings';
import { useForecast } from '../summary';
import type { FinanceData } from '../types';
import { today } from '@/core/time/dates';
import { DayBalanceChart } from './MoneyCharts';
import styles from '../routes/finance.module.css';

/**
 * "Ausblick" (finance & saving package 6): a folded block under "Was noch kommt". Open, it shows what it always did –
 * the balance line until month end / 30 / 90 days, the horizon switch and the list. No sentence of its own any more:
 * the figures live in "Noch frei" and "Was noch kommt" (one formula, `free.ts`).
 */
export function ForecastCard({ data }: { data: FinanceData }) {
  const currency = useCurrency();
  const [prefs] = useSettings('module.finance', settings.schema, settings.defaults);
  const preferred = ((prefs as { forecastHorizon?: ForecastHorizon } | undefined)
    ?.forecastHorizon ?? 'month') as ForecastHorizon;
  const [chosen, setChosen] = useState<ForecastHorizon | undefined>();
  const [open, setOpen] = useState(false);
  const horizon = chosen ?? preferred;
  const forecast = useForecast(data, currency, horizon);
  const e = t.finance.ext.forecast;
  const money = (m: number) => formatMoney(m, currency);
  const date = (d: string) => formatDay(d, 'P');
  return (
    <Card className={styles.block} data-testid="forecast-block">
      <h2 className={styles.foldTitle}>
        <Button
          variant="ghost"
          className={styles.foldButton}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          data-testid="forecast-toggle"
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          {e.title}
        </Button>
      </h2>
      {open ? (
        <div className={styles.foldBody}>
          <Segmented
            label={e.horizon}
            value={horizon}
            options={[
              { value: 'month' as const, label: e.month },
              { value: '30' as const, label: e.d30 },
              { value: '90' as const, label: e.d90 },
            ]}
            onChange={setChosen}
          />
          {forecast ? (
            forecast.events.length === 0 ? (
              <p className={styles.muted}>{e.nothing}</p>
            ) : (
              <>
                <DayBalanceChart
                  points={dailySeries(forecast, today())}
                  title={e.chartLabel}
                  testId="forecast-curve"
                />
                <ul className={styles.forecastList}>
                  {forecast.events.map((ev, i) => (
                    <li key={i}>
                      <span>{date(ev.date)}</span>
                      <span>
                        {ev.label ? `${ev.label} · ` : ''}
                        {e.sources[ev.source]}
                      </span>
                      <b className={ev.amountMinor > 0 ? styles.income : undefined}>
                        <span aria-hidden="true">{ev.amountMinor > 0 ? '+' : '−'}</span>
                        <span className="sr-only">
                          {ev.amountMinor > 0 ? t.finance.income : t.finance.expense}{' '}
                        </span>
                        {money(Math.abs(ev.amountMinor))}
                      </b>
                    </li>
                  ))}
                </ul>
              </>
            )
          ) : (
            <p role="status">…</p>
          )}
          <p className={styles.muted}>{e.note}</p>
        </div>
      ) : null}
    </Card>
  );
}
