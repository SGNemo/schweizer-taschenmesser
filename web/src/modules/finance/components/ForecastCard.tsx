import { useState } from 'react';
import { useValuesMasked } from '@/core/focus/reveal';
import { formatMoney } from '@/core/money';
import { useSettings } from '@/core/settings/settings';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Segmented } from '@/ui';
import { useCurrency } from '../currency';
import { dailySeries, type ForecastHorizon } from '../forecast';
import { settings } from '../settings';
import { useForecast } from '../summary';
import type { FinanceData } from '../types';
import { today } from '@/core/time/dates';
import { Masked } from './Amounts';
import { FoldCard } from './FormulaBlock';
import { DayBalanceChart } from './MoneyCharts';
import styles from '../routes/finance.module.css';

/**
 * "Ausblick" (hand-off 06): a folded block under "Was noch kommt". No sentences of its own any more ("Was noch kommt"
 * says what goes out, "Noch frei" what is left); open, it holds the balance line until month end / 30 / 90 days, the
 * horizon switch and the list of what the line is made of.
 */
export function ForecastCard({ data }: { data: FinanceData }) {
  const [open, setOpen] = useState(false);
  // The body (and its reads) mounts only while open.
  return (
    <FoldCard
      title={t.finance.ext.forecast.title}
      open={open}
      onToggle={() => setOpen(!open)}
      testId="forecast"
    >
      <ForecastBody data={data} />
    </FoldCard>
  );
}

function ForecastBody({ data }: { data: FinanceData }) {
  const currency = useCurrency();
  const hide = useValuesMasked();
  const [prefs] = useSettings('module.finance', settings.schema, settings.defaults);
  const preferred = ((prefs as { forecastHorizon?: ForecastHorizon } | undefined)
    ?.forecastHorizon ?? 'month') as ForecastHorizon;
  const [chosen, setChosen] = useState<ForecastHorizon | undefined>();
  const horizon = chosen ?? preferred;
  const forecast = useForecast(data, currency, horizon);
  const e = t.finance.ext.forecast;
  const money = (m: number) => formatMoney(m, currency);
  const date = (d: string) => formatDay(d, 'P');
  return (
    <div className={styles.forecastBody}>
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
                    {hide ? (
                      <Masked />
                    ) : (
                      <>
                        {ev.amountMinor > 0 ? '+' : '−'}
                        {money(Math.abs(ev.amountMinor))}
                      </>
                    )}
                  </b>
                </li>
              ))}
            </ul>
            <p className={styles.muted}>{e.note}</p>
          </>
        )
      ) : (
        <p role="status">…</p>
      )}
    </div>
  );
}
