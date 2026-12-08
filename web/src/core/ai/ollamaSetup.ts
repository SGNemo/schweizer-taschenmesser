/**
 * Shared steps around a local Ollama: the next-step help when it cannot be reached, its download page,
 * and creating or pointing the provider entry (Settings → KI and the models page use the same).
 */
import { getPlatform } from '@/core/platform';
import { t } from '@/strings';
import {
  addProvider,
  entryFromPreset,
  loadAiConfig,
  saveAiConfig,
  type AiConfig,
  type ProviderEntry,
} from './config';

export const OLLAMA_DOWNLOAD_URL = 'https://ollama.com/download';

/** Concrete next step when a local Ollama can't be reached (the common first-run problem). */
export function ollamaHelp(
  entry: Pick<ProviderEntry, 'kind'>,
  code: string | undefined,
  localOffered: boolean,
): string | undefined {
  if (entry.kind !== 'ollama' || code !== 'unavailable') return undefined;
  if (!getPlatform().isNative) return t.ai.settings.ollamaHelpWeb(window.location.origin);
  // Only point to "Lokales Modell" when this build can actually download one there.
  return localOffered ? t.ai.settings.ollamaHelpNative : t.ai.settings.ollamaHelpNoLocal;
}

/** The first enabled Ollama entry of the config, if any. */
export const ollamaEntryOf = (config: AiConfig | undefined): ProviderEntry | undefined =>
  config?.providers.find((p) => p.kind === 'ollama' && p.enabled);

/** Adds an Ollama entry from the preset (optionally with a model) and returns it. */
export async function addOllamaEntry(model?: string): Promise<ProviderEntry> {
  const config = await loadAiConfig();
  const base = entryFromPreset('ollama', config.providers);
  const entry = model ? { ...base, model } : base;
  await saveAiConfig(addProvider(config, entry));
  return entry;
}

/** Stores `model` as the model of the provider entry `id` (from the stored config, not a render). */
export async function setEntryModel(id: string, model: string): Promise<void> {
  const config = await loadAiConfig();
  await saveAiConfig({
    ...config,
    providers: config.providers.map((p) => (p.id === id ? { ...p, model } : p)),
  });
}
