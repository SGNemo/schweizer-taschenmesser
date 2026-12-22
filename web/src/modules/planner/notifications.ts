/**
 * „Tag abschließen?“ (was „Rest verteilen?“; use case „Wochenende retten“, F3; planner day room 5): one soft notification
 * at 20:00 while the planner still holds something for that day that is not „fest“, and the day was not closed on this
 * device. Off by default (`focus.restReminder`, Settings →
 * „Ruhige Erinnerungen“); once a day (key `planner:rest:<date>`), never repeated (no `…:r` series), no count.
 * When 20:00 falls into the quiet hours or a running „Stumm“ pause it is left out, never moved to the morning (a
 * morning one would be noise). Device-local (`local: true`). Nothing moves: the notification only opens the sheet
 * „Tag abschließen“ (`CLOSE_PATH`). The same source carries the „Erinnern um“ reminders (`reminders.ts`).
 */
import type { DueNotification, NotificationSource } from '@/core/modules/types';
import { getMute } from '@/core/notifications/mute';
import { inQuiet } from '@/core/notifications/policy';
import { getFocusSettings, type FocusSettings } from '@/core/settings/focus';
import { addDaysStr, eachDay, toDateString, toEpoch } from '@/core/time/dates';
import { assignmentRepo } from './repo';
import type { AssignmentRow } from './schema';
import { getMeta } from '@/core/db/metaKv';
import { CLOSE_PATH, CLOSED_DAY_KEY, closedToday } from './close';
import { tPlanner } from '@/strings.planner';
import { collectPlannable } from '@/core/modules/contributions';
import { loadAcked } from '@/core/notifications/ack';
import { today } from '@/core/time/now';
import { REMIND_REPEAT, remindGroups, remindNotices } from './reminders';
import { itemKeyOf, itemRepo } from './repo';
import { requestedIds } from './run';
import { activeSources } from './services';

/** The hour of „Tag abschließen?“: before the default quiet hours (22–07). */
export const REST_REMINDER_TIME = '20:00';

/**
 * The notifications in (from, to]: one per day at 20:00 with `open(date)` true. Pure (the tests drive it).
 */
export function restNotices(
  range: { from: number; to: number },
  focus: Pick<FocusSettings, 'restReminder' | 'quietHours' | 'quietFrom' | 'quietTo'>,
  open: (date: string) => boolean,
  muted: (at: number) => boolean = (at) => getMute(at) !== undefined,
): DueNotification[] {
  if (!focus.restReminder) return [];
  const out: DueNotification[] = [];
  for (const date of eachDay(
    toDateString(new Date(range.from)),
    toDateString(new Date(range.to)),
  )) {
    const at = toEpoch(date, REST_REMINDER_TIME);
    if (at <= range.from || at > range.to) continue;
    if (focus.quietHours && inQuiet(at, { from: focus.quietFrom, to: focus.quietTo })) continue;
    // A running „Stumm“ pause would move a soft notice to its end (late at night or the morning): left out instead.
    if (muted(at)) continue;
    if (!open(date)) continue;
    out.push({
      key: `planner:rest:${date}`,
      at,
      title: tPlanner.rest.notifyTitle,
      body: tPlanner.rest.notifyBody,
      // No date in it (package 5): tapped next morning, it opens the new today's sheet.
      url: CLOSE_PATH,
      soft: true,
      // An extra about the person's own day: it stays on this device (no Web Push upload, not even its key).
      local: true,
    });
  }
  return out;
}

/**
 * „Erinnern um“ (`reminders.ts`): the rows of today and later with a time, for the things their sources still list
 * open. The sources are read only when some row has a time.
 */
async function timedNotices(
  range: { from: number; to: number },
  rows: readonly AssignmentRow[],
  repeat: boolean,
): Promise<DueNotification[]> {
  const day = today();
  // A reminder late in the evening repeats past midnight: yesterday's rows whose last repeat falls into today count too.
  const yesterday = addDaysStr(day, -1);
  const lastRepeat = (r: AssignmentRow) =>
    toEpoch(r.date, r.remindAt!) + REMIND_REPEAT.max * REMIND_REPEAT.everyMin * 60_000;
  const timed = rows.filter(
    (r) =>
      r.remindAt &&
      (r.date >= day || (repeat && r.date === yesterday && lastRepeat(r) >= toEpoch(day, '00:00'))),
  );
  if (timed.length === 0) return [];
  const until = timed.reduce((max, r) => (r.date > max ? r.date : max), day);
  const [manifests, itemRows] = await Promise.all([activeSources(), itemRepo.active().toArray()]);
  const listed = await collectPlannable({ today: day, until }, manifests, requestedIds(itemRows));
  const open = new Map(
    listed.filter((e) => !e.done).map((e) => [itemKeyOf(e.moduleId, e.id), e.title] as const),
  );
  return remindNotices(remindGroups(timed, open), range, await loadAcked(), repeat);
}

const source: NotificationSource = async (range) => {
  const focus = await getFocusSettings();
  const rows = await assignmentRepo.active().toArray();
  const timed = await timedNotices(range, rows, focus.followUp);
  if (!focus.restReminder) return timed;
  const closed = await getMeta<unknown>(CLOSED_DAY_KEY);
  // A thing that is „fest“ on the day stays there: it alone is no reason to ask; a day closed here is not asked again.
  return [
    ...timed,
    ...restNotices(
      range,
      focus,
      (date) => !closedToday(closed, date) && rows.some((r) => r.date === date && !r.locked),
    ),
  ];
};

export default source;
