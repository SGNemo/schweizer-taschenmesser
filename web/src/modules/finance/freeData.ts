/**
 * Gathers the inputs of `free.ts` (accounts, bookings, subscription charges, open invoices, goal reserves, week start)
 * and computes the result. The hook `useFree()` (summary.ts), `public.ts` `freeToSpend()`, `aiComputed.ts` and the
 * income settle (income.ts) all read through here, so every figure is the same.
 */
import { activeManifests, collectReserves } from '@/core/modules/contributions';
import { loadModuleStates } from '@/core/modules/activation';
import { CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE } from '@/core/settings/core';
import { getSettings } from '@/core/settings/settings';
import { addDaysStr } from '@/core/time/dates';
// Sanctioned cross-module read access (see CLAUDE.md): only the public.ts of these two modules.
import { listOpenInvoices } from '@/modules/invoices/public';
import { listSubscriptionCharges } from '@/modules/subscriptions/public';
import { computeFree, type FreeInput, type FreeResult } from './free';
import { currenciesOf, sortAccounts } from './logic';
import { accountRepo, transactionRepo } from './repo';

/** Charges this far ahead cover every horizon (the longest is one month after an early income). */
const CHARGES_AHEAD = 70;

export async function loadFreeInput(day: string): Promise<FreeInput> {
  const [accountRows, txs, states, core] = await Promise.all([
    accountRepo.active().toArray(),
    transactionRepo.active().toArray(),
    loadModuleStates(),
    getSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE),
  ]);
  const accounts = sortAccounts(accountRows);
  const currency = currenciesOf(accounts)[0]!;
  const [charges, invoices, reserves] = await Promise.all([
    states.subscriptions
      ? listSubscriptionCharges(addDaysStr(day, -3), addDaysStr(day, CHARGES_AHEAD), currency)
      : [],
    states.invoices ? listOpenInvoices() : [],
    collectReserves({ today: day }, activeManifests(states)),
  ]);
  return {
    today: day,
    weekStart: core.weekStart === 'sun' ? 7 : 1,
    accounts,
    txs,
    charges,
    invoices,
    reserves,
    currency,
  };
}

export async function loadFree(day: string): Promise<{ input: FreeInput; free: FreeResult }> {
  const input = await loadFreeInput(day);
  return { input, free: computeFree(input) };
}
