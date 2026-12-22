import type { CalendarItem } from '@/core/modules/types';
import { formatDay, isoWeekday, today } from '@/core/time/dates';
import { weekdayShort } from '@/core/recurrence/describe';
import { useWeekStart } from '@/core/settings/core';
import { t } from '@/strings';
import { Button, EmptyState, useMediaQuery } from '@/ui';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { personName, usePeople } from '@/core/people/people';
import type { Slot } from '../dragMath';
import type { HolidayId } from '../holidays';
import { dailyRepeats, groupByDate, monthWeeks, repeatKey, weekNumberOf } from '../views';
import { ItemRow, kindLabel } from './ItemRow';
import { ItemTitle, useTitleLabel } from './ItemTitle';
import { KindMark } from './KindMark';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { TimeGrid } from './TimeGrid';
import { useCalendars } from './CalendarsBar';
import { MONTH_CHIPS_REM, useCalendarPhone } from './phone';
import { categoryColor } from '@/ui';
import styles from '../routes/calendar.module.css';
import { tCalendar } from '@/strings.calendar';

interface ViewProps {
  date: string;
  items: CalendarItem[];
  onPickDay: (date: string) => void;
  onOpenItem: (item: CalendarItem) => void;
  /** Public holidays of the shown range (empty when the setting is off). */
  holidays?: Map<string, HolidayId>;
  /** Hour-grid editing (wide screens): move / stretch an event, draw a new slot. */
  onMoveItem?: (item: CalendarItem, slot: Slot) => void;
  onCreateSlot?: (date: string, startTime: string, endTime: string) => void;
  /** The entries are still being read: an empty day does not claim yet that nothing is planned. */
  loading?: boolean;
}

/**
 * From this page width week and day switch from plain lists to the hour grid (C19: the page container decides, not the
 * window – with the sidebar open a 1400 px window has about 68 rem of page). The window query is the fallback before
 * the page is measured (jsdom, first paint).
 */
const TIME_GRID_REM = 66;
const TIME_GRID_QUERY = '(min-width: 1400px)';
/**
 * From this page width (and a window of at least 700 px) a month cell names its entries as lines; below, a cell shows
 * marks and a count, and a title only where it fits in full (`@container page` in the CSS only sizes the cells).
 * Only on a mouse-only screen: a 24 px line is too small for a finger (44 px), so a tablet or a touch desktop (mouse
 * first, touch screen besides: `any-pointer: coarse`, as in design-rules) gets the phone's marks whatever its width
 * (decision of #746, docs/decisions/ui-shell-identity-40-plan.md). `MONTH_CHIPS_REM` (40) lives in `./phone`: below it
 * the phone layout applies (QA 8 K1).
 */
const MONTH_LINES_QUERY = '(min-width: 700px) and (pointer: fine) and (not (any-pointer: coarse))';

function useTimeGrid(): boolean {
  const viewport = useMediaQuery(TIME_GRID_QUERY);
  return usePageWidthAtLeast(TIME_GRID_REM) ?? viewport;
}

/**
 * Lines per month cell (S03, UI round 6): three up to a 1080 px window, then "+n weitere"; taller windows have taller
 * cells and room for more – lines are shorter than the former pills, so 1300 px holds six.
 */
function useLineLimit(): number {
  const h1150 = useMediaQuery('(min-height: 1150px)');
  const h1300 = useMediaQuery('(min-height: 1300px)');
  return h1300 ? 6 : h1150 ? 4 : 3;
}

/**
 * A text that is shown only when it fits in full: a phone cell never shows a fragment like "Ver…" (S03). Measured after
 * layout and again when the cell changes size.
 */
function FitText({ className, children }: { className?: string; children: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const check = () => setFits(el.scrollWidth <= el.clientWidth + 1);
    check();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [children]);
  return (
    <span ref={ref} className={className} data-fits={fits ? 'true' : 'false'}>
      {children}
    </span>
  );
}

