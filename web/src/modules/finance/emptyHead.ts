import type { FreeResult } from './free';

/**
 * QA round 7 E4: an account, no booking, nothing coming up and nothing on the accounts – the head's figure would only be
 * a big "0,00 €". The empty state (one sentence, one button) carries the page alone then. With money on an account, a
 * charge, an invoice or a reserve the figure has a base and stays. `free` is the main currency's result (none while
 * another currency is shown: its balance, in cents, decides).
 */
export function headFigureHasNoBase(
  firstUse: boolean,
  free: FreeResult | undefined,
  balanceMinor: number | undefined,
): boolean {
  if (!firstUse) return false;
  if (!free) return balanceMinor === 0;
  return (
    free.state !== 'noAccount' &&
    free.spendableMinor === 0 &&
    free.goingMinor === 0 &&
    free.reservedMinor === 0
  );
}
