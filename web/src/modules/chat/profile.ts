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
import { profileRepo, threadRepo } from './repo';
import { CHAT_CONTEXT_NEVER } from '@/core/modules/chatContextNever';
import {
  PROFILE_BUDGET,
  PROFILE_MAX_EXAMPLES,
  type Profile,
  type ProfileExample,
  type ProfilePreset,
  type Thread,
} from './schema';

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

/** The own numbers of „Erweitert“, in the form's order. */
export const PROFILE_PARAMS = ['temperature', 'topP', 'repeatPenalty', 'seed'] as const;
export type ProfileParam = (typeof PROFILE_PARAMS)[number];

/**
 * A number field of the form: empty = the preset's value (`undefined`); a German comma counts as the decimal point;
 * anything else that is not a number stays `NaN`, so `samplingError` names the field (never clamped, never dropped).
 */
export function parseParam(text: string): number | undefined {
  const s = text.trim().replace(',', '.');
  if (!s) return undefined;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : Number.NaN;
}

/**
 * The first own number out of range, checked alone (not merged with the preset): also under „Genau“, which ignores
 * them, so a value that would fail after a switch to „Frei“ is named while it is typed.
 */
export function ownParamsError(sampling: Profile['sampling']): ProfileParam | undefined {
  return samplingError(sampling) as ProfileParam | undefined;
}

/** A new profile: the base model given (the device's), „Genau“, nothing else. */
export function blankProfile(baseModel: string): Profile {
  return {
    name: '',
    baseModel,
    instructions: '',
    examples: [],
    preset: 'exact',
    contextModules: [],
  };
}

/**
 * A new chat with the profile (playground „Im Chat verwenden“): the built-in model, its base model, its module data
 * preset (never the vault, whatever a row holds), locked from the first message on as any chat with a profile.
 */
export async function newProfileChat(
  profile: Stored<Profile>,
  title: string,
): Promise<Stored<Thread>> {
  return threadRepo.create({
    title,
    autoTitle: true,
    pinned: false,
    archived: false,
    engine: 'local',
    profileId: profile.id,
    localModel: profile.baseModel,
    contextModules: profile.contextModules.filter((id) => !CHAT_CONTEXT_NEVER.includes(id)),
    ...(profile.contextOptions ? { contextOptions: { ...profile.contextOptions } } : {}),
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
  });
}

const LAST_KEY = 'tm-chat-last-profile';

/** The profile „Als Beispiel übernehmen“ chose last on this device (preselected next time). */
export function lastProfileId(): string | undefined {
  try {
    return localStorage.getItem(LAST_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

function rememberProfile(id: string): void {
  try {
    localStorage.setItem(LAST_KEY, id);
  } catch {
    // Storage blocked: nothing is preselected next time.
  }
}

export type AddExampleResult =
  { ok: true; undo: () => Promise<void> } | { ok: false; reason: 'missing' | 'full' };

/**
 * „Als Beispiel übernehmen“: appends the pair (as the user edited it) to the profile. `undo` puts the examples back as
 * they were before, unless the profile changed since (then it only removes this pair, if it is still the last one).
 */
export async function addExample(
  profileId: string,
  example: ProfileExample,
): Promise<AddExampleResult> {
  const profile = await profileRepo.get(profileId);
  if (!profile) return { ok: false, reason: 'missing' };
  if (profile.examples.length >= PROFILE_MAX_EXAMPLES) return { ok: false, reason: 'full' };
  const pair = { question: example.question.trim(), answer: example.answer.trim() };
  const next = [...profile.examples, pair];
  await profileRepo.update(profileId, { examples: next });
  rememberProfile(profileId);
  return {
    ok: true,
    undo: async () => {
      const now = await profileRepo.get(profileId);
      const last = now?.examples[now.examples.length - 1];
      if (!now || last?.question !== pair.question || last.answer !== pair.answer) return;
      await profileRepo.update(profileId, { examples: now.examples.slice(0, -1) });
    },
  };
}

/** The playground's form: the profile as typed (numbers as text, pairs that may still be half filled). */
export interface ProfileDraft extends Record<string, unknown> {
  name: string;
  baseModel: string;
  instructions: string;
  examples: ProfileExample[];
  preset: ProfilePreset;
  params: Record<ProfileParam, string>;
  contextModules: string[];
  contextOptions?: Record<string, string[]>;
}

const paramText = (v: number | undefined): string => (v === undefined ? '' : String(v));

export function draftOf(profile: Profile): ProfileDraft {
  const s = profile.sampling ?? {};
  return {
    name: profile.name,
    baseModel: profile.baseModel,
    instructions: profile.instructions,
    examples: profile.examples.map((e) => ({ ...e })),
    preset: profile.preset,
    params: {
      temperature: paramText(s.temperature),
      topP: paramText(s.topP),
      repeatPenalty: paramText(s.repeatPenalty),
      seed: paramText(s.seed),
    },
    contextModules: [...profile.contextModules],
    ...(profile.contextOptions ? { contextOptions: profile.contextOptions } : {}),
  };
}

/** The own numbers of a draft (`NaN` for text that is no number, so the check names that field). */
export function samplingOfDraft(draft: Pick<ProfileDraft, 'params'>): Profile['sampling'] {
  const out: NonNullable<Profile['sampling']> = {};
  for (const key of PROFILE_PARAMS) {
    const v = parseParam(draft.params[key]);
    if (v !== undefined) out[key] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Pairs with a question or an answer missing: their numbers, counted from 1. */
export function incompleteExamples(draft: Pick<ProfileDraft, 'examples'>): number[] {
  return draft.examples.flatMap((e, i) =>
    e.question.trim() && e.answer.trim() ? [] : e.question.trim() || e.answer.trim() ? [i + 1] : [],
  );
}

/**
 * The draft as a profile: for the try-out (as it stands, not saved) and for saving. Empty pairs are left out; a half
 * filled one too (saving refuses it first, see `incompleteExamples`).
 */
export function profileOfDraft(draft: ProfileDraft): Profile {
  const sampling = samplingOfDraft(draft);
  return {
    name: draft.name.trim(),
    baseModel: draft.baseModel,
    instructions: draft.instructions,
    examples: draft.examples
      .filter((e) => e.question.trim() && e.answer.trim())
      .map((e) => ({ question: e.question.trim(), answer: e.answer.trim() })),
    preset: draft.preset,
    ...(sampling ? { sampling } : {}),
    contextModules: draft.contextModules.filter((id) => !CHAT_CONTEXT_NEVER.includes(id)),
    ...(draft.contextOptions ? { contextOptions: draft.contextOptions } : {}),
  };
}
