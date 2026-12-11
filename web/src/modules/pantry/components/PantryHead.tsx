import { HeroFigure, HeroSlot } from '@/ui/identity';
import { PHONE_QUERY } from '@/ui/Patterns';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { PLACES, type Place } from '../schema';
import { tPantry } from '@/strings.pantry';

export type ShelfCounts = Record<
  Place,
  { items: number; expired: number; soon: number; low: number }
>;

/**
 * Head of the pantry (Identity 4.0): the count as the figure with one context line (expired, soon, low in words).
 * The places follow below as the page's own sections.
 */
export function PantryHead({ counts }: { counts: ShelfCounts }) {
  const phone = useMediaQuery(PHONE_QUERY);
  const places = PLACES.filter((p) => counts[p].items > 0);
  if (places.length === 0) return null;
  const total = places.reduce((n, p) => n + counts[p].items, 0);
  const sum = (k: 'expired' | 'soon' | 'low') => places.reduce((n, p) => n + counts[p][k], 0);
  const detail =
    (phone ? tPantry.shelf.summaryShort : tPantry.shelf.summary)(
      sum('expired'),
      sum('soon'),
      sum('low'),
    ) || tPantry.shelf.summaryFine;
  return (
    <HeroSlot area="figure">
      <HeroFigure
        label={tPantry.shelf.figureLabel}
        value={String(total)}
        unit={tPantry.shelf.figureUnit}
        detail={detail}
        testId="pantry-total"
      />
    </HeroSlot>
  );
}
