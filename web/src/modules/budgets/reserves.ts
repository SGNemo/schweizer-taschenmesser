/**
 * Contribution `reserves` (finance & saving, CONCEPT §9): goal money that lies on an account. Package 1 returns
 * nothing (goals name no account yet); package 3 lists every goal with `accountId`. Never reads `freeToSpend()`.
 */
import type { ReservesSource } from '@/core/modules/types';

const source: ReservesSource = {
  list: () => Promise.resolve([]),
};

export default source;
