/**
 * The daily check-in (gap review 2026-12-13, package 4): an optional morning line in today's room asks two things –
 * „Medikament genommen?“ (only with its own switch) and „Energie heute“ – and gives one calm tip. With little energy the
 * planner counts with a share of today's time (`lowEnergyShare`), so every proposal (a run, „Rest verteilen“, „Tage
 * einteilen“) lays less on today; the stored day rows never change.
 *
 * Health data stays on this device: the answer lives in `_meta` (`planner.checkIn`, never synced, not in a backup or a
 * bug report), only today's answer is kept (the next one overwrites it, no history), the planner has no `aiSchema`, and
 * the plan as chat context (`chatContext.ts`) is built without it. Pure apart from the two `_meta` calls.
 */
import { z } from 'zod';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { DATE_RE } from '@/core/time/dates';
import type { PlannerSettings } from './settings';

/** Device-local: today's answer (one object, overwritten each day). */
export const CHECK_IN_KEY = 'planner.checkIn';

export const ENERGY_LEVELS = ['low', 'mid', 'high'] as const;
export type Energy = (typeof ENERGY_LEVELS)[number];
/** „Ja“ · „Noch nicht“ · „Heute keins“. */
export const MEDS_ANSWERS = ['taken', 'later', 'none'] as const;
export type Meds = (typeof MEDS_ANSWERS)[number];

const checkInSchema = z.object({
  date: z.string().regex(DATE_RE),
  energy: z.enum(ENERGY_LEVELS).optional(),
  meds: z.enum(MEDS_ANSWERS).optional(),
  /** „Heute nicht“: the line goes for today, nothing is asked. */
  skipped: z.literal(true).optional(),
});
export type CheckIn = z.infer<typeof checkInSchema>;

type CheckInSettings = Pick<PlannerSettings, 'checkIn' | 'checkInMeds' | 'lowEnergyShare'>;

/** A stored value read back; anything unreadable is no check-in. */
export function readCheckIn(raw: unknown): CheckIn | undefined {
  const r = checkInSchema.safeParse(raw);
  return r.success ? r.data : undefined;
}

/** Today's check-in, or `undefined` (none, another day's, unreadable). */
export function checkInOf(raw: unknown, day: string): CheckIn | undefined {
  const c = readCheckIn(raw);
  return c?.date === day ? c : undefined;
}

/** Is the check-in switched on? Off by default: nothing is asked unless the person chose it. */
export const checkInOn = (settings: CheckInSettings): boolean => settings.checkIn === true;

/** Does the room offer the check-in today? On, and nothing answered or skipped today. */
export function checkInOffered(settings: CheckInSettings, raw: unknown, day: string): boolean {
  return checkInOn(settings) && !checkInOf(raw, day);
}

/** The share of today's time the planner counts with (0.5 … 1); `undefined` = the whole time. */
export function energyShare(
  settings: CheckInSettings,
  raw: unknown,
  day: string,
): number | undefined {
  if (!checkInOn(settings)) return undefined;
  const c = checkInOf(raw, day);
  if (c?.energy !== 'low') return undefined;
  const pct = Number(settings.lowEnergyShare ?? DEFAULT_LOW_SHARE);
  return pct > 0 && pct < 100 ? pct / 100 : undefined;
}

/** The energy of a day for the board and the run: `{ date, share }`, or nothing. */
export function dayEnergy(
  settings: CheckInSettings,
  raw: unknown,
  day: string,
): { date: string; share: number } | undefined {
  const share = energyShare(settings, raw, day);
  return share === undefined ? undefined : { date: day, share };
}

export const DEFAULT_LOW_SHARE = '60';

/** Minutes with a share applied, on 5 minutes (the board's grain); never below 0. */
export const withShare = (min: number, share: number): number =>
  Math.max(0, Math.round((min * share) / 5) * 5);

/** Stores today's answer on this device (overwrites the last one). */
export async function storeCheckIn(c: CheckIn): Promise<void> {
  await setMeta(CHECK_IN_KEY, c);
}

/** Today's answer as stored, read once (the run and the „Heute“ card). */
export const loadCheckIn = (): Promise<unknown> => getMeta<unknown>(CHECK_IN_KEY);
