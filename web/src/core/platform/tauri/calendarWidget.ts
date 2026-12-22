/**
 * The Android home-screen widget „Kalender“: the next appointments of the coming seven days, worded here and handed
 * to the `home-widgets` plugin (same shape and drawing as „Heute“). Read from the calendar module's public
 * `calendarItems` contribution only (no ToDos, no other module), titles without amounts (`trayTitle`); with titles
 * switched off (the same device switch as „Heute“) only the count crosses. Sent on every change to the calendar
 * (Dexie live query), every 5 minutes while the app runs, and when the switch or the language changes.
 */
import { liveQuery } from 'dexie';
import { dateTimeFormat } from '@/core/i18n/format';
import { onLangChange } from '@/core/i18n/lang';
import { loadModuleStates } from '@/core/modules/activation';
import { activeManifests, collectCalendarItems } from '@/core/modules/contributions';
import type { CalendarItem } from '@/core/modules/types';
import { addDaysStr } from '@/core/time/dates';
import { now, pad2, today } from '@/core/time/now';
import { tHomeWidgets } from '@/strings.homeWidgets';
import type { HomeWidgetsService, WidgetToday } from '../types';
import { TRAY_REFRESH_MS, trayTitle } from './traySnapshot';
import { WIDGET_LINES, widgetStampTime } from './widgetSnapshot';

/** Days the widget looks ahead, today included. */
export const CALENDAR_DAYS = 7;

const localDate = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d);
};

/** The coming appointments (calendar only, not done, not yet over), in time order. */
export function upcoming(
  items: readonly CalendarItem[],
  day: string,
  nowHhmm: string,
): CalendarItem[] {
  const last = addDaysStr(day, CALENDAR_DAYS - 1);
  return items
    .filter(
      (i) =>
        i.source === 'calendar' &&
        !i.done &&
        !i.continued &&
        i.date >= day &&
        i.date <= last &&
        (i.date > day || i.allDay || !i.time || (i.endTime ?? i.time) >= nowHhmm),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        (a.allDay || !a.time ? '' : a.time).localeCompare(b.allDay || !b.time ? '' : b.time),
    );
}

/** The snapshot for `items` (already `upcoming`). */
export function widgetCalendar(
  items: readonly CalendarItem[],
  titles: boolean,
  day: string,
  at: Date,
): WidgetToday {
  const s = tHomeWidgets.get().calendar;
  const dayWord = (d: string) =>
    d === day
      ? s.today
      : d === addDaysStr(day, 1)
        ? s.tomorrow
        : dateTimeFormat({ weekday: 'short' }).format(localDate(d));
  const lines = titles
    ? items
        .slice(0, WIDGET_LINES)
        .map((i) =>
          [dayWord(i.date), i.allDay || !i.time ? '' : i.time, '·', trayTitle(i.title)]
            .filter(Boolean)
            .join(' '),
        )
    : [];
  const n = items.length;
  const footer = !titles
    ? n > 0
      ? s.count(n)
      : ''
    : n > lines.length
      ? s.more(n - lines.length)
      : '';
  return {
    heading: s.heading,
    lines,
    footer,
    empty: s.empty,
    stamp: tHomeWidgets.get().today.stamp(widgetStampTime(at)),
  };
}

/** Reads the coming week from the calendar module (read-only); nothing while it is off. */
export async function composeCalendar(at = new Date(now())): Promise<CalendarItem[]> {
  const states = await loadModuleStates();
  const manifests = activeManifests(states).filter((m) => m.id === 'calendar');
  if (manifests.length === 0) return [];
  const day = today();
  const items = await collectCalendarItems(
    { from: day, to: addDaysStr(day, CALENDAR_DAYS - 1) },
    manifests,
  );
  return upcoming(items, day, `${pad2(at.getHours())}:${pad2(at.getMinutes())}`);
}

let kick: (() => void) | undefined;

/** Sends again at once (the switch changed); a no-op while not running. */
export function refreshCalendarWidget(): void {
  kick?.();
}

/** Keeps „Kalender“ current while the app runs; returns a stop function. A failing send is ignored. */
export function startCalendarWidget(
  widgets: HomeWidgetsService,
  titles: () => boolean,
): () => void {
  let last = '';
  let latest: CalendarItem[] | undefined;
  let stopped = false;
  const push = (items: CalendarItem[], force = false) => {
    latest = items;
    if (stopped) return;
    const snapshot = widgetCalendar(items, titles(), today(), new Date(now()));
    const text = JSON.stringify([
      snapshot.heading,
      snapshot.lines,
      snapshot.footer,
      snapshot.empty,
    ]);
    if (!force && text === last) return;
    last = text;
    void widgets.setCalendar(snapshot).catch(() => undefined);
  };
  const refresh = (force = false) =>
    void composeCalendar().then(
      (items) => push(items, force),
      () => undefined,
    );
  const sub = liveQuery(() => composeCalendar()).subscribe({
    next: (items) => push(items),
    error: () => undefined,
  });
  const timer = setInterval(() => refresh(), TRAY_REFRESH_MS);
  // Going to the background: send with a fresh time, so „Stand“ says when the app was last seen.
  const onHidden = () => {
    if (document.visibilityState === 'hidden' && latest) push(latest, true);
  };
  document.addEventListener('visibilitychange', onHidden);
  const stopLang = onLangChange(() => refresh(true));
  const again = () => refresh(true);
  kick = again;
  return () => {
    stopped = true;
    if (kick === again) kick = undefined;
    sub.unsubscribe();
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onHidden);
    stopLang();
  };
}
