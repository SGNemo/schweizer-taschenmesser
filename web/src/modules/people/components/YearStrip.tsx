import { useMemo } from 'react';
import { Icon } from '@/ui';
import { formatDay } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import { daysUntil, nextBirthday, SOON_WINDOW } from '../logic';
import type { Birthday } from '../schema';
import { tPeople } from '@/strings.people';
import styles from './YearStrip.module.css';

/** Dots drawn in one month before the rest is counted as "+n". */
const DOTS_MAX = 5;
/** Days of "Diese Woche": today and the six after it. */
const WEEK_DAYS = 7;

/** The month key ('YYYY-MM') a person's next birthday falls in: the group the list shows them under. */
export const monthKey = (b: Birthday, day: string): string => nextBirthday(b, day).slice(0, 7);

interface Month {
  /** 'YYYY-MM' of this column in the coming twelve months. */
  key: string;
  /** Each birthday of the calendar month, soonest first: days until it. */
  days: number[];
  /** The group the column leads to: the month key of its soonest birthday (this year's or, once passed, next year's). */
  target?: string;
}

/** The twelve months from the current one on, each with the days until its birthdays. Pure, for the tests. */
export function yearMonths(
  people: readonly { readonly birthday?: Birthday }[],
  day: string,
): Month[] {
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const months: Month[] = Array.from({ length: 12 }, (_, i) => {
    const mm = ((m - 1 + i) % 12) + 1;
    const yy = y + Math.floor((m - 1 + i) / 12);
    return { key: `${yy}-${String(mm).padStart(2, '0')}`, days: [] };
  });
  const soonest = new Map<number, number>();
  for (const p of people) {
    if (!p.birthday) continue;
    const i = (p.birthday.month - m + 12) % 12;
    const d = daysUntil(p.birthday, day);
    months[i]!.days.push(d);
    if (!soonest.has(i) || d < soonest.get(i)!) {
      soonest.set(i, d);
      months[i]!.target = monthKey(p.birthday, day);
    }
  }
  for (const month of months) month.days.sort((a, b) => a - b);
  return months;
}

/**
 * The stage of the people page (CONCEPT ui-ideas-2026-12 P1): the coming twelve months as a strip, a dot per birthday
 * (filled in the module's hue within the next 30 days, quiet after that), a mark for today in the current month, and
 * two chips that say the same in words. A month with birthdays is a button that scrolls the list to its group.
 * "Bilder: Aufgeräumt" draws the count as a figure instead of the dots.
 */
export function YearStrip({
  people,
  today,
  onPick,
}: {
  people: readonly { readonly birthday?: Birthday }[];
  today: string;
  /** A month was chosen: the month key of the group to show. */
  onPick: (key: string) => void;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const months = useMemo(() => yearMonths(people, today), [people, today]);
  const all = months.flatMap((mo) => mo.days);
  const week = all.filter((d) => d < WEEK_DAYS).length;
  const soon = all.filter((d) => d <= SOON_WINDOW).length;
  const dayOfMonth = Number(today.slice(8, 10));
  const year = today.slice(0, 4);
  return (
    <section className={styles.stage} aria-label={tPeople.stage.label} data-testid="people-stage">
      <p className={styles.chips}>
        <span className={styles.chip}>
          <Icon name="cake" size={16} />
          <span>{tPeople.stage.week(week)}</span>
        </span>
        <span className={styles.chip}>
          <span className={styles.legendDot} aria-hidden="true" />
          <span>{tPeople.stage.soon(soon)}</span>
        </span>
      </p>
      <ol className={styles.strip} data-tidy={tidy ? 'true' : undefined}>
        {months.map((mo, i) => {
          const first = `${mo.key}-01`;
          const short = formatDay(first, 'MMM');
          const long = formatDay(first, 'MMMM');
          const newYear = mo.key.slice(0, 4) !== year && mo.key.endsWith('-01');
          const words = tPeople.stage.month(
            mo.key.slice(0, 4) !== year ? `${long} ${mo.key.slice(0, 4)}` : long,
            mo.days.length,
          );
          const shown = mo.days.slice(0, mo.days.length > DOTS_MAX ? DOTS_MAX - 1 : DOTS_MAX);
          const more = mo.days.length - shown.length;
          const body = (
            <>
              {newYear ? (
                <span className={styles.year} aria-hidden="true">
                  {mo.key.slice(0, 4)}
                </span>
              ) : null}
              <span className={styles.dots} aria-hidden="true">
                {tidy ? (
                  <span className={styles.count}>{mo.days.length || ''}</span>
                ) : (
                  <>
                    {more > 0 ? <span className={styles.more}>{`+${more}`}</span> : null}
                    {[...shown].reverse().map((d, j) => (
                      <span
                        key={j}
                        className={styles.dot}
                        data-soon={d <= SOON_WINDOW ? 'true' : undefined}
                        data-today={d === 0 ? 'true' : undefined}
                      />
                    ))}
                  </>
                )}
              </span>
              <span className={styles.track} aria-hidden="true">
                {i === 0 ? (
                  <span
                    className={styles.now}
                    style={{
                      ['--at' as string]: `${Math.round(((dayOfMonth - 0.5) / 31) * 100)}%`,
                    }}
                  />
                ) : null}
              </span>
              <span className={styles.label} aria-hidden="true">
                {short}
              </span>
              <span className="sr-only">{words}</span>
            </>
          );
          return (
            <li key={mo.key} className={styles.month} data-current={i === 0 ? 'true' : undefined}>
              {mo.target ? (
                <button type="button" className={styles.pick} onClick={() => onPick(mo.target!)}>
                  {body}
                </button>
              ) : (
                <span className={styles.pick}>{body}</span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
