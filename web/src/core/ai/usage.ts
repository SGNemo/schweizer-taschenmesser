/**
 * Accounting of model calls, per provider: one row per call that reached a provider (successful
 * or failed) plus one zero-token row per cache hit. The router reads it for its local limits
 * (requests per day, cost per month), the settings show it as statistics.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { now } from '@/core/time/now';
import { supportsEffort } from './providers/claude';
import type { Price } from './providers/presets';
import type { Effort } from './providers/types';

export interface UsageRow {
  id?: number;
  at: number;
  /** Id of the provider entry (or `claude`/`ollama` in rows written before Phase 12). */
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  /** Absent in older rows = `ok`. */
  outcome?: 'ok' | 'error';
  errorCode?: string;
  /** An earlier provider had failed; this one answered instead. */
  viaFallback?: boolean;
  /** USD, computed with the provider's price at the time of the call. */
  costUsd?: number;
  /** Which stage produced the answer; absent in older rows (model calls and cache hits). */
  stage?: 'rule' | 'local' | 'cloud' | 'cache';
  /** The provider reported no token figures for this answer; its tokens are 0 placeholders. */
  unmetered?: true;
}

export interface UsageTotals {
  /** Model calls that produced an answer (cache hits and failures excluded). */
  requests: number;
  cacheHits: number;
  errors: number;
  fallbacks: number;
  inputTokens: number;
  outputTokens: number;
  /** USD, only for calls with a known price; undefined when nothing is priced. */
  costUsd?: number;
}

interface PriceRow {
  match: RegExp;
  /** USD per million tokens. */
  input: number;
  output: number;
  /** Cache reads cost this share of the input price (per model, from Anthropic's price sheet). */
  cacheRead: number;
  longContext?: Price['longContext'];
}

/**
 * USD per million tokens for models we know when the provider has no price set. Order matters: the
 * first match wins, so specific versions come before their family. Mythos is priced like the
 * matching Fable. `(?:$|-)` keeps `5-1` from matching `5-10`.
 */
const PRICES: PriceRow[] = [
  { match: /^claude-(?:fable|mythos)-5-2(?:$|-)/, input: 8, output: 40, cacheRead: 0.025 },
  { match: /^claude-(?:fable|mythos)-5-1(?:$|-)/, input: 10, output: 50, cacheRead: 0.025 },
  { match: /^claude-(?:fable|mythos)-5/, input: 10, output: 50, cacheRead: 0.1 },
  { match: /^claude-opus-5-5(?:$|-)/, input: 4, output: 20, cacheRead: 0.05 },
  { match: /^claude-opus-5/, input: 5, output: 25, cacheRead: 0.1 },
  { match: /^claude-sonnet-5-5(?:$|-)/, input: 2, output: 10, cacheRead: 0.05 },
  { match: /^claude-sonnet-5/, input: 2, output: 10, cacheRead: 0.1 },
  {
    // Haiku 5.5: prompts up to 100 000 input tokens at the low price, longer ones at the higher one.
    match: /^claude-haiku-5/,
    input: 0.1,
    output: 0.5,
    cacheRead: 0.1,
    longContext: { aboveInputTokens: 100_000, inputPerMTok: 0.5, outputPerMTok: 2.5 },
  },
  { match: /^claude-haiku-4-5/, input: 1, output: 5, cacheRead: 0.1 },
  { match: /^claude-sonnet-4/, input: 3, output: 15, cacheRead: 0.1 },
  { match: /^claude-opus-4-(?:[5-9]|\d{2})/, input: 5, output: 25, cacheRead: 0.1 },
  { match: /^claude-opus-4/, input: 15, output: 75, cacheRead: 0.1 },
];
/**
 * A Claude model the table does not know (newer family, preview): priced high on purpose, so the
 * user's monthly limit holds rather than being undercounted. The real price is in the Console.
 */
const UNKNOWN_CLAUDE: PriceRow = { match: /^claude-/, input: 15, output: 75, cacheRead: 0.1 };

const isClaude = (model: string): boolean => /^claude-/.test(model);

const priceRow = (model: string): PriceRow | undefined =>
  PRICES.find((x) => x.match.test(model)) ?? (isClaude(model) ? UNKNOWN_CLAUDE : undefined);

/** Built-in price of a model chosen per request (chat agent options); undefined = not priced. */
export function modelPrice(model: string): Price | undefined {
  const p = priceRow(model);
  if (!p) return undefined;
  return {
    inputPerMTok: p.input,
    outputPerMTok: p.output,
    ...(p.longContext ? { longContext: p.longContext } : {}),
  };
}

