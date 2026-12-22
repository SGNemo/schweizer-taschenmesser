import { notDeleted } from '@/core/db/repo';
import { loadAcked } from '@/core/notifications/ack';
import { repeatSeries } from '@/core/notifications/policy';
import type { DueNotification, NotificationSource } from '@/core/modules/types';
import { datesInRange } from '@/core/recurrence/expand';
import { getFocusSettings } from '@/core/settings/focus';
import { getSettings } from '@/core/settings/settings';
import { addDaysStr, toDateString, toEpoch } from '@/core/time/dates';
import { eventRepo } from './repo';
import type { CalendarEvent } from './schema';
import { settings, settingsSchema } from './settings';
import { tCalendar } from '@/strings.calendar';

/** Longest lead a notification can have, in days (`notifySchema` allows 7 days). */
const MAX_LEAD_DAYS = 7;
const MINUTE_MS = 60_000;
const DAY_MIN = 1440;

/** A timed appointment with a travel time takes part in „Losgehen“ (reminders and all-day entries never do). */
const leaves = (e: CalendarEvent): boolean =>
  !!e.travelMinutes && e.kind !== 'reminder' && !e.allDay && !!e.startTime;

/**
 * `minutes` before `date` `time`: whole days by the calendar (the same wall-clock time across a
 * clock change), the rest in minutes.
 */
const leadAt = (date: string, time: string, minutes: number): number =>
  toEpoch(addDaysStr(date, -Math.floor(minutes / DAY_MIN)), time) - (minutes % DAY_MIN) * MINUTE_MS;
/**
 * Events (and reminders) with `notify.enabled` fire `minutesBefore` their start, once per
 * occurrence (the first day of a multi-day event); all-day events at the module's notify time.
 * Key: `event:<id>:<date>T<time>`. With the focus settings "gestaffelt" there are extra, soft
 * notifications at the chosen lead times (`…:s<minutes>`); with "Ruhige Erinnerungen" an unanswered
 * reminder comes back (`…:r1` …, every `repeatMinutes`, at most `repeatMax`) until it is answered
 * (`core/notifications/ack`); quiet hours and "Stumm" thin the repeats out centrally. A reminder with
 * `once` („einmal“, from the quick capture) notifies exactly once per occurrence, at its time. An appointment with a
 * travel time („Wegzeit“) and `focus.leaveHint` on notifies once more at the leave time (`…:go`, travel + buffer before
 * the start), also when it has no lead of its own.
 */
const source: NotificationSource = async ({ from, to }) => {
  const prefs = await getSettings('module.calendar', settingsSchema, settings.defaults as never);
  const focus = await getFocusSettings();
  // The repeats of a reminder may run past midnight (up to `repeatMax × repeatMinutes`), so an occurrence of an
  // earlier day can still have one in this window; `inRange` keeps its other notifications out.
  const followUpDays = focus.followUp
    ? Math.ceil((focus.repeatMax * focus.repeatMinutes) / DAY_MIN)
    : 0;
  const fromDate = addDaysStr(toDateString(new Date(from)), -followUpDays);
  const toDate = addDaysStr(toDateString(new Date(to)), MAX_LEAD_DAYS);
  // Through the `startDate` index: an event that starts after the window has no occurrence in it.
  const events = (
    await eventRepo.table.where('startDate').belowOrEqual(toDate).filter(notDeleted).toArray()
  ).filter(
    (e) =>
      e.notify?.enabled ||
      // „Losgehen“: an appointment with a travel time notifies at the leave time, also without a lead of its own.
      (focus.leaveHint && leaves(e)),
  );
  const acked = focus.followUp ? await loadAcked() : new Set<string>();
  const out: DueNotification[] = [];
  const inRange = (at: number) => at > from && at <= to;
  for (const e of events) {
    const time = e.allDay || !e.startTime ? prefs.allDayNotifyTime : e.startTime;
    const skipped = new Set(e.exdates ?? []);
    const leaveLead =
      focus.leaveHint && leaves(e) ? e.travelMinutes! + focus.leaveBuffer : undefined;
    for (const date of datesInRange(e.startDate, e.recurrence, fromDate, toDate)) {
      if (skipped.has(date)) continue;
      const key = `event:${e.id}:${date}T${time}`;
      const url = `/calendar?view=day&date=${date}`;
      // „Zeit zum Losgehen“: set by the person through the travel time, so not `soft` (never folded or held back by
      // the quiet hours); once per occurrence, no stage and no repeat.
      if (leaveLead !== undefined) {
        const goAt = leadAt(date, time, leaveLead);
        if (inRange(goAt))
          out.push({
            key: `${key}:go`,
            at: goAt,
            title: tCalendar.leave.title(e.title),
            body: tCalendar.leave.body(time, e.travelMinutes!),
            url,
          });
      }
      if (!e.notify?.enabled) continue;
      const at = leadAt(date, time, e.notify.minutesBefore);
      if (inRange(at)) out.push({ key, at, title: e.title, body: e.note, url, taken: e.taken });
      // „einmal“: this one notification and nothing else – no extra lead, stage or repeat.
      if (e.once) continue;
      for (const extra of new Set(e.notify!.extraMinutes ?? [])) {
        if (extra === e.notify!.minutesBefore) continue;
        const extraAt = leadAt(date, time, extra);
        if (inRange(extraAt))
          out.push({
            key: `${key}:x${extra}`,
            at: extraAt,
            title: e.title,
            body: tCalendar.stageBody(extra, time),
            url,
          });
      }
      if (focus.staggered)
        for (const stage of focus.stages) {
          if (stage === e.notify!.minutesBefore) continue;
          const stageAt = leadAt(date, time, stage);
          if (inRange(stageAt))
            out.push({
              key: `${key}:s${stage}`,
              at: stageAt,
              title: e.title,
              body: tCalendar.stageBody(stage, time),
              url,
              soft: true,
            });
        }
      if (focus.followUp && e.kind === 'reminder') {
        out.push(
          ...repeatSeries(
            { key, at, url, title: e.title },
            { everyMin: focus.repeatMinutes, max: focus.repeatMax },
            acked.has(key),
            { from, to },
            (_n, last) => ({
              title: tCalendar.followUpTitle(e.title),
              body: last ? tCalendar.followUpLast : e.note,
              taken: e.taken,
            }),
          ),
        );
      }
    }
  }
  return out;
};

export default source;
