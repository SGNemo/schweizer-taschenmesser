import { useEffect, useState } from 'react';
import { loadAiConfig, routerEntries, useAiConfig, type ProviderEntry } from '@/core/ai/config';
import { modelsFor, suggestedModels } from '@/core/ai/providers/models';
import type { Price } from '@/core/ai/providers/presets';
import type { Effort } from '@/core/ai/providers/types';
import { costTier, modelPrice, type CostTier } from '@/core/ai/usage';
import type { Thread } from '../schema';
import { defaultChatEntry, fittingModel } from '../providerChoice';
import { effectiveEffort } from '../tokens';
import { engineOf } from '../profile';

/** Claude's suggestions only (free text wins): model names change often, the Console has the full list. */
export const MODEL_SUGGESTIONS = suggestedModels('anthropic');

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
  /** The provider entry the chat goes to: its pin, or (not pinned yet) the chat default (defaultChatEntry). */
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
  thread: Pick<Thread, 'engine' | 'providerId' | 'model' | 'effort' | 'profileId'> | undefined,
): ThreadSetup {
  const aiConfig = useAiConfig();
  const [first, setFirst] = useState<ProviderEntry>();
  const unpinned = !!thread && engineOf(thread) === 'router' && !thread.providerId;
  useEffect(() => {
    if (!unpinned) return;
    let live = true;
    void loadAiConfig()
      .then((config) => routerEntries(config))
      .then((entries) => {
        if (live) setFirst(defaultChatEntry(entries)?.entry);
      });
    return () => {
      live = false;
    };
  }, [unpinned, aiConfig]);

  if (!thread || engineOf(thread) !== 'router')
    return { tier: 'unknown', anthropic: false, models: [] };
  const entry = thread.providerId
    ? aiConfig?.providers.find((p) => p.id === thread.providerId)
    : first;
  // The chat's own model counts only where its provider serves it (else the engine sends the entry's).
  const own = fittingModel(thread.model, entry);
  const model = own || entry?.model || undefined;
  const price = model ? priceOfModel(model, entry) : undefined;
  const anthropic = entry?.kind === 'anthropic';
  // Only models of this provider: never Claude's names for Ollama (a chat once sent `claude-sonnet-5-5` there).
  const models = entry ? modelsFor(entry, own, entry.model) : own ? [own] : [];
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
