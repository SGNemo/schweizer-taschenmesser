import { useEffect, useState } from 'react';
import { loadAiConfig, routerEntries, useAiConfig, type ProviderEntry } from '@/core/ai/config';
import type { Price } from '@/core/ai/providers/presets';
import type { Effort } from '@/core/ai/providers/types';
import { costTier, modelPrice, type CostTier } from '@/core/ai/usage';
import type { Thread } from '../schema';
import { effectiveEffort } from '../tokens';

/** Suggestions only (free text wins): model names change often, the Console has the full list. */
export const MODEL_SUGGESTIONS = [
  'claude-sonnet-5-5',
  'claude-opus-5-5',
  'claude-haiku-5-5',
] as const;

/** The cost class an effort level stands for (more effort, more tokens): xhigh and max are the top step. */
export function effortTier(level: Effort): CostTier {
  if (level === 'low' || level === 'medium' || level === 'high') return level;
  return 'top';
}

/** Price of a model of this entry: the entry's own price for its own model, else the built-in table. */
export function priceOfModel(model: string, entry: ProviderEntry | undefined): Price | undefined {
  return model === entry?.model ? (entry.price ?? modelPrice(model)) : modelPrice(model);
}

export interface ThreadSetup {
  /** The provider entry the chat goes to: its pin, or (not pinned yet) the router's first entry. */
  entry?: ProviderEntry;
  /** The model the next answer runs with. */
  model?: string;
  price?: Price;
  tier: CostTier;
  /** Claude: model and effort can be chosen from a list. */
  anthropic: boolean;
  /** The effort the next answer runs with (Claude only). */
  effort?: { level: Effort; isDefault: boolean };
  /** Models of the chat's own provider (AI1: a chat never moves provider by itself). */
  models: string[];
}

/**
 * What the chat's next answer runs with: provider entry, model, its cost class and the effort. For a
 * chat not pinned yet it reads the router's entries (usable ones with a key), like the provider chooser.
 */
export function useThreadSetup(
  thread: Pick<Thread, 'engine' | 'providerId' | 'model' | 'effort'> | undefined,
): ThreadSetup {
  const aiConfig = useAiConfig();
  const [first, setFirst] = useState<ProviderEntry>();
  const unpinned = thread?.engine === 'router' && !thread.providerId;
  useEffect(() => {
    if (!unpinned) return;
    let live = true;
    void loadAiConfig()
      .then((config) => routerEntries(config))
      .then((entries) => {
        if (live) setFirst(entries[0]?.entry);
      });
    return () => {
      live = false;
    };
  }, [unpinned, aiConfig]);

  if (!thread || thread.engine !== 'router')
    return { tier: 'unknown', anthropic: false, models: [] };
  const entry = thread.providerId
    ? aiConfig?.providers.find((p) => p.id === thread.providerId)
    : first;
  const model = thread.model || entry?.model || undefined;
  const price = thread.model
    ? modelPrice(thread.model)
    : model
      ? (entry?.price ?? modelPrice(model))
      : undefined;
  const anthropic = entry?.kind === 'anthropic';
  const models = [
    ...new Set(
      [thread.model, entry?.model, ...(anthropic ? MODEL_SUGGESTIONS : [])].filter(
        (m): m is string => !!m,
      ),
    ),
  ];
  const effort = anthropic ? effectiveEffort(model, thread.effort) : undefined;
  return {
    ...(entry ? { entry } : {}),
    ...(model ? { model } : {}),
    ...(price ? { price } : {}),
    tier: costTier(price),
    anthropic,
    ...(effort ? { effort } : {}),
    models,
  };
}
