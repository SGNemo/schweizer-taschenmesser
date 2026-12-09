import { getMeta, setMeta } from '@/core/db/metaKv';
import { currencyOf, formatMoney } from '@/core/money';
import { getSettings } from '@/core/settings/settings';
import { daysBetween, formatDay } from '@/core/time/dates';
import type { AttentionSource } from '@/core/modules/types';
import { t } from '@/strings';
import { recentIncrease } from './logic';
import { subscriptionRepo } from './repo';
import { settings } from './settings';

/** `_meta`: per price rise the day it was first noticed (`<subscription id>:<date>` → 'YYYY-MM-DD'). */
export const PRICE_HINTS_KEY = 'subscriptions.priceHints';
/** A rise older than this is history, not news: it is never announced. */
const FRESH_DAYS = 30;
/** A noticed rise stays under "Jetzt wichtig" this many days, then never comes back. */
const SHOW_DAYS = 3;

/** The first-sight write still waiting to run (tests await it). */
let pending: Promise<void> = Promise.resolve();

/**
 * Remembers the first sight of these rises on this device. Never call it inside a Dexie `liveQuery`:
 * "Jetzt wichtig" runs the source in one, and a write there throws (the whole source fails).
 */
export async function rememberPriceHints(keys: readonly string[], day: string): Promise<void> {
  if (keys.length === 0) return;
  const seen = (await getMeta<Record<string, string>>(PRICE_HINTS_KEY)) ?? {};
  const fresh = keys.filter((key) => !seen[key]);
  if (fresh.length === 0) return;
  for (const key of fresh) seen[key] = day;
  await setMeta(PRICE_HINTS_KEY, seen);
}

/**
 * Runs the write on a later macrotask: Dexie tracks the liveQuery context across awaits and
 * microtasks, but not across `setTimeout`, so the write runs outside the query (QA 8, R4).
 */
function rememberLater(keys: readonly string[], day: string): void {
  if (keys.length === 0) return;
  pending = pending.then(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(() => {
          rememberPriceHints(keys, day)
            .catch((e: unknown) => console.warn('[subscriptions] price hint not remembered', e))
            .finally(resolve);
        }, 0);
      }),
  );
}

/** Resolves once every first-sight write queued so far has run. */
export function priceHintsSettled(): Promise<void> {
  return pending;
}

/**
 * One calm notice per price rise ("Netflix kostet jetzt 14,99 € statt 12,99 €"): shown from the day
 * the app first sees it for a few days, never again afterwards, off with the subscriptions setting.
 * Not red and not accent: it is information, not a deadline and nothing to do today (so it folds).
 */
const source: AttentionSource = async ({ today }) => {
  const prefs = await getSettings('module.subscriptions', settings.schema, settings.defaults);
  if (prefs.priceHint === false) return [];
  const subs = (await subscriptionRepo.active().toArray()).filter((s) => s.active);
  const seen = (await getMeta<Record<string, string>>(PRICE_HINTS_KEY)) ?? {};
  const unseen: string[] = [];
  const items: Awaited<ReturnType<AttentionSource>> = [];
  for (const sub of subs) {
    const rise = recentIncrease(sub.priceHistory ?? [], today, FRESH_DAYS);
    if (!rise) continue;
    const key = `${sub.id}:${rise.date}`;
    // Read only: an unseen rise counts as first seen today; the write happens after the query.
    const firstSeen = seen[key] ?? today;
    if (!seen[key]) unseen.push(key);
    if (daysBetween(firstSeen, today) >= SHOW_DAYS) continue;
    const currency = currencyOf(sub);
    items.push({
      id: `subscriptions:price:${key}`,
      tone: 'warning',
      icon: 'repeat',
      foldSummary: t.attention.priceFold,
      title: t.attention.subscriptionPrice(
        sub.name,
        formatMoney(rise.fromMinor, currency),
        formatMoney(rise.toMinor, currency),
      ),
      detail: t.attention.subscriptionPriceSince(formatDay(rise.date, 'd. MMM')),
      to: '/subscriptions',
      rank: 2,
    });
  }
  rememberLater(unseen, today);
  return items;
};

export default source;
