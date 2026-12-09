import { addDaysStr } from '@/core/time/dates';
import { now, pad2, today } from '@/core/time/now';

/**
 * The start time a new appointment gets on `day` (QA 8 F4): today the next full hour (at 15:30 it is 16:00, not a
 * time already gone); another day 09:00. After 23:00 no full hour of today is left: 09:00 as on any other day.
 */
export function newStartTime(day: string): string {
  if (day !== today()) return '09:00';
  const hour = new Date(now()).getHours() + 1;
  return hour > 23 ? '09:00' : `${pad2(hour)}:00`;
}

/**
 * Whether a timed appointment ends on the day after it starts: "21:30 to 06:30" without an end day (saving moves
 * the end there), or an end day that is the next one. The form says so beside the end time (QA 8 F4).
 */
export function endsNextDay(v: {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
}): boolean {
  if (!v.startTime || !v.endTime) return false;
  return v.endDate ? v.endDate === addDaysStr(v.startDate, 1) : v.endTime < v.startTime;
}
