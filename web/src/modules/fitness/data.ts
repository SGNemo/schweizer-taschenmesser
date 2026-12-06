import { useLiveQuery } from 'dexie-react-hooks';
import { notDeleted } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { formatMinutes, formatNumber } from '@/core/i18n/format';
import { useSettings } from '@/core/settings/settings';
import { t } from '@/strings';
import { catalogNames } from './catalog';
import { mealRepo, sessionRepo, templateRepo } from './repo';
import type { Exercise, Meal, Session, Template, WorkSet } from './schema';
import { DEFAULTS, settingsSchema, type FitnessSettings } from './settings';
import { tFitness } from '@/strings.fitness';

/** Sessions from `from` on (newest first); `undefined` while loading. */
export function useSessions(from?: string): Stored<Session>[] | undefined {
  return useLiveQuery(async () => {
    const all = from
      ? (await sessionRepo.table.where('date').aboveOrEqual(from).toArray()).filter(notDeleted)
      : await sessionRepo.active().toArray();
    return all.sort((a, b) =>
      `${b.date} ${b.time ?? ''}`.localeCompare(`${a.date} ${a.time ?? ''}`),
    );
  }, [from]);
}

/** Meals from `from` on (newest first); `undefined` while loading. */
export function useMeals(from?: string): Stored<Meal>[] | undefined {
  return useLiveQuery(async () => {
    const all = from
      ? (await mealRepo.table.where('date').aboveOrEqual(from).toArray()).filter(notDeleted)
      : await mealRepo.active().toArray();
    return all.sort((a, b) =>
      `${b.date} ${b.time ?? ''}`.localeCompare(`${a.date} ${a.time ?? ''}`),
    );
  }, [from]);
}

/** Saved templates by title (`undefined` while loading). */
export function useTemplates(): Stored<Template>[] | undefined {
  return useLiveQuery(
    async () =>
      (await templateRepo.active().toArray()).sort((a, b) => a.title.localeCompare(b.title)),
    [],
  );
}

/**
 * The module's stored settings (defaults filled in); `undefined` until they are read. Callers wait for
 * them instead of rendering from `DEFAULTS`: a switched-off kcal row or „Essen“ tab would flash.
 */
export function useFitnessSettings(): FitnessSettings | undefined {
  const [values] = useSettings('module.fitness', settingsSchema, DEFAULTS);
  return values as FitnessSettings | undefined;
}

/** The catalogue's exercise names in the UI language (suggestions; see `catalog.ts`). */
export const builtInExercises = (): string[] => catalogNames();

/** "3 × 8 · 60 kg" / "30 Min" for one exercise (without its name). */
export function exerciseDetail(e: Exercise): string {
  const parts: string[] = [];
  if (e.sets && e.reps) parts.push(t.fitness.line.setsReps(e.sets, e.reps));
  else if (e.sets) parts.push(t.fitness.line.sets(e.sets));
  else if (e.reps) parts.push(t.fitness.line.reps(e.reps));
  if (e.weightKg !== undefined) parts.push(t.fitness.line.weight(formatNumber(e.weightKg)));
  if (e.durationMin) parts.push(formatMinutes(e.durationMin));
  return parts.join(' · ');
}

/** One set: „8 × 60 kg“, „12 Wdh.“, with „Aufwärmen“ and its note. */
export function setDetail(s: WorkSet): string {
  const l = t.fitness.line;
  const main =
    s.reps && s.weightKg !== undefined
      ? `${s.reps} × ${l.weight(formatNumber(s.weightKg))}`
      : s.reps
        ? l.reps(s.reps)
        : s.weightKg !== undefined
          ? l.weight(formatNumber(s.weightKg))
          : '';
  return [main, s.warmup ? l.warmup : '', s.note ?? ''].filter(Boolean).join(' · ');
}

/** Every set of a row logged set by set („10 × 40 kg · Aufwärmen, 8 × 60 kg, …“), else its summary. */
export function setsDetail(e: Exercise): string {
  return e.log?.length ? e.log.map(setDetail).filter(Boolean).join(', ') : exerciseDetail(e);
}

/** Title of a session: its own, else its exercise names, else "Einheit". */
export function sessionTitle(s: Pick<Session, 'title' | 'exercises'>): string {
  if (s.title?.trim()) return s.title.trim();
  const names = s.exercises.map((e) => e.name);
  return names.length
    ? names.slice(0, 3).join(', ') + (names.length > 3 ? ' …' : '')
    : tFitness.untitled;
}

export const kcalText = (n: number): string => formatNumber(n);

/**
 * Today's kcal in words: "1.450 kcal von 2.200"; past the goal only "2.450 kcal · Ziel 2.200" – neutral,
 * never an overrun (no red, no "zu viel"). Without a goal just the sum.
 */
export function kcalLine(kcal: number, goal: number): string {
  const w = tFitness.widget;
  if (!goal) return w.kcal(kcalText(kcal));
  return kcal > goal
    ? w.kcalPastGoal(kcalText(kcal), kcalText(goal))
    : w.kcalOf(kcalText(kcal), kcalText(goal));
}
