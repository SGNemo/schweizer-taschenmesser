export interface SplitResult {
  tip: number;
  sum: number;
  perPerson: number;
  /**
   * People who pay one cent more than `perPerson` so the shares add up to `sum` exactly
   * (100 over 3: 33.33 each, one person pays 33.34). Always 0 when rounding up.
   */
  extraCents: number;
}

/** Splits a bill (currency amount) over `people`, adds `tipPercent` and optionally rounds each share up. */
export function splitBill(
  total: number,
  people: number,
  tipPercent: number,
  roundUp: boolean,
): SplitResult | undefined {
  if (!Number.isFinite(total) || total < 0) return undefined;
  if (!Number.isInteger(people) || people < 1 || people > 1000) return undefined;
  if (!Number.isFinite(tipPercent) || tipPercent < 0) return undefined;
  const tip = Math.round(total * tipPercent) / 100;
  // Whole cents, so 33.000000001 never becomes 34 when rounded up and no cent gets lost.
  const sumCents = Math.round((total + tip) * 100);
  if (roundUp) {
    const perPerson = Math.ceil(Math.round(sumCents / people) / 100);
    return { tip, sum: perPerson * people, perPerson, extraCents: 0 };
  }
  const baseCents = Math.floor(sumCents / people);
  return {
    tip,
    sum: sumCents / 100,
    perPerson: baseCents / 100,
    extraCents: sumCents - baseCents * people,
  };
}