/** Claude's 5-minute cache: writes cost 125 % of the input price. */
const CLAUDE_CACHE_WRITE = 1.25;
/**
 * Models that are not Claude (OpenAI-compatible, unknown): their cache prices vary by provider, so
 * we assume a deliberately conservative 50 % for reads and no surcharge for writes. An estimate.
 */
const OTHER_CACHE_READ = 0.5;
const OTHER_CACHE_WRITE = 1;

/** Share of the input price for cache reads and writes, by model (also when the price is explicit). */
function cacheMultipliers(model: string): { read: number; write: number } {
  if (!isClaude(model)) return { read: OTHER_CACHE_READ, write: OTHER_CACHE_WRITE };
  return { read: priceRow(model)?.cacheRead ?? 0.1, write: CLAUDE_CACHE_WRITE };
}

/**
 * Estimated USD of one call. `inputTokens` includes cached ones; `price` (the provider entry's or a
 * per-chat model's) wins over the built-in table, the cache multipliers always come from the model.
 */
export function estimateCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number,
  price?: Price,
  cache: { readTokens?: number; writeTokens?: number } = {},
): number | undefined {
  const p = price ?? modelPriceOfTable(model);
  if (!p) return undefined;
  const long = p.longContext && inputTokens > p.longContext.aboveInputTokens ? p.longContext : p;
  const m = cacheMultipliers(model);
  const read = cache.readTokens ?? 0;
  const write = cache.writeTokens ?? 0;
  const plain = Math.max(0, inputTokens - read - write);
  const input = plain + read * m.read + write * m.write;
  return (input * long.inputPerMTok + outputTokens * long.outputPerMTok) / 1_000_000;
}

/** The table's price only (no high fallback for unknown Claude models, as before). */
function modelPriceOfTable(model: string): Price | undefined {
  return PRICES.some((x) => x.match.test(model)) ? modelPrice(model) : undefined;
}

/** Rough cost class of a model, by its OUTPUT price per million tokens. */
export type CostTier = 'low' | 'medium' | 'high' | 'top' | 'unknown';

/**
 * Cost class of a price by its output price per MTok: `< 2` low, `< 15` medium, `< 30` high, else
 * top; no price → unknown.
 */
export function costTier(price?: Price): CostTier {
  if (!price) return 'unknown';
  const out = price.outputPerMTok;
  if (out < 2) return 'low';
  if (out < 15) return 'medium';
  if (out < 30) return 'high';
  return 'top';
}

/**
 * The effort a model uses on its own when a request sets none: `medium` for Opus 5.5 and Haiku 5.5,
 * `high` for every other Claude model that supports effort; undefined for models that are not Claude
 * or do not support effort.
 */
export function defaultEffort(model: string): Effort | undefined {
  if (!isClaude(model) || !supportsEffort(model)) return undefined;
  return /^claude-(?:opus|haiku)-5-5(?:$|-)/.test(model) ? 'medium' : 'high';
}

const table = (database: TaschenmesserDB) => database.table<UsageRow, number>('_aiUsage');

export async function recordUsage(
  row: Omit<UsageRow, 'id' | 'at'>,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  await table(database).add({ ...row, at: now() });
}

const emptyTotals = (): UsageTotals => ({
  requests: 0,
  cacheHits: 0,
  errors: 0,
  fallbacks: 0,
  inputTokens: 0,
  outputTokens: 0,
});

/** Rule and local-model answers cost nothing and are not model calls of a provider. */
const isFree = (r: UsageRow): boolean => r.stage === 'rule' || r.stage === 'local';

function add(totals: UsageTotals, r: UsageRow): void {
  if (isFree(r)) return;
  if (r.cacheHit) {
    totals.cacheHits += 1;
    return;
  }
  if (r.outcome === 'error') {
    totals.errors += 1;
    return;
  }
  totals.requests += 1;
  if (r.viaFallback) totals.fallbacks += 1;
  if (r.unmetered) return;
  totals.inputTokens += r.inputTokens;
  totals.outputTokens += r.outputTokens;
  const cost = r.costUsd ?? estimateCostUsd(r.model, r.inputTokens, r.outputTokens);
  if (cost !== undefined) totals.costUsd = (totals.costUsd ?? 0) + cost;
}

