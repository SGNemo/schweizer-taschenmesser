import type { Strings } from '@/strings';

/** "1st", "2nd", "3rd", "4th", "5th"; -1 = "last". */
const ordinal = (pos: number): string =>
  pos === -1 ? 'last' : `${pos}${['th', 'st', 'nd', 'rd'][pos] ?? 'th'}`;

export const recurrence: Strings['recurrence'] = {
  label: 'Repeat',
  none: 'None',
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
  yearly: 'Yearly',
  every: 'Every',
  daysUnit: 'days',
  weeksUnit: 'weeks',
  monthsUnit: 'months',
  yearsUnit: 'years',
  weekdays: 'Weekdays',
  monthDay: 'Day of the month',
  dayNumber: (d: number) => String(d),
  lastDay: 'Last day',
  ends: 'Ends',
  endsNever: 'Never',
  endsOn: 'On date',
  endsAfter: 'After a number',
  endDate: 'End date',
  count: 'Count',
  /** Short weekday names, Monday first (used in rule descriptions). */
  weekdaysShort: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  /** Full weekday names, Monday first (n-th weekday rules). */
  weekdaysLong: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  nthWeekday: (pos: number, weekday: string) => `${pos === -1 ? 'Last' : ordinal(pos)} ${weekday}`,
  eitherOf: (items: string[]) =>
    items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`,
  weekdayGroup: 'Weekday',
  dateGroup: 'Date',
  yearDay: 'Repeats on',
  yearlyDate: (day: number, month: string) => `${day} ${month}`,
  nthWeekdayIn: (pos: number, weekday: string, month: string) =>
    `${pos === -1 ? 'Last' : ordinal(pos)} ${weekday} of ${month}`,
  months: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  describe: {
    once: 'Once',
    daily: (n: number) => (n === 1 ? 'Daily' : `Every ${n} days`),
    weekly: (n: number) => (n === 1 ? 'Weekly' : `Every ${n} weeks`),
    onWeekdays: (days: string) => ` (${days})`,
    monthly: (n: number) => (n === 1 ? 'Monthly' : `Every ${n} months`),
    monthlyOnDay: (day: number, n: number) =>
      n === 1 ? `Monthly on day ${day}` : `Every ${n} months on day ${day}`,
    monthlyOnLastDay: (n: number) =>
      n === 1 ? 'Monthly on the last day' : `Every ${n} months on the last day`,
    monthlyOnNth: (pos: number, weekday: string, n: number) =>
      n === 1
        ? `Monthly on the ${ordinal(pos)} ${weekday}`
        : `Every ${n} months on the ${ordinal(pos)} ${weekday}`,
    yearly: (n: number) => (n === 1 ? 'Yearly' : `Every ${n} years`),
    yearlyOnDay: (day: number, month: string) => ` on ${day} ${month}`,
    yearlyOnMonthEnd: (month: string) => ` at the end of ${month}`,
    yearlyOnNth: (pos: number, weekday: string, month: string) =>
      ` on the ${ordinal(pos)} ${weekday} of ${month}`,
    times: (count: number) => `, ${count}×`,
    until: (date: string) => `, until ${date}`,
  },
};
