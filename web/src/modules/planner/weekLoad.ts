import type { BoardDay } from './board';

/**
 * The sign "Wochenlast" (living scenes, package 8): the seven days of the band's week as loads 0…1, then the index of
 * today – one `number[]` (the kit's convention for `weekBars`). Load = `planned / usable`, capped at 1; a day off or
 * without load is 0 (the sign draws an outline stub). An overrun is never more than a full bar, never red. Anything
 * but seven days gives `null` (the card keeps its mark).
 */
export function weekLoads(days: readonly BoardDay[]): number[] | null {
  if (days.length !== 7) return null;
  const loads = days.map((d) =>
    d.off || d.usable <= 0 || d.planned <= 0 ? 0 : Math.min(1, d.planned / d.usable),
  );
  return [
    ...loads,
    Math.max(
      0,
      days.findIndex((d) => d.isToday),
    ),
  ];
}
