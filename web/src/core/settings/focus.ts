/**
 * Focus and attention aids (synced scope `focus`): one switch per aid, sensible defaults, nothing
 * forced. Device-local state of the aids (running focus timer, skipped suggestions) is not here but
 * in `_meta` (see `core/focus/state.ts`). Rules: docs/design/FOCUS-GUIDELINES.md.
 */
import { z } from 'zod';
import { TIME_RE } from '@/core/time/dates';
import { getSettings, setSettings, useSettings } from './settings';

export const FOCUS_SCOPE = 'focus';

export const PLAN_LIMITS = [2, 3, 4, 5] as const;
export const FOCUS_MINUTES = [15, 25, 45, 60] as const;
/** Lead times (minutes before) offered for staggered reminders. */
export const STAGE_OPTIONS = [1440, 120, 60, 30, 10] as const;
export const MAX_PER_HOUR = [0, 2, 3, 5] as const;
export const PROMPT_SECONDS = [0, 10, 30] as const;
/** "Ruhige Erinnerungen": gap in minutes between repeats and the most repeats per reminder. */
export const REPEAT_MINUTES = [10, 30, 60] as const;
export const REPEAT_MAX = [3, 6, 10] as const;
/** „Losgehen“: buffer in minutes on top of an appointment's travel time. */
export const LEAVE_BUFFERS = [0, 5, 10, 15] as const;

export const focusSettingsSchema = z.object({
  /** "Jetzt dran": one suggested next task on the home screen. */
  nextOne: z.boolean(),
  /** The day plan ("Heute") with a done-today line. */
  dayPlan: z.boolean(),
  /** How many things the day plan shows. */
  planLimit: z.number().int().min(1).max(5),
  /** "Jetzt wichtig" collapsed to one calm chip; overdue ToDos without a day counter. */
  calmAttention: z.boolean(),
  /** A slim "Jetzt" strip at the top of calendar, money and pantry pages (the same items as "Jetzt wichtig"). */
  moduleNow: z.boolean(),
  /** Time until the next appointment and the day progress. */
  timeToNext: z.boolean(),
  /** Default length of the focus timer in minutes. */
  focusMinutes: z.number().int().min(5).max(120),
  /** Soft beep when the focus time is up (the toast always appears). */
  focusSound: z.boolean(),
  /** Small indicator in the top bar while a focus session runs. */
  focusIndicator: z.boolean(),
  /** Reminders: no automatic extras (stages, follow-up, digest, "Später") during quiet hours. */
  quietHours: z.boolean(),
  quietFrom: z.string().regex(TIME_RE),
  quietTo: z.string().regex(TIME_RE),
  /** At most this many notifications per hour; the rest is folded into one summary. 0 = no limit. */
  maxPerHour: z.number().int().min(0).max(20),
  /** Extra reminders before an appointment (in addition to its own lead). */
  staggered: z.boolean(),
  stages: z.array(z.number().int().min(1).max(10080)).max(5),
  /** Reminders the user set come back ("Noch offen: …") until answered with "Erledigt" or "Später". */
  followUp: z.boolean(),
  /** Minutes between two repeats. */
  repeatMinutes: z.number().int().min(5).max(240),
  /** At most this many repeats per reminder; then it stays in the notification centre. */
  repeatMax: z.number().int().min(1).max(20),
  /** Remembered "Erinnern" choice of the appointment editor (minutes before); null = none. Only preselects, never switches anything on. */
  eventLead: z.number().int().min(0).max(10080).nullable(),
  /**
   * „Losgehen“: for an appointment with a travel time („Wegzeit“) one notice „Zeit zum Losgehen“ and, until then, a
   * waiting line („Bis zum Losgehen … · passt noch rein“). Only appointments with a travel time take part.
   */
  leaveHint: z.boolean(),
  /** Minutes added to the travel time before the notice (shoes, keys, finding the bus stop). */
  leaveBuffer: z.number().int().min(0).max(60),
  /**
   * „Backup sichern“ in „Jetzt wichtig“ of the browser app when nothing else keeps a copy (`core/backup/reminder.ts`).
   */
  backupHint: z.boolean(),
  /** Calm note when notifications are not allowed: appointment editor and quick-capture reminder toast. */
  leadHint: z.boolean(),
  /**
   * Per module and channel switch-off of its notifications: `{ [moduleId]: { center?: false, alert?: false } }`.
   * Absent = on. `center` is the bell list, `alert` the notice at the due time (system or card).
   */
  notifyChannels: z.record(
    z.string(),
    z.object({ center: z.boolean().optional(), alert: z.boolean().optional() }),
  ),
  /** One notification in the morning that lists today's ToDos. */
  todoDigest: z.boolean(),
  todoDigestTime: z.string().regex(TIME_RE),
  /** Show reminders as a card on their own while the app is open (default off: the notification centre serves them on demand). */
  inAppPrompt: z.boolean(),
  /** Where the automatic card appears. */
  inAppPosition: z.enum(['top', 'bottom']),
  /** Seconds until the card hides itself (the reminder stays open in the centre); 0 = until answered. */
  inAppSeconds: z.number().int().min(0).max(120),
  /** "Woran war ich?" card on the home screen after a longer break. */
  resumeCard: z.boolean(),
  /** Quick capture: unclear text is saved as a ToDo in the inbox instead of asking where it goes. */
  captureNoQuestion: z.boolean(),
  /** The search remembers recent searches and opened results (device-local). */
  searchHistory: z.boolean(),
  /** Recurring ToDos show "n in Folge" (with a rest day, never a loss). */
  streaks: z.boolean(),
  /** A positive look at the week in the "Jetzt dran" widget. */
  weekReview: z.boolean(),
  /** Planner: on Mondays one quiet text link „Woche prüfen“ in the planner's head (dismissable per week). */
  weekCheck: z.boolean(),
  /** Planner: one quiet line on today's sheet while something of a passed day is still open („Noch offen“). */
  openLine: z.boolean(),
  /** In the evening: "Tag abschließen" moves what is left to tomorrow. */
  eveningWrapUp: z.boolean(),
  /**
   * Planner: one soft notification „Rest verteilen?“ at 20:00 (before the quiet hours) while today still holds
   * something; once a day, never repeated, no count. Off by default (use case „Wochenende retten“, F3).
   */
  restReminder: z.boolean(),
});
export type FocusSettings = z.infer<typeof focusSettingsSchema>;

