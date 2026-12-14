import { tFinance } from '@/strings.finance';

/**
 * Product names of the apps the plugin may list (`plugins/payment-notes` `Parsers.kt` ids): names, not texts, so the
 * same in every language (COPY §8 `finance.notes.apps`). An app joins the plugin's list only with its sample texts.
 */
const APP_NAMES: Readonly<Record<string, string>> = { wallet: 'Google Wallet', paypal: 'PayPal' };

/** The product name of an app of the list ("Google Wallet"); an id without a name stays as it is. */
export const appName = (id: string): string => APP_NAMES[id] ?? id;

/** „Google Wallet und PayPal“ / "Google Wallet and PayPal". */
export function joinApps(ids: readonly string[]): string {
  const names = ids.map(appName);
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} ${tFinance.notes.and} ${names.at(-1)}`;
}
