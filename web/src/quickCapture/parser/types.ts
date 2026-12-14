/**
 * Public types of the quick-capture parser. This folder is pure TypeScript: it must not import
 * anything from outside `quickCapture/parser/` (guarded by `isolation.test.ts`).
 */

export type CaptureType =
  | 'todo'
  | 'event'
  | 'reminder'
  | 'bookmark'
  | 'list'
  | 'finance'
  | 'invoice'
  | 'note'
  | 'subscription'
  | 'birthday'
  /** A ToDo that goes into the planner at once (prefix `p` or „plan:“): a pin, an earliest day or a hard due. */
  | 'plan'
  /** A meal for Fitness (prefix „kcal“/„essen“, or „650 kcal“ anywhere). */
  | 'meal'
  /** A training session for Fitness (prefix „training“/„workout“). */
  | 'workout'
  /** A place for the Uhr module (prefix „uhr“/„clock“ and a known city or zone). */
  | 'place'
  /**
   * A break in the planner: a line that starts with „Pause“ or „Freizeit“, only while the caller can save one
   * (`ParseOptions.breaks`); it becomes a blocker of its day, never a ToDo.
   */
  | 'break';

/** One exercise of a `workout` capture („Bankdrücken 3×8 60“). */
export interface CaptureExercise {
  name: string;
  sets?: number;
  reps?: number;
  weightKg?: number;
  durationMin?: number;
}

/** Same shape as the app's recurrence schema, declared locally to keep the parser dependency-free. */
export interface CaptureRecurrence {
  freq: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval: number;
  /** ISO weekdays, Mon = 1 … Sun = 7. */
  byWeekday?: number[];
  /** 1–31, or -1 for the last day of the month. */
  byMonthDay?: number;
  /** Last day of the rule, 'YYYY-MM-DD' ("bis 31.12."). */
  until?: string;
}

export interface CaptureFields {
  title: string;
  /** 'YYYY-MM-DD', local calendar date. */
  date?: string;
  /** 'HH:mm', local wall clock. */
  time?: string;
  /** 'HH:mm' end of a time range ("14:00 bis 16:00"); may be earlier than `time` for a night shift. */
  endTime?: string;
  /** 1 low … 3 high, from "!hoch" and the like; only ToDos use it. */
  priority?: 1 | 2 | 3;
  /** True for a date-only entry that is meant as a calendar event. */
  allDay?: boolean;
  recurrence?: CaptureRecurrence;
  /** Integer cents, always positive; `kind` gives the direction. */
  amountMinor?: number;
  /** ISO 4217 code of an amount in another currency ("12 USD", "¥500"); absent means the main currency (`mainCurrency()`). */
  currency?: string;
  kind?: 'expense' | 'income';
  url?: string;
  /** Effort in minutes; only set for ToDos ("Formular ausfüllen 15 min"). */
  estimateMin?: number;
  /** Travel time in minutes; only set for a timed appointment ("Zahnarzt 14 Uhr, 20 Min Weg"). */
  travelMin?: number;
  /** Plan captures: not before this day („ab Do“, the ToDo's `startDate`), 'YYYY-MM-DD'. */
  startDate?: string;
  /** Plan captures: nailed to this day (a plain day without „ab“ or a deadline word), 'YYYY-MM-DD'. */
  pin?: string;
  /** Plan captures: `date` is a hard deadline („bis Do“, „Frist“). */
  hardDue?: boolean;
  /**
   * ToDos: `date` (and `time`, if typed) is a deadline – „bis/spätestens <Tag>“ („Team-Sachen lesen bis So 18:00“).
   * The ToDo target then writes the time as the deadline's hour (`dueTime`), not as a note line.
   */
  deadline?: true;
  /**
   * ToDos: tick-off lines inside the task („Haushalt: Wäsche, Bad, Küche“ in the planner's field, package 3); never set
   * by the parser. The ToDo target writes them as the task's checklist.
   */
  checklist?: string[];
  /** Meal captures: rough kcal. */
  kcal?: number;
  /** Workout captures: the exercises of the line. */
  exercises?: CaptureExercise[];
  /** Free text kept alongside the entry (e.g. the body of shared text); never set by the parser. */
  note?: string;
  /** Invoices: the reference to quote when paying (from a mail); never set by the parser. */
  reference?: string;
  /** A payment reminder („Mahnung“, „2. Mahnung“): its level (1–3) and the day it was noted, 'YYYY-MM-DD'. */
  dunning?: { level: number; date: string };
  /**
   * ToDos and plan captures: where the entry came from (`plan.requested` of a note); never set by the parser.
   * The shape is `LegacyLink` of `core/entitylinks/types.ts`, spelled out because the parser imports nothing from
   * outside its folder (`isolation.test.ts`); `core/entitylinks/types.test.ts` pins that both stay the same type.
   */
  link?: { kind: 'note' | 'mail' | 'invoice' | 'event'; id: string; label: string };
}

/** Hints the UI can surface next to the chips; the parser never hides an assumption. */
export type CaptureNote =
  | 'assumed-date'
  | 'rolled-year'
  | 'past-date'
  | 'approx-time'
  | 'ambiguous-time'
  /** A typed date that does not exist ("31.11.", "15.13."); it stays in the title, no date is assumed. */
  | 'invalid-date';

export interface CaptureAlternative {
  type: CaptureType;
  /** 0..1 */
  confidence: number;
}

export interface CaptureResult {
  type: CaptureType;
  fields: CaptureFields;
  /** 0..1 confidence in `type`. */
  confidence: number;
  /** True when the UI must let the user choose instead of silently taking `type`. */
  needsChoice: boolean;
  /** True when a shortcut prefix (`t `, `k `, …) fixed the type. */
  forced: boolean;
  alternatives: CaptureAlternative[];
  notes: CaptureNote[];
}

export interface ParseOptions {
  /** Reference "now" (local time). Never read from the system clock inside the parser. */
  now: Date;
  /** Type used for plain text without any signal. Defaults to `todo`. */
  defaultType?: CaptureType;
  /**
   * Fitness captures the caller can save (the module is on; `meal` only while „Kalorien erfassen“ is on).
   * Without it the fitness parser never runs, so other callers (planner field, ToDo quick add) keep the
   * general parse.
   */
  fitness?: { meal?: boolean; workout?: boolean };
  /**
   * Set while the Uhr module is on: whether a name is a place the offline city search knows. Without it „uhr …“
   * is read like any other text.
   */
  place?: (name: string) => boolean;
  /**
   * Set while the planner is on: a line that starts with „Pause“ or „Freizeit“ is a break (`break`). Without it
   * the line is read like any other text (a ToDo); the parser never guesses what leisure is from other words.
   */
  breaks?: boolean;
}