export function totalsOf(rows: UsageRow[]): UsageTotals {
  const totals = emptyTotals();
  for (const r of rows) add(totals, r);
  return totals;
}

/** Statistics per provider id (cache hits are not attributed to a provider). */
export function totalsByProvider(rows: UsageRow[]): Map<string, UsageTotals> {
  const byProvider = new Map<string, UsageTotals>();
  for (const r of rows) {
    if (r.cacheHit || isFree(r)) continue;
    const totals = byProvider.get(r.provider) ?? emptyTotals();
    add(totals, r);
    byProvider.set(r.provider, totals);
  }
  return byProvider;
}

export type StageName = 'rule' | 'local' | 'cloud' | 'cache';

export interface StageTotals {
  /** Answers produced by the stage. */
  answers: number;
  inputTokens: number;
  outputTokens: number;
  /** USD, only cloud answers with a known price. */
  costUsd: number;
}

const emptyStage = (): StageTotals => ({ answers: 0, inputTokens: 0, outputTokens: 0, costUsd: 0 });

/** Which stage answered: rows without `stage` are cache hits or cloud model calls. */
const stageOf = (r: UsageRow): StageName => r.stage ?? (r.cacheHit ? 'cache' : 'cloud');

/** Answers per stage (failed provider attempts are not answers). */
export function totalsByStage(rows: UsageRow[]): Record<StageName, StageTotals> {
  const out: Record<StageName, StageTotals> = {
    rule: emptyStage(),
    local: emptyStage(),
    cloud: emptyStage(),
    cache: emptyStage(),
  };
  for (const r of rows) {
    if (r.outcome === 'error') continue;
    const s = out[stageOf(r)];
    s.answers += 1;
    if (r.unmetered) continue;
    s.inputTokens += r.inputTokens;
    s.outputTokens += r.outputTokens;
    if (stageOf(r) === 'cloud') {
      s.costUsd += r.costUsd ?? estimateCostUsd(r.model, r.inputTokens, r.outputTokens) ?? 0;
    }
  }
  return out;
}

/** Per local calendar day (YYYY-MM-DD), newest first: answers per stage, tokens, cost. */
export function dailyByStage(
  rows: UsageRow[],
): { day: string; stages: Record<StageName, StageTotals> }[] {
  const byDay = new Map<string, UsageRow[]>();
  for (const r of rows) {
    const d = new Date(r.at);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    byDay.set(day, [...(byDay.get(day) ?? []), r]);
  }
  return [...byDay.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, list]) => ({ day, stages: totalsByStage(list) }));
}

export async function loadUsageTotals(database: TaschenmesserDB = defaultDb): Promise<UsageTotals> {
  return totalsOf(await table(database).toArray());
}

export const loadUsageRows = (database: TaschenmesserDB = defaultDb): Promise<UsageRow[]> =>
  table(database).toArray();

export const useUsageRows = (): UsageRow[] | undefined => useLiveQuery(() => loadUsageRows(), []);

/** Input plus output tokens of the calls since `since` (ms), read by the `at` index, not the whole table. */
export const loadTokensSince = async (
  since: number,
  database: TaschenmesserDB = defaultDb,
): Promise<number> =>
  (await table(database).where('at').aboveOrEqual(since).toArray()).reduce(
    (n, r) => n + r.inputTokens + r.outputTokens,
    0,
  );

export const useTokensSince = (since: number): number | undefined =>
  useLiveQuery(() => loadTokensSince(since), [since]);

export const resetUsage = (database: TaschenmesserDB = defaultDb): Promise<void> =>
  table(database).clear();

/* ---- windows used by the router's local limits ---- */

export const startOfDay = (at: number): number => {
  const d = new Date(at);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const startOfMonth = (at: number): number => {
  const d = new Date(at);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/** What a provider has used today / this month (calls that reached the provider, failed ones included). */
export async function usageWindow(
  providerId: string,
  at: number,
  database: TaschenmesserDB = defaultDb,
): Promise<{ requestsToday: number; costMonthUsd: number }> {
  const rows = await table(database).where('at').aboveOrEqual(startOfMonth(at)).toArray();
  const dayStart = startOfDay(at);
  let requestsToday = 0;
  let costMonthUsd = 0;
  for (const r of rows) {
    if (r.provider !== providerId || r.cacheHit) continue;
    if (r.at >= dayStart) requestsToday += 1;
    costMonthUsd += r.costUsd ?? 0;
  }
  return { requestsToday, costMonthUsd };
}
