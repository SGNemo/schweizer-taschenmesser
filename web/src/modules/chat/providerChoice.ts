import {
  loadAiConfig,
  providerRef,
  routerEntries,
  saveRepairedModels,
  type ProviderEntry,
} from '@/core/ai/config';
import { modelFitsPreset } from '@/core/ai/providers/models';
import { getPlatform } from '@/core/platform';
import { threadRepo } from './repo';
import type { Thread } from './schema';

/**
 * The provider a chat without a pin goes to: the first one with a stored API key, else the first usable one. The
 * settings list local providers first (Ollama needs no key, so it was always first): someone who stored a key for a
 * cloud provider meant to use it, and an Ollama that is not running failed every new chat.
 */
export function defaultChatEntry<T extends { entry: ProviderEntry; key: string }>(
  entries: readonly T[],
): T | undefined {
  return entries.find((e) => e.key !== '') ?? entries[0];
}

/** The entry a chat goes to: its pin (id and, where stored, the fingerprint), or the chat default. */
export function entryOfThread<T extends { entry: ProviderEntry; key: string }>(
  thread: Pick<Thread, 'providerId' | 'providerRef'>,
  entries: readonly T[],
): T | undefined {
  if (!thread.providerId) return defaultChatEntry(entries);
  return entries.find(
    ({ entry }) =>
      entry.id === thread.providerId &&
      (thread.providerRef === undefined || providerRef(entry) === thread.providerRef),
  );
}

/** The chat's own model, when its provider can serve it; `undefined` = the provider entry's model. */
export function fittingModel(
  model: string | undefined,
  entry: Pick<ProviderEntry, 'preset'> | undefined,
): string | undefined {
  const name = model?.trim();
  if (!name) return undefined;
  return !entry || modelFitsPreset(entry.preset, name) ? name : undefined;
}

/**
 * Start repair: stored combinations of provider and model that can only fail. A provider entry with a model of
 * another vendor is saved with its own default again (`loadAiConfig` already reads it so); a chat whose own model
 * its provider cannot serve loses that model and answers with the provider's. Writes only the `model` field of the
 * chats it repairs (field LWW: nothing else of theirs is stamped).
 */
export async function repairProviderModels(secrets = getPlatform().secrets): Promise<number> {
  await saveRepairedModels();
  const loaded = await loadAiConfig();
  const entries = await routerEntries(loaded, secrets);
  const threads = await threadRepo.active().toArray();
  let repaired = 0;
  for (const thread of threads) {
    if (thread.engine !== 'router' || !thread.model) continue;
    const pinned = thread.providerId
      ? loaded.providers.find((p) => p.id === thread.providerId)
      : defaultChatEntry(entries)?.entry;
    if (!pinned || fittingModel(thread.model, pinned)) continue;
    await threadRepo.update(thread.id, { model: undefined });
    repaired += 1;
  }
  return repaired;
}
