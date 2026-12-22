import { dateTimeFormat } from '@/core/i18n/format';
import type { DayRow } from '@/core/weather/api';
import { conditionId } from '@/core/weather/scene';
import { tWeather } from '@/strings.weather';
import { tWeatherPage } from '@/strings.weatherPage';
import { Icon, SectionTitle } from '@/ui';
import styles from '../routes/weather.module.css';
import { localDate } from './parts';
import { weatherIcon } from '@/core/weather/icon';

/**
 * "Wochenende" directly under the next hours (QA round 7, W3): Saturday and Sunday as one line each – short weekday,
 * word, low and high, the chance of rain as text – so "regnet es am Wochenende?" is answered without scrolling. A tap
 * shows that day.
 */
export function WeekendRow({
  days,
  today,
  checked,
  onPick,
}: {
  days: readonly DayRow[];
  today: string;
  checked: string;
  onPick: (date: string) => void;
}) {
  const tx = tWeather.use();
  const tp = tWeatherPage.use();
  if (days.length === 0) return null;
  const short = dateTimeFormat({ weekday: 'short' });
  return (
    <section aria-labelledby="weather-weekend-title" data-testid="weather-weekend">
      <SectionTitle id="weather-weekend-title" className={styles.sectionTitle}>
        {tp.weekendTitle}
      </SectionTitle>
      <ul className={styles.weekend}>
        {days.map((d) => {
          const name = short.format(localDate(d.date, 12));
          return (
            <li key={d.date}>
              <button
                type="button"
                className={styles.weekendDay}
                aria-pressed={checked === d.date}
                onClick={() => onPick(d.date)}
              >
                <Icon name={weatherIcon(d.group)} size={20} />
                <span className={styles.weekendName}>
                  {d.date === today ? tp.weekendToday(name) : name}
                </span>
                <span>{tx.conditions[conditionId(d.code, d.group, { gust: d.gust })]}</span>
                <span>
                  {tx.temp(d.min)} – {tx.temp(d.max)}
                </span>
                <span className={styles.weekendRain}>{tp.weekendRain(d.rain)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
