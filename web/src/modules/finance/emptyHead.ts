import type { FreeResult } from './free';
import type { Transaction } from './schema';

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

/**
 * QA 8 G1: no balance entered yet (`free.noBalance`) – the head draws no figure ("67,20 € fehlen" would only count what
 * went out); the block "Noch frei" and the card "Geld" say one sentence and offer "Kontostand eintragen". `free` is
 * the main currency's result (none while another currency is shown).
 */
export function asksForBalance(free: FreeResult | undefined): boolean {
  return !!free && free.noBalance && free.state !== 'noAccount' && free.state !== 'waiting';
}

/** The account "Kontostand eintragen" opens: the first counting one with bookings, else the first counting one. */
export function balanceAccountId(
  free: FreeResult,
  txs: readonly Pick<Transaction, 'accountId'>[],
): string | undefined {
  const ids = free.parts.spendable.map((p) => p.accountId);
  return ids.find((id) => txs.some((x) => x.accountId === id)) ?? ids[0];
}