export function MonthView({ date, items, onPickDay, onOpenItem, holidays }: ViewProps) {
  const byDate = groupByDate(items);
  const now = today();
  const limit = useLineLimit();
  const label = useTitleLabel();
  const repeats = dailyRepeats(items);
  // A phone cell has room for marks, not for lines: narrow below 700 px, a narrow page or a finger, whichever says so.
  const wideViewport = useMediaQuery(MONTH_LINES_QUERY);
  const widePage = usePageWidthAtLeast(MONTH_CHIPS_REM);
  const wide = wideViewport && (widePage ?? true);
  const weekStart = useWeekStart();
  const phone = useCalendarPhone();
  // The mark's colour is the entry's calendar: its name goes into the line in words (tooltip and accessible name),
  // so the calendar is never told by colour alone (WCAG 1.4.1). An entry carries only the colour, so the name is
  // looked up by it; two calendars of one colour are both named.
  const calendars = useCalendars();
  const calendarOf = (color: string | undefined): string | undefined =>
    color
      ? calendars
          ?.filter((c) => c.visible && categoryColor(c.tone) === color)
          .map((c) => c.name)
          .join(', ') || undefined
      : undefined;
  if (phone)
    return (
      <PhoneMonth
        date={date}
        byDate={byDate}
        holidays={holidays}
        weekStart={weekStart}
        onPickDay={onPickDay}
      />
    );
  return (
    <div className={styles.monthWrap}>
      <table className={styles.month}>
        <thead>
          <tr>
            <th scope="col" className={styles.weekNo}>
              {tCalendar.weekNoShort}
            </th>
            {(weekStart === 7 ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7]).map((wd) => (
              <th key={wd} scope="col">
                {weekdayShort(wd)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(date, weekStart).map((week) => (
            <tr key={week[0]}>
              <th scope="row" className={styles.weekNo}>
                {weekNumberOf(week[0]!, weekStart)}
              </th>
              {week.map((d) => {
                const list = byDate.get(d) ?? [];
                const holiday = holidays?.get(d);
                const inMonth = d.slice(0, 7) === date.slice(0, 7);
                return (
                  <td
                    key={d}
                    className={`${styles.cell} ${inMonth ? '' : styles.outside} ${d === now ? styles.todayCell : ''}`}
                  >
                    <button
                      type="button"
                      className={styles.dayNum}
                      aria-label={
                        tCalendar.dayLabel(formatDay(d, 'EEEE, d. MMMM'), list.length) +
                        (holiday ? `, ${tCalendar.holidays[holiday]}` : '')
                      }
                      onClick={() => onPickDay(d)}
                    >
                      {Number(d.slice(8, 10))}
                    </button>
                    {holiday ? (
                      wide ? (
                        <span className={styles.cellHoliday} title={tCalendar.holidayLabel}>
                          {tCalendar.holidays[holiday]}
                        </span>
                      ) : (
                        <FitText className={styles.cellHoliday}>
                          {tCalendar.holidays[holiday]}
                        </FitText>
                      )
                    ) : null}
                    {wide ? (
                      <ul className={styles.lines}>
                        {list.slice(0, limit).map((i) => {
                          const calendar = calendarOf(i.color);
                          // Kind and calendar in words: the tooltip for the mouse, the hidden text for keyboard
                          // and screen reader (a tooltip never shows on focus or touch).
                          const about = [
                            kindLabel(i.kind),
                            calendar ? tCalendar.inCalendar(calendar) : null,
                            i.done ? t.groups.done : null,
                          ]
                            .filter(Boolean)
                            .join(', ');
                          return (
                            <li key={`${i.source}:${i.id}`}>
                              <button
                                type="button"
                                className={`${styles.line} ${i.kind === 'event' && !repeats.has(repeatKey(i)) ? styles.lineOwn : ''} ${repeats.has(repeatKey(i)) ? styles.lineRepeat : ''} ${i.done ? styles.done : ''}`}
                                title={label(`${i.title}, ${about}`)}
                                style={
                                  i.color ? ({ '--cal': i.color } as CSSProperties) : undefined
                                }
                                onClick={() => onOpenItem(i)}
                              >
                                <KindMark item={i} />
                                {i.time ? <span className={styles.lineTime}>{i.time}</span> : null}
                                <span className={styles.lineTitle}>
                                  <ItemTitle title={i.title} />
                                </span>
                                {/* Behind the title, so the line's name still starts with it. */}
                                <span className={styles.srOnly}>{`, ${about}`}</span>
                              </button>
                            </li>
                          );
                        })}
                        {list.length > limit ? (
                          <li>
                            <button
                              type="button"
                              className={styles.more}
                              onClick={() => onPickDay(d)}
                            >
                              {tCalendar.more(list.length - limit)}
                            </button>
                          </li>
                        ) : null}
                      </ul>
                    ) : list.length > 0 ? (
                      <>
                        <FitText className={styles.cellLabel}>{label(list[0]!.title)}</FitText>
                        {/* QA 7 HD5: one to three marks; from four on the number alone, no „+n“. The day's
                            button names the count in words. */}
                        <span className={styles.dots} aria-hidden="true" data-testid="month-dots">
                          {list.length > 3 ? (
                            <span className={styles.dotsMore}>{list.length}</span>
                          ) : (
                            list.map((i) => <KindMark key={`${i.source}:${i.id}`} item={i} />)
                          )}
                        </span>
                      </>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The marks of a day on the phone (QA 7 HD5): one to three, from four on the number alone; never words. */
function DayMarks({ list, testId }: { list: CalendarItem[]; testId: string }) {
  if (list.length === 0) return null;
  return (
    <span className={styles.dots} aria-hidden="true" data-testid={testId}>
      {list.length > 3 ? (
        // The number is drawn by CSS (`data-count`), not DOM text: the cell is a button named by `aria-label`, and
        // text inside it would make the visible label „297“ (day + count) that the name never contains (WCAG 2.5.3).
        <span className={`${styles.dotsMore} ${styles.dotsCount}`} data-count={list.length} />
      ) : (
        list.map((i) => <KindMark key={`${i.source}:${i.id}`} item={i} />)
      )}
    </span>
  );
}

/** A day's name for the screen reader: weekday, date, entries, „heute“, the holiday. */
function dayCellLabel(d: string, n: number, now: string, holiday: HolidayId | undefined): string {
  return [
    tCalendar.dayLabel(formatDay(d, 'EEEE, d. MMMM'), n),
    d === now ? tCalendar.todayMark : null,
    holiday ? tCalendar.holidays[holiday] : null,
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The phone's month (QA 8 K1, T7-05): no week-number column, seven equal columns, and the whole cell is the day's
 * button – the number on top, the marks below. No title text in a cell; a holiday is a mark on the number and its
 * name is in the button's name.
 */
function PhoneMonth({
  date,
  byDate,
  holidays,
  weekStart,
  onPickDay,
}: {
  date: string;
  byDate: Map<string, CalendarItem[]>;
  holidays?: Map<string, HolidayId>;
  weekStart: 1 | 7;
  onPickDay: (date: string) => void;
}) {
  const now = today();
  return (
    <div className={styles.monthWrap}>
      <table className={`${styles.month} ${styles.phoneMonth}`}>
        <thead>
          <tr>
            {(weekStart === 7 ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7]).map((wd) => (
              <th key={wd} scope="col">
                {weekdayShort(wd)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthWeeks(date, weekStart).map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const list = byDate.get(d) ?? [];
                const holiday = holidays?.get(d);
                const inMonth = d.slice(0, 7) === date.slice(0, 7);
                return (
                  <td
                    key={d}
                    className={`${styles.phoneCell} ${inMonth ? '' : styles.outside} ${d === now ? styles.todayCell : ''}`}
                  >
                    <button
                      type="button"
                      className={styles.dayCell}
                      data-testid="month-day"
                      aria-label={dayCellLabel(d, list.length, now, holiday)}
                      onClick={() => onPickDay(d)}
                    >
                      <span
                        className={`${styles.cellNum} ${holiday ? styles.cellNumHoliday : ''}`}
                        aria-hidden="true"
                      >
                        {Number(d.slice(8, 10))}
                      </span>
                      <DayMarks list={list} testId="month-dots" />
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * The phone's week (QA 8 K1): seven equal day buttons over the chosen day's list. The chosen day is `aria-pressed`;
 * today is told by a frame and its name, not by colour alone.
 */
export function WeekStrip({
  days,
  date,
  items,
  holidays,
  onPickDay,
}: {
  days: string[];
  date: string;
  items: CalendarItem[];
  holidays?: Map<string, HolidayId>;
  onPickDay: (date: string) => void;
}) {
  const byDate = groupByDate(items);
  const now = today();
  return (
    <div className={styles.strip} role="group" aria-label={tCalendar.stripLabel}>
      {days.map((d) => {
        const list = byDate.get(d) ?? [];
        const holiday = holidays?.get(d);
        return (
          <button
            key={d}
            type="button"
            className={`${styles.stripDay} ${d === now ? styles.stripToday : ''}`}
            aria-pressed={d === date}
            aria-label={dayCellLabel(d, list.length, now, holiday)}
            data-testid="strip-day"
            onClick={() => onPickDay(d)}
          >
            <span className={styles.stripWd} aria-hidden="true">
              {weekdayShort(isoWeekday(d))}
            </span>
            <span
              className={`${styles.cellNum} ${holiday ? styles.cellNumHoliday : ''}`}
              aria-hidden="true"
            >
              {Number(d.slice(8, 10))}
            </span>
            <DayMarks list={list} testId="strip-dots" />
          </button>
        );
      })}
    </div>
  );
}

export function WeekView({
  days,
  items,
  onPickDay,
  onOpenItem,
  holidays,
  onMoveItem,
  onCreateSlot,
  loading,
}: Omit<ViewProps, 'date'> & { days: string[] }) {
  const byDate = groupByDate(items);
  const now = today();
  const grid = useTimeGrid();
  const people = usePeople();
  if (grid)
    return (
      <TimeGrid
        days={days}
        items={items}
        onPickDay={onPickDay}
        onOpenItem={onOpenItem}
        onMoveItem={onMoveItem}
        onCreateSlot={onCreateSlot}
      />
    );
  return (
    <div className={styles.week}>
      {days.map((d) => {
        const list = byDate.get(d) ?? [];
        // An empty day is one quiet line, so a week with few entries stays short.
        const empty = list.length === 0;
        return (
          <section
            key={d}
            className={`${styles.weekDay} ${empty ? styles.weekDayEmpty : ''} ${d === now ? styles.todayCell : ''}`}
            aria-label={formatDay(d, 'EEEE, d. MMMM')}
          >
            <h3 className={styles.weekHead}>
              <button type="button" className={styles.linkBtn} onClick={() => onPickDay(d)}>
                {formatDay(d, 'EEEE, d. MMMM')}
              </button>
              {holidays?.get(d) ? (
                <span className={styles.holidayTag}>{tCalendar.holidays[holidays.get(d)!]}</span>
              ) : null}
            </h3>
            {empty ? (
              <span className={styles.muted}>{loading ? null : tCalendar.nothing}</span>
            ) : (
              <ul className={styles.itemList}>
                {list.map((i) => (
                  <ItemRow
                    key={`${i.source}:${i.id}`}
                    item={i}
                    onOpen={onOpenItem}
                    person={personName(people, i.personId)}
                  />
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

export function DayView({
  date,
  items,
  onOpenItem,
  onAdd,
  onMoveItem,
  onCreateSlot,
  loading,
}: Omit<ViewProps, 'onPickDay'> & { onAdd: (date: string) => void }) {
  const grid = useTimeGrid();
  const people = usePeople();
  if (grid)
    return (
      <TimeGrid
        days={[date]}
        items={items}
        onPickDay={() => undefined}
        onOpenItem={onOpenItem}
        onMoveItem={onMoveItem}
        onCreateSlot={onCreateSlot}
      />
    );
  return (
    <div>
      {/* B6: an empty day is one sentence and one verb; a day with entries has no second "add" (rule 4). */}
      {items.length === 0 && !loading ? (
        <EmptyState compact title={tCalendar.nothing}>
          <Button onClick={() => onAdd(date)}>{tCalendar.emptyAction}</Button>
        </EmptyState>
      ) : null}
      <ul className={styles.itemList}>
        {items.map((i) => (
          <ItemRow
            key={`${i.source}:${i.id}`}
            item={i}
            onOpen={onOpenItem}
            person={personName(people, i.personId)}
          />
        ))}
      </ul>
    </div>
  );
}
