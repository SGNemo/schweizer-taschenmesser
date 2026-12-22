/**
 * The Android home-screen widget „Heute“: a small snapshot of today, worded here and handed to the `home-widgets`
 * plugin, which draws it on the home screen. The lines are the tray's selection (`traySnapshot.ts`: ToDos and the
 * calendar only, overdue first, titles without amounts, never the vault or note contents); the widget shows four and
 * counts the rest. With titles switched off (Einstellungen → Schnellerfassung) only the count crosses.
 *
 * The widget cannot read the database, so it shows what was sent last, with its time („Stand Di. 14:30“). Sent on every
 * change to the contributing tables (Dexie live query), every 5 minutes while the app runs (time passes), when the
 * app goes to the background and when the switch or the language changes; only when the text changed.
 */
import { liveQuery } from 'dexie';
import { onLangChange } from '@/core/i18n/lang';
import { formatDay } from '@/core/time/dates';
import { now, pad2, toDateString } from '@/core/time/now';
import { tHomeWidgets } from '@/strings.homeWidgets';
import type { HomeWidgetsService, WidgetToday } from '../types';
import { composeTrayToday, TRAY_REFRESH_MS, type TrayLine } from './traySnapshot';

/** Lines the widget shows (the plugin's `WidgetRules.MAX_LINES`). */
export const WIDGET_LINES = 4;
/** Lines read to count what the widget leaves out („+ n weitere“). */
export const WIDGET_READ = 50;

/**
 * „Di. 14:30“: when a snapshot was made. With its weekday, because the widget keeps the last snapshot while the app
 * stays closed: yesterday's lines must not read as today's.
 */
export const widgetStampTime = (at: Date): string =>
  `${formatDay(toDateString(at), 'EEE')} ${pad2(at.getHours())}:${pad2(at.getMinutes())}`;

/** The snapshot for `lines` (the tray's selection of today, up to `WIDGET_READ`). */
export function widgetToday(lines: readonly TrayLine[], titles: boolean, at: Date): WidgetToday {
  const s = tHomeWidgets.get().today;
  const n = lines.length;
  const shown = titles ? lines.slice(0, WIDGET_LINES).map((l) => l.label) : [];
  const footer = !titles
    ? n > 0
      ? s.count(n)
      : ''
    : n > shown.length
      ? s.more(n - shown.length)
      : '';
  return {
    heading: s.heading,
    lines: shown,
    footer,
    empty: s.empty,
    stamp: s.stamp(widgetStampTime(at)),
  };
}

/** Everything but the time: a snapshot is sent again only when this changed. */
const textOf = (today: WidgetToday): string =>
  JSON.stringify([today.heading, today.lines, today.footer, today.empty]);

let kick: (() => void) | undefined;

/** Reads and sends again at once (the switch or the language changed); a no-op while not running. */
export function refreshWidgetSnapshot(): void {
  kick?.();
}

/**
 * Keeps the widget „Heute“ current while the app runs. `titles()` reads the switch at every send. Returns a stop
 * function. A failing send (an older shell without the plugin) is ignored: the widget keeps its last snapshot.
 */
export function startWidgetSnapshot(
  widgets: HomeWidgetsService,
  titles: () => boolean,
): () => void {
  let last = '';
  let latest: TrayLine[] | undefined;
  let stopped = false;
  const push = (lines: TrayLine[], force = false) => {
    latest = lines;
    if (stopped) return;
    const today = widgetToday(lines, titles(), new Date(now()));
    const text = textOf(today);
    if (!force && text === last) return;
    last = text;
    void widgets.setToday(today).catch(() => undefined);
  };
  const read = () => composeTrayToday(new Date(now()), WIDGET_READ);
  const refresh = (force = false) =>
    void read().then(
      (l) => push(l, force),
      () => undefined,
    );
  const sub = liveQuery(read).subscribe({ next: (l) => push(l), error: () => undefined });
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
