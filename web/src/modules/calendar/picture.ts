import { useMemo } from 'react';
import { useCalendarItems } from '@/core/modules/contributions';
import type { CalendarItem } from '@/core/modules/types';
import { addDaysStr } from '@/core/time/dates';
import { pad2, today } from '@/core/time/now';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { WIRE_MAX, type WireVars } from '@/ui/scene/spots/wire';

/** What the wire counts: the calendar's own appointments (and those synced from outside) with a time. */
const APPOINTMENT = new Set(['event', 'external']);

/**
 * The birds' variables (living scenes, package 7, modules/extras.md): of today's appointments with a time – what
 * `calendar:today` lists, without whole-day entries, reminders and other modules' entries – the ones still to come or
 * running sit on the wire (at most 8), the ones over fly (at most 3 drawn). An appointment is over once its end (its
 * start when it has none) lies before the current minute. No title, time or person reaches the picture.
 */
export function wireVars(
  items: readonly Pick<
    CalendarItem,
    'source' | 'kind' | 'date' | 'time' | 'endTime' | 'endDate' | 'allDay' | 'done'
  >[],
  day: string,
  hhmm: string,
): WireVars {
  let sitting = 0;
  let flown = 0;
  for (const i of items) {
    if (i.source !== 'calendar' || !APPOINTMENT.has(i.kind) || i.done) continue;
    if (i.date !== day || i.allDay || !i.time) continue;
    // an entry that runs on into a later day stays on the wire all day
    const end =
      i.endDate && i.endDate > i.date
        ? '24:00'
        : i.endTime && i.endTime > i.time
          ? i.endTime
          : i.time;
    if (end < hhmm) flown++;
    else sitting++;
  }
  return { sitting: Math.min(WIRE_MAX.sitting, sitting), flown: Math.min(WIRE_MAX.flown, flown) };
}

/** The today widget's picture vars (`picture.vars`): re-read at the minute tick, when a bird may leave the wire. */
export default function useWireVars(): WireVars | undefined {
  const at = useMinuteNow();
  const day = today();
  // the same range as the widget's own timeline: one shared query (`wireVars` keeps today's)
  const items = useCalendarItems({ from: day, to: addDaysStr(day, 1) });
  const d = new Date(at);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  return useMemo(() => (items ? wireVars(items, day, hhmm) : undefined), [items, day, hhmm]);
}
