import { useNow } from '@/core/focus/useNow';
import { useCalendarItems } from '@/core/modules/contributions';
import { usePersonFilter } from '@/core/people/PersonFilter';
import { useFocusSettings } from '@/core/settings/focus';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { pad2, today } from '@/core/time/now';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { kindLabel } from './ItemRow';
import { useTitleLabel } from './ItemTitle';
import { minutesUntil, nextToday, untilLabel } from '../until';
import { leaveState } from '../leave';
import styles from '../routes/calendar.module.css';
import { tCalendar } from '@/strings.calendar';

/** How far the free head looks ahead for "Als Nächstes". */
const AHEAD_DAYS = 14;

/**
 * Head figure of the calendar (QA 7 K3, M11: a value and one context line, never a sentence as the value). With an
 * appointment left today: its time as the value, the countdown (follows the focus setting) and the title as the
 * context ("10:00" / "in 20 Min · Teammeeting · Termin"). Without one the head is not left empty: "0 Termine heute"
 * with what comes next in the coming two weeks (on a narrow page only the day, so the line is never cut), or "nothing
 * planned". The page's one verb ("Termin eintragen") stays in the toolbar only (U15).
 */
export function NextEventLine() {
  const [settings] = useFocusSettings();
  // F15: a narrow page (phone) keeps the countdown out of the head; the appointment is the first row of the list.
  const narrow = usePageWidthAtLeast(40) === false;
  const day = today();
  const forPerson = usePersonFilter();
  const items = useCalendarItems({ from: day, to: addDaysStr(day, AHEAD_DAYS) })?.filter(
    // The planner's day chip is no appointment: it never makes a day look busy here (CONCEPT §5).
    (i) => !i.done && i.kind !== 'plan' && (!forPerson || i.personId === forPerson),
  );
  const tick = useNow(30_000, settings.timeToNext);
  const label = useTitleLabel();
  // U01: the entries come after the first paint. Until then the line holds the room of "Heute frei" (a figure with
  // its detail line), unseen: that is what a calendar without an appointment left today shows, a first visit most of
  // all. Without it the head grows by that much once the entries are read and everything below moves down.
  if (!items)
    return (
      <HeroSlot area="figure">
        <div className={styles.headPending} aria-hidden="true" data-testid="calendar-head-pending">
          <HeroFigure value={'\u00a0'} detail={'\u00a0'} />
        </div>
      </HeroSlot>
    );
  const d = new Date(tick);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  const todays = items.filter((i) => i.date === day);
  const next = nextToday(todays, hhmm);
  if (next?.time) {
    if (narrow || !settings.timeToNext) return null;
    // „Losgehen“: with a travel time the line counts down to leaving („Losgehen 13:35 · in 20 Min“).
    const leave =
      next.travelMinutes && settings.leaveHint
        ? leaveState(hhmm, next.time, next.travelMinutes, settings.leaveBuffer)
        : undefined;
    return (
      <HeroSlot area="figure">
        <div data-testid="calendar-next">
          <HeroFigure
            value={next.time}
            detail={[
              ...(leave?.phase === 'wait'
                ? [tCalendar.leave.at(leave.leaveAt), untilLabel(leave.minutes)]
                : leave?.phase === 'go'
                  ? [tCalendar.leave.now]
                  : [untilLabel(minutesUntil(day, hhmm, next.time))]),
              label(next.title),
              kindLabel(next.kind),
            ].join(' · ')}
            type="mono"
          />
        </div>
      </HeroSlot>
    );
  }
  const h = tCalendar.headFree;
  const upcoming = items
    .filter((i) => i.date > day)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? ''))[0];
  return (
    <HeroSlot area="figure">
      <div data-testid="calendar-free">
        <HeroFigure
          value="0"
          unit={todays.length > 0 ? h.rest : h.today}
          detail={
            upcoming
              ? narrow
                ? h.nextDay(formatDay(upcoming.date, 'EEE, d. MMM'))
                : h.next(
                    `${formatDay(upcoming.date, 'EEE, d. MMM')}${upcoming.time ? `, ${upcoming.time}` : ''}`,
                    `${label(upcoming.title)} · ${kindLabel(upcoming.kind)}`,
                  )
              : h.none
          }
        />
      </div>
    </HeroSlot>
  );
}
