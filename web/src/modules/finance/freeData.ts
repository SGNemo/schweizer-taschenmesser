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

/** Everything but the accounts and bookings: charges, open invoices, goal reserves, week start. */
export type FreeExtras = Pick<FreeInput, 'charges' | 'invoices' | 'reserves' | 'weekStart'>;

export async function loadFreeExtras(day: string, currency: string): Promise<FreeExtras> {
  const [states, core] = await Promise.all([
    loadModuleStates(),
    getSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE),
  ]);
  const [charges, invoices, reserves] = await Promise.all([
    states.subscriptions
      ? listSubscriptionCharges(addDaysStr(day, -3), addDaysStr(day, CHARGES_AHEAD), currency)
      : [],
    states.invoices ? listOpenInvoices() : [],
    collectReserves({ today: day }, activeManifests(states)),
  ]);
  return { weekStart: core.weekStart === 'sun' ? 7 : 1, charges, invoices, reserves };
}

/** The input from accounts and bookings already read (the shared finance query) plus the extras. */
export function freeInputOf(
  day: string,
  data: Pick<FreeInput, 'accounts' | 'txs'>,
  extras: FreeExtras,
): FreeInput {
  const accounts = sortAccounts([...data.accounts]);
  return { today: day, accounts, txs: data.txs, currency: currenciesOf(accounts)[0]!, ...extras };
}

/** `free.ts` on an input: the one call site besides `loadFree` and the assistant's view. */
export const freeOf = (input: FreeInput): FreeResult => computeFree(input);

export async function loadFreeInput(day: string): Promise<FreeInput> {
  const [accountRows, txs] = await Promise.all([
    accountRepo.active().toArray(),
    transactionRepo.active().toArray(),
  ]);
  const currency = currenciesOf(sortAccounts(accountRows))[0]!;
  return freeInputOf(day, { accounts: accountRows, txs }, await loadFreeExtras(day, currency));
}

export async function loadFree(day: string): Promise<{ input: FreeInput; free: FreeResult }> {
  const input = await loadFreeInput(day);
  return { input, free: computeFree(input) };
}
