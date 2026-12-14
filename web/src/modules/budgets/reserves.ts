/**
 * Contribution `reserves` (finance & saving, CONCEPT §9, hand-off 03): one reserve per goal whose money lies on a
 * named account (not „Woanders“, not unanswered), the amount saved so far. Finance's `free.ts` keeps only those on an
 * account that counts and exists, in the main currency. Never reads `freeToSpend()` (no circle).
 */
import type { Reserve, ReservesSource } from '@/core/modules/types';
import { currencyOf } from '@/core/money';
import { depositRepo, goalRepo } from './repo';
import { ELSEWHERE, type Deposit, type Goal } from './schema';

/** Pure: the reserves of these goals and deposits. */
export function reservesOf(
  goals: readonly (Goal & { id: string })[],
  deposits: readonly Pick<Deposit, 'goalId' | 'amountMinor'>[],
): Reserve[] {
  const saved = new Map<string, number>();
  for (const d of deposits) saved.set(d.goalId, (saved.get(d.goalId) ?? 0) + d.amountMinor);
  return goals
    .filter((g) => g.accountId && g.accountId !== ELSEWHERE)
    .map((g) => ({
      goalId: g.id,
      accountId: g.accountId,
      amountMinor: Math.max(0, saved.get(g.id) ?? 0),
      currency: currencyOf(g),
    }));
}

const source: ReservesSource = {
  async list() {
    const [goals, deposits] = await Promise.all([
      goalRepo.active().toArray(),
      depositRepo.active().toArray(),
    ]);
    return reservesOf(goals, deposits);
  },
};

export default source;
