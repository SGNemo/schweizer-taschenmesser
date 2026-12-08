/**
 * Personal profiles of the built-in model (chat playground, stage 1): how a profile becomes part of the local prompt
 * and the generate request, and whether a chat with a profile may answer on this device. A profile never reaches a
 * provider: a chat with `profileId` runs on the built-in model or not at all (decisions/local-model.md).
 */
import { findModel, type CatalogueModel } from '@/core/ai/local/catalogue';
import { MAX_PROMPT_CHARS, type Turn } from '@/core/ai/local/prompts/chat';
import {
  samplingError,
  type LocalModelStatus,
  type LocalSampling,
} from '@/core/platform/localModel';
import { getPlatform } from '@/core/platform';
import type { Stored } from '@/core/db/types';
import { profileRepo } from './repo';
import { PROFILE_BUDGET, type Profile, type ProfilePreset, type Thread } from './schema';

/**
 * Sampling of each preset. „Genau“ promises today's answer (same question, same answer), so it sends no `sampling`
 * at all, not even a repeat penalty.
 */
export const PRESET_SAMPLING: Record<ProfilePreset, LocalSampling | undefined> = {
  exact: undefined,
  balanced: { temperature: 0.6, topP: 0.9, repeatPenalty: 1.1 },
  free: { temperature: 1, topP: 0.95, repeatPenalty: 1.1 },
};

/**
 * What goes with the generate request: the preset, with the own numbers („Erweitert“) on top. „Genau“ stays greedy
 * whatever numbers are stored. Not clamped: check with `samplingError` before sending.
 */
export function samplingOf(
  profile: Pick<Profile, 'preset' | 'sampling'>,
): LocalSampling | undefined {
  const preset = PRESET_SAMPLING[profile.preset];
  if (!preset) return undefined;
  const own = Object.fromEntries(
    Object.entries(profile.sampling ?? {}).filter(([, v]) => v !== undefined),
  ) as LocalSampling;
  return { ...preset, ...own };
}

/** The first parameter of the profile out of range (`samplingError`), or `undefined`. */
export function profileParamsError(
  profile: Pick<Profile, 'preset' | 'sampling'>,
): string | undefined {
  return samplingError(samplingOf(profile));
}

/** How a profile's instructions and examples fill its budget. */
export interface ProfileFit {
  /** Examples as turns (question, answer, …), in the profile's order; never trimmed by the history. */
  prefix: Turn[];
  /** How many examples are sent; the rest is marked „wird nicht mitgeschickt“. */
  sent: number;
  /** Characters used of `PROFILE_BUDGET` (instructions + sent examples). */
  used: number;
  /** What is left to history + question. */
  historyChars: number;
}

/**
 * Instructions are always sent whole and count first; examples fill what is left of `PROFILE_BUDGET`, in order, and
 * stop at the first one that does not fit (so the form can mark it and every one after it).
 */
export function fitProfile(profile: Pick<Profile, 'instructions' | 'examples'>): ProfileFit {
  let used = profile.instructions.trim().length;
  const prefix: Turn[] = [];
  let sent = 0;
  for (const ex of profile.examples) {
    const size = ex.question.length + ex.answer.length;
    if (used + size > PROFILE_BUDGET) break;
    prefix.push({ role: 'user', content: ex.question }, { role: 'assistant', content: ex.answer });
    used += size;
    sent++;
  }
  return { prefix, sent, used, historyChars: MAX_PROMPT_CHARS - Math.min(used, PROFILE_BUDGET) };
}

/**
 * Whether a chat may answer here and with what:
 * - `none`: no profile, the chat's own engine answers.
 * - `ready`: the profile is on this device and the built-in runtime is there (its base model may still be missing:
 *   the engine then names it).
 * - `no-runtime`: browser, phone or a build without the runtime – read-only, never an online model.
 * - `missing`: the profile is not on this device (deleted, or made on another PC) – read-only, still local.
 */
export type ProfileGate =
  | { kind: 'none' }
  | { kind: 'ready'; profile: Stored<Profile> }
  | { kind: 'no-runtime' }
  | { kind: 'missing' };

/** True only where the built-in model can run (desktop app with the runtime built in). */
export async function hasLocalRuntime(): Promise<boolean> {
  const local = getPlatform().localModel;
  if (!local.supported) return false;
  const status = await local.status().catch(() => undefined);
  return !!status && !status.unavailable;
}

export async function profileGate(thread: Pick<Thread, 'profileId'>): Promise<ProfileGate> {
  if (!thread.profileId) return { kind: 'none' };
  if (!(await hasLocalRuntime())) return { kind: 'no-runtime' };
  const profile = await profileRepo.get(thread.profileId);
  return profile ? { kind: 'ready', profile } : { kind: 'missing' };
}

/**
 * The same gate from what a screen already holds (no IPC in a live query): `status`/`profile` `undefined` while still
 * read, then `loading` – the chat stays read-only until it is known.
 */
export function gateOf(
  profileId: string | undefined,
  supported: boolean,
  status: LocalModelStatus | undefined,
  profile: Stored<Profile> | null | undefined,
  /** The store could not read the status: counts as no runtime, as in `hasLocalRuntime`. */
  statusError?: string,
): ProfileGate | { kind: 'loading' } {
  if (!profileId) return { kind: 'none' };
  if (!supported || status?.unavailable || (!status && statusError)) return { kind: 'no-runtime' };
  if (!status || profile === undefined) return { kind: 'loading' };
  return profile ? { kind: 'ready', profile } : { kind: 'missing' };
}

/** The profile's base model from the catalogue (`undefined` = an id this app does not know). */
export function baseModelOf(profile: Pick<Profile, 'baseModel'>): CatalogueModel | undefined {
  return findModel(profile.baseModel);
}

/** The engine that answers a chat (and whose attached data a turn may carry): with a profile always the built-in model. */
export const engineOf = (thread: Pick<Thread, 'engine' | 'profileId'>): Thread['engine'] =>
  thread.profileId ? 'local' : thread.engine;

/** Profiles on this device, by name. */
export async function listProfiles(): Promise<Stored<Profile>[]> {
  const all = await profileRepo.active().toArray();
  return all.sort((a, b) => a.name.localeCompare(b.name));
}
