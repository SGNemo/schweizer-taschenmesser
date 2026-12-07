/**
 * Which model names belong to which provider. A chat once went to Ollama with `claude-sonnet-5-5` (a Claude model
 * suggested whatever the provider, and kept when the chat moved): the request could only fail. Names change often,
 * so this never lists every model: it knows the name shapes of the vendors that serve their models only through
 * their own API, and a few names to suggest.
 */
import { getPreset, type PresetId } from './presets';

/** A closed vendor's own name shapes: its API serves no other model. An optional `models/` prefix (Gemini) passes. */
const OWN: Partial<Record<PresetId, RegExp>> = {
  anthropic: /^claude-/i,
  openai: /^(gpt-|chatgpt-|o\d+(-|$)|ft:|codex-|computer-use-)/i,
  gemini: /^(models\/)?(gemini-|gemma-|learnlm-)/i,
  mistral: /^(mistral-|open-mistral|open-mixtral|codestral|pixtral|ministral|magistral|devstral)/i,
};

/**
 * Names only their vendor serves (Claude, Gemini, OpenAI's closed models): never valid at Ollama, Groq or OpenRouter
 * (OpenRouter writes them with the vendor in front, `anthropic/claude-…`). `gpt-oss` is an open model and passes.
 */
const VENDOR_ONLY = /^(claude-|gemini-|chatgpt-|gpt-(?!oss)|o\d+(-|$))/i;

/** Names to suggest beside the entry's own model (free text still wins: the provider's console has the full list). */
const SUGGESTED: Partial<Record<PresetId, readonly string[]>> = {
  anthropic: ['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5'],
};

/** What decides which names fit: the provider type and the address the entry sends to. */
export type ModelTarget = { preset: PresetId; baseUrl?: string };

const trimSlash = (url: string) => url.trim().replace(/\/+$/, '');

/**
 * Does the entry go to its vendor's own API? An OpenAI, Mistral or Gemini entry can point at another address (a
 * gateway, a deployment, a local server) that serves names of its own; Ollama's address is always an Ollama server.
 */
const ownAddress = ({ preset, baseUrl }: ModelTarget) =>
  preset === 'ollama' ||
  !baseUrl?.trim() ||
  trimSlash(baseUrl) === trimSlash(getPreset(preset).baseUrl);

/** Can this provider serve a model of this name? A custom address can be anything, so it accepts every name. */
export function modelFits(target: ModelTarget, model: string | undefined): boolean {
  const name = model?.trim();
  if (!name) return false;
  if (target.preset === 'custom' || !ownAddress(target)) return true;
  const own = OWN[target.preset];
  return own ? own.test(name) : !VENDOR_ONLY.test(name);
}

/**
 * The models to offer for a provider: the given ones that fit it (in order), its default, then its suggestions.
 * Ollama's default is left out: it serves only the models pulled on that computer, and the entry names its own.
 */
export function modelsFor(target: ModelTarget, ...given: (string | undefined)[]): string[] {
  const fallback = target.preset === 'ollama' ? undefined : getPreset(target.preset).model;
  const names = [...given, fallback, ...(SUGGESTED[target.preset] ?? [])];
  return [
    ...new Set(names.map((m) => m?.trim()).filter((m): m is string => !!m && modelFits(target, m))),
  ];
}

/** The built-in suggestions of a provider (Claude's three models). */
export const suggestedModels = (preset: PresetId): readonly string[] => SUGGESTED[preset] ?? [];
