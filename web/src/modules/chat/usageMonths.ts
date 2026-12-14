/** Cloud use per calendar month for the chat settings' overview (from `_aiUsage`, stage `cloud`). */
import { totalsByStage, type StageTotals, type UsageRow } from '@/core/ai/usage';

export interface MonthUsage extends StageTotals {
  /** Local calendar month, `YYYY-MM`. */
  month: string;
}

export const monthOf = (at: number): string => {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * Cloud answers, tokens and cost per month, newest first, at most `limit` months. Only months with a cloud answer;
 * failed attempts, cache hits, rule and local answers are not counted (they cost nothing).
 */
export function cloudByMonth(rows: readonly UsageRow[], limit = 6): MonthUsage[] {
  const byMonth = new Map<string, UsageRow[]>();
  for (const r of rows) {
    const key = monthOf(r.at);
    const list = byMonth.get(key);
    if (list) list.push(r);
    else byMonth.set(key, [r]);
  }
  return [...byMonth.entries()]
    .map(([month, list]) => ({ month, ...totalsByStage(list).cloud }))
    .filter((m) => m.answers > 0)
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0))
    .slice(0, limit);
}
