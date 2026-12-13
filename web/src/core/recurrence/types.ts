import { z } from 'zod';
import { DATE_RE } from '@/core/time/dates';

const fields = {
  freq: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().min(1).max(999).default(1),
  byWeekday: z.array(z.number().int().min(1).max(7)).optional(),
  byMonthDay: z
    .number()
    .int()
    .refine((n) => n === -1 || (n >= 1 && n <= 31), 'must be 1–31 or -1')
    .optional(),
  monthOfYear: z.number().int().min(1).max(12).optional(),
  /**
   * Monthly or yearly rules with `byWeekday`: which of the month's matching days counts (RFC 5545
   * BYSETPOS), 1–5 from the front, -1 the last one. "Last Friday" = `byWeekday: [5], bySetPos: -1`.
   * A month without that day (no 5th Tuesday) is skipped.
   */
  bySetPos: z.number().int().optional(),
  until: z.string().regex(DATE_RE).optional(),
  count: z.number().int().min(1).max(9999).optional(),
  /**
   * RFC 5545 behaviour for rules from an iCalendar file: a day a month lacks (Feb 29, the 31st) is
   * skipped, not moved to the month's last day. Absent = the app's own rules, which clamp.
   */
  skipMissingDays: z.literal(true).optional(),
};

type Fields = { [K in keyof typeof fields]?: unknown } & { freq: string };

/** `bySetPos` only picks among weekdays of a month: it needs `byWeekday`, a monthly or yearly rule and no month day. */
function setPosValid(r: Fields): boolean {
  if (r.bySetPos === undefined) return true;
  return (
    (r.freq === 'monthly' || r.freq === 'yearly') &&
    Array.isArray(r.byWeekday) &&
    r.byWeekday.length > 0 &&
    r.byMonthDay === undefined
  );
}
const setPosIssue = {
  message: 'bySetPos needs byWeekday on a monthly or yearly rule without byMonthDay',
  path: ['bySetPos'],
};

/**
 * Recurrence rule as stored. The first occurrence is defined by a separate start date.
 * Weekdays are ISO (Mon = 1 … Sun = 7); `byMonthDay: -1` means "last day of the month".
 *
 * Unknown keys are kept, not stripped: a rule written by a newer app version keeps the parts this
 * version does not know when it is edited here and synced back (an older version stripped `bySetPos`).
 * The combination rule of `bySetPos` is checked on input only: a newer version may widen it, and the
 * engine ignores a `bySetPos` it cannot use (`usableSetPos`).
 */
export const recurrenceSchema = z.looseObject(fields);

/**
 * The same rule for input from outside the app (assistant answers, imports): unknown keys are dropped,
 * so nothing invented ends up in the stored record.
 */
export const recurrenceInputSchema = z
  .object({
    ...fields,
    bySetPos: z
      .number()
      .int()
      .refine((n) => n === -1 || (n >= 1 && n <= 5), 'must be 1–5 or -1')
      .optional(),
  })
  .refine(setPosValid, setPosIssue);

export type Recurrence = z.output<typeof recurrenceInputSchema>;

/**
 * The rule's `bySetPos` when this version can use it (-1 or 1–5 with weekdays), else `undefined`: a
 * wider value from a newer version is ignored, the rule then repeats as if it had none.
 */
export function usableSetPos(r: Recurrence): number | undefined {
  const pos = r.bySetPos;
  if (pos === undefined || !r.byWeekday?.length) return undefined;
  return pos === -1 || (pos >= 1 && pos <= 5) ? pos : undefined;
}
