import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import { availableManifests } from '@/core/modules/available';
import { DEFAULT_CURRENCY, sumMinor } from '@/core/money';
import { endOfMonthStr, today } from '@/core/time/dates';
// Sanctioned cross-module read access (see CLAUDE.md): only the public.ts of these two modules.
import { listOpenInvoices } from '@/modules/invoices/public';
import { listSubscriptionCharges } from '@/modules/subscriptions/public';
import { accountRepo, categoryRepo, transactionRepo } from './repo';
import { balances, currenciesOf, seriesAnchor, seriesAnchors, sortAccounts } from './logic';
import type { FreeInput, FreeResult } from './free';
import { freeInputOf, freeOf, loadFreeExtras } from './freeData';
import { buildForecast, horizonEnd, type Forecast, type ForecastHorizon } from './forecast';
import type { FinanceData } from './types';

/** All finance data in one live query; personal-scale data volumes make this cheap. */
export function useFinanceData(): FinanceData | undefined {
  // Shared: the finance page, its tabs and the home balance widget read the same bookings once.
  return useSharedLiveQuery('finance|data', async (): Promise<FinanceData> => {
    const [accounts, categories, txs] = await Promise.all([
      accountRepo.active().toArray(),
      categoryRepo.active().toArray(),
      transactionRepo.active().toArray(),
    ]);
    return { accounts: sortAccounts(accounts), categories, txs };
  });
}

/**
 * "Noch frei" for components: gathers the inputs (`freeData.ts`) and calls `free.ts`, live. `undefined` while loading.
 * The card, the sheet, the finance head and (from package 2) "Geht das?" all read this one result.
 */
export function useFree(): { input: FreeInput; free: FreeResult } | undefined {
  const day = today();
  // The bookings come from the shared finance query (read once for every finance view); only the small extras
  // (charges, open invoices, reserves, week start) have their own live query.
  const data = useFinanceData();
  const currency = data ? (currenciesOf(data.accounts)[0] ?? DEFAULT_CURRENCY) : undefined;
  const extras = useSharedLiveQuery(
    `finance|free-extras|${day}|${currency ?? ''}`,
    async () => (currency ? loadFreeExtras(day, currency) : undefined),
    preloadReserves,
  );
  return useMemo(() => {
    if (!data || !extras) return undefined;
    const input = freeInputOf(day, data, extras);
    return { input, free: freeOf(input) };
  }, [data, extras, day]);
}

/** The lazy `reserves` sources load before the live query starts, so it runs with them cached. */
const preloadReserves = () =>
  Promise.all(availableManifests().map((m) => m.contributions?.reserves?.()));

/**
 * What still goes out until the end of the month, as counts for the context line of the net worth ("Vermögen"): open
 * invoices and subscriptions with a charge from today on, both in `currency`. Counts only: the line carries no amount.
 * Every open invoice counts, whatever its due date; a module that is switched off counts nothing.
 */
export function useOpenUntilMonthEnd(
  currency: string = DEFAULT_CURRENCY,
): { invoices: number; subscriptions: number; invoicesOn: boolean; subsOn: boolean } | undefined {
  // A module that is switched off counts nothing; the number always counts both (one formula, CONCEPT §8).
  const states = useModuleStates();
  const invoicesOn = Boolean(states?.invoices);
  const subsOn = Boolean(states?.subscriptions);
  const day = today();
  return useLiveQuery(async () => {
    const [invoices, charges] = await Promise.all([
      invoicesOn ? listOpenInvoices() : [],
      subsOn ? listSubscriptionCharges(day, endOfMonthStr(day), currency) : [],
    ]);
    return {
      invoices: invoices.filter((i) => i.currency === currency).length,
      // A weekly subscription charges several times until the month's end and is still one subscription.
      subscriptions: new Set(charges.map((c) => c.subscriptionId)).size,
      invoicesOn,
      subsOn,
    };
  }, [invoicesOn, subsOn, day, currency]);
}

/** Balance per data read and day: the page, its tabs and the forecast ask for it several times per render. */
const balanceCache = new WeakMap<FinanceData, { day: string; value: number }>();

export function totalBalance(data: FinanceData | undefined): number | undefined {
  if (!data) return undefined;
  const day = today();
  const hit = balanceCache.get(data);
  if (hit?.day === day) return hit.value;
  const value = sumMinor(balances(data.accounts, data.txs, day).values());
  balanceCache.set(data, { day, value });
  return value;
}

/**
 * The outlook for the shown accounts: today's balance plus repeating bookings, subscription charges
 * and open invoices until the end of the horizon. Parts of disabled modules are left out.
 */
export function useForecast(
  data: FinanceData | undefined,
  currency: string,
  horizon: ForecastHorizon,
): Forecast | undefined {
  const states = useModuleStates();
  const subsOn = Boolean(states?.subscriptions);
  const invoicesOn = Boolean(states?.invoices);
  const day = today();
  const to = horizonEnd(day, horizon);
  const extra = useLiveQuery(async () => {
    const [charges, invoices] = await Promise.all([
      subsOn ? listSubscriptionCharges(day, to, currency) : [],
      invoicesOn ? listOpenInvoices() : [],
    ]);
    return { charges, invoices: invoices.filter((i) => i.currency === currency) };
  }, [subsOn, invoicesOn, day, to, currency]);
  // Once per data read, not on every render of the card.
  return useMemo(() => {
    if (!data || !extra) return undefined;
    const anchors = seriesAnchors(data.txs);
    return buildForecast({
      balanceMinor: totalBalance(data) ?? 0,
      today: day,
      to,
      repeatHeads: data.txs
        .filter((x) => x.repeat && !x.transferId)
        .map((x) => ({ ...x, anchor: seriesAnchor(x, anchors) })),
      subscriptionCharges: extra.charges,
      openInvoices: extra.invoices,
    });
  }, [data, extra, day, to]);
}
