import type { BoardDay } from './board';

/**
 * The sign "Wochenlast" (living scenes, package 8): the seven days of the band's week as loads 0…1, then the index of
 * today – one `number[]` (the kit's convention for `weekBars`). Load = `planned / usable`, capped at 1; a day off,
 * without load or already passed is 0 (the sign draws an outline stub – a passed day only holds what was left open,
 * and the page's band shows no bar for it either). An overrun is never more than a full bar, never red. Without
 * today in the week the index is left out (no dot); anything but seven days gives `null`.
 */
export function weekLoads(days: readonly BoardDay[]): number[] | null {
  if (days.length !== 7) return null;
  const at = days.findIndex((d) => d.isToday);
  const loads = days.map((d, i) =>
    (at >= 0 && i < at) || d.off || d.usable <= 0 || d.planned <= 0
      ? 0
      : Math.min(1, d.planned / d.usable),
  );
  return at >= 0 ? [...loads, at] : loads;
}
