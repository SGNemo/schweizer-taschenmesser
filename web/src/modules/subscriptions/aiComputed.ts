import { formatTotals } from '@/core/money';
import type { AiComputedResult } from '@/core/modules/types';
import { tAi } from '@/strings.ai';
import { pickTotals, totalsByCurrency } from './logic';
import { subscriptionRepo } from './repo';
import { tSubscriptions } from '@/strings.subscriptions';

export default async function compute(name: string): Promise<AiComputedResult | undefined> {
  if (name !== 'costs') return undefined;
  const subs = await subscriptionRepo.active().toArray();
  const sum = totalsByCurrency(subs);
  return {
    title: tSubscriptions.title,
    lines: [
      { label: tAi.computed.activeSubs, value: String(subs.filter((s) => s.active).length) },
      { label: tAi.computed.perMonth, value: formatTotals(pickTotals(sum, 'monthly')) },
      { label: tAi.computed.perYear, value: formatTotals(pickTotals(sum, 'yearly')) },
    ],
  };
}
