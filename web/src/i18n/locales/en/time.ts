import type { Strings } from '@/strings';

export const time: Strings['time'] = {
  weekdayAndDistance: (weekday: string, distance: string) => `${weekday}, ${distance}`,
  overdueOn: (day: string) => `was due ${day}`,
  dueToday: 'due today',
  dueSince: (days: number) => (days === 1 ? 'due 1 day ago' : `due ${days} days ago`),
  atClock: (time: string) => `${time}`,
  startsFrom: (date: string, time: string) => `from ${date}, ${time}`,
  duration: (h: number, m: number) => (h > 0 ? `${h} h ${m} min` : `${m} min`),
  durationCompact: (h: number, m: number) =>
    h > 0 ? (m > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`) : `${m} min`,
};