/** Evenings start at this hour (local): „Tag abschließen“ and the planner's „Rest verteilen“ (`eveningWrapUp`). */
export const EVENING_HOUR = 17;

export const DEFAULT_FOCUS: FocusSettings = {
  nextOne: true,
  dayPlan: true,
  planLimit: 3,
  calmAttention: true,
  moduleNow: false,
  timeToNext: true,
  focusMinutes: 25,
  focusSound: false,
  focusIndicator: true,
  quietHours: true,
  quietFrom: '22:00',
  quietTo: '07:00',
  maxPerHour: 3,
  staggered: false,
  stages: [60, 10],
  followUp: true,
  repeatMinutes: 30,
  repeatMax: 6,
  eventLead: null,
  leaveHint: true,
  leaveBuffer: 10,
  backupHint: true,
  leadHint: true,
  notifyChannels: {},
  todoDigest: true,
  todoDigestTime: '09:00',
  inAppPrompt: false,
  inAppPosition: 'top',
  inAppSeconds: 0,
  resumeCard: true,
  captureNoQuestion: true,
  searchHistory: true,
  streaks: false,
  weekReview: false,
  weekCheck: false,
  openLine: true,
  eveningWrapUp: true,
  restReminder: false,
};

/** Live settings; the defaults while loading, so a widget never waits on them. */
export function useFocusSettings(): readonly [
  FocusSettings,
  (patch: Partial<FocusSettings>) => Promise<void>,
] {
  const [values, patch] = useSettings(FOCUS_SCOPE, focusSettingsSchema, DEFAULT_FOCUS);
  return [values ?? DEFAULT_FOCUS, patch] as const;
}

export const getFocusSettings = (): Promise<FocusSettings> =>
  getSettings(FOCUS_SCOPE, focusSettingsSchema, DEFAULT_FOCUS);

export const patchFocusSettings = (patch: Partial<FocusSettings>): Promise<void> =>
  setSettings(FOCUS_SCOPE, patch, DEFAULT_FOCUS);
