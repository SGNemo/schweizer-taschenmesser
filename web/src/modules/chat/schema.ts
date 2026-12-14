import { z } from 'zod';
import { EFFORTS } from '@/core/ai/providers/types';
import { CHAT_CONTEXT_NEVER } from '@/core/modules/chatContextNever';

/** Which engine answers a chat: the built-in local model or the configured providers (router). */
export const engineSchema = z.enum(['local', 'router']);
export type ChatEngine = z.output<typeof engineSchema>;

/** One conversation. Settings that belong to the chat travel with it. */
export const threadSchema = z.object({
  title: z.string().min(1),
  /** The title is still the automatic one (first words of the first message). */
  autoTitle: z.boolean().default(true),
  pinned: z.boolean().default(false),
  archived: z.boolean().default(false),
  engine: engineSchema.default('router'),
  /**
   * Built-in model of this chat (catalogue id, not the file name, so it means the same on every
   * device). Used where it is installed; elsewhere, or absent, the device's chosen model answers.
   */
  localModel: z.string().max(60).optional(),
  /**
   * Personal profile (`profile` collection, this device only) that answers this chat. Set: the chat runs on the
   * built-in model and nowhere else, also when the profile is missing here (then it is read-only, see `profile.ts`).
   */
  profileId: z.string().max(60).optional(),
  /** Own instruction for this chat, added to the standard one. */
  systemPrompt: z.string().optional(),
  /**
   * Modules whose data the user allowed this chat to look at (`[]` = none, the default). Never
   * `accounts`; what is sent is always shown first (see `context.ts`).
   */
  contextModules: z.array(z.string()).default([]),
  /**
   * Per attached module, the switches of its `chatContext` that are on (`{ planner: ['notes'] }`); missing or absent =
   * all off, the default. Optional, so older and synced chats read as „all off“.
   */
  contextOptions: z.record(z.string(), z.array(z.string())).optional(),
  tokensIn: z.number().int().nonnegative().default(0),
  tokensOut: z.number().int().nonnegative().default(0),
  /** Part of `tokensIn` read from the provider's prompt cache (optional: older chats have none). */
  tokensCached: z.number().int().nonnegative().optional(),
  /** Part of `tokensIn` written to the provider's prompt cache (optional: older chats have none). */
  tokensCacheWrite: z.number().int().nonnegative().optional(),
  /** Answers whose provider reported no token figures (not part of the token sums above). */
  unmeteredAnswers: z.number().int().nonnegative().optional(),
  /** USD, only answers of providers with a known price. */
  costUsd: z.number().nonnegative().default(0),
  /**
   * The configured provider this chat went to first (AI1). Later turns – with the whole history and
   * any attached data – go to it only; a different one only when the user picks it.
   */
  providerId: z.string().optional(),
  /** Its name at that time, for the calm "paused" message. */
  providerLabel: z.string().optional(),
  /** Its fingerprint (`providerRef`): the same id on another device or re-created is not the same. */
  providerRef: z.string().optional(),
  /*
   * Agent options (cloud only, all optional: absent = the provider entry's own setting). They change
   * how the provider answers, never what is sent – the privacy rules above stay the same.
   */
  /** Model for this chat instead of the provider entry's model. */
  model: z.string().trim().min(1).max(100).optional(),
  /** Claude: effort level (`output_config.effort`). */
  effort: z.enum(EFFORTS).optional(),
  /** Claude: think before answering. */
  thinking: z.boolean().optional(),
  /** Output limit per answer. */
  maxTokens: z.number().int().min(256).max(64_000).optional(),
});
export type Thread = z.output<typeof threadSchema>;

export const messageSchema = z.object({
  threadId: z.string(),
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  /** Answers: which stage produced it (`local` = built-in model, `cloud` = a provider). */
  stage: z.enum(['local', 'cloud']).optional(),
  model: z.string().optional(),
  /** Answers from a provider: its name, shown on the answer. */
  providerLabel: z.string().optional(),
  tokensIn: z.number().int().nonnegative().optional(),
  tokensOut: z.number().int().nonnegative().optional(),
  /** Answers: part of `tokensIn` read from the provider's prompt cache. */
  tokensCached: z.number().int().nonnegative().optional(),
  /** Answers: part of `tokensIn` written to the provider's prompt cache. */
  tokensCacheWrite: z.number().int().nonnegative().optional(),
  /**
   * Answers: the provider sent no token figures. Then `tokensIn`, `tokensOut`, `tokensCached`,
   * `tokensCacheWrite` and `costUsd` are not stored (unknown, never 0).
   */
  usageMissing: z.boolean().optional(),
  /**
   * Answers: character counts of what was sent for this answer (system prompt, earlier turns,
   * attached data, the question). Basis for an estimated split of the real input tokens.
   */
  inputChars: z
    .object({
      system: z.number().int().nonnegative(),
      history: z.number().int().nonnegative(),
      attachments: z.number().int().nonnegative(),
      question: z.number().int().nonnegative(),
    })
    .optional(),
  /** Answers: estimated cost in USD (providers with a known price only). */
  costUsd: z.number().nonnegative().optional(),
  /** Answers (Claude): the effort level the answer was asked with. */
  effort: z.enum(EFFORTS).optional(),
  /**
   * Answers (Claude): summary of the model's thinking. Shown folded on the answer; the Markdown
   * export includes it only when the user says so.
   */
  thinking: z.string().optional(),
  /** Answers: cut off at the output limit (shown as a quiet hint under the answer). */
  truncated: z.boolean().optional(),
  /** Questions: the text of the user's own data that was attached to this message (as sent). */
  context: z.string().optional(),
  /**
   * Questions with `context`: the engine the preview showed it for. The data goes only to that engine; a message
   * without it counts as `local` (an older one never goes to the cloud again).
   */
  contextEngine: engineSchema.optional(),
  editedAt: z.number().optional(),
});
export type Message = z.output<typeof messageSchema>;
export type InputChars = NonNullable<Message['inputChars']>;

/**
 * Characters a profile's instructions and examples may take of the local prompt (`MAX_PROMPT_CHARS` = 7000); the
 * history gets the rest. Instructions count first, examples fill what is left (`profile.ts`).
 */
export const PROFILE_BUDGET = 2500;

/** Presets of a profile's parameters: „Genau“ = today's greedy answer (no `sampling` at all). */
export const PROFILE_PRESETS = ['exact', 'balanced', 'free'] as const;
export type ProfilePreset = (typeof PROFILE_PRESETS)[number];

/** At most this many examples per profile (the budget sends fewer anyway). */
export const PROFILE_MAX_EXAMPLES = 50;

/** One example of a profile: „this is how I want answers“. */
export const profileExampleSchema = z.object({
  question: z.string().trim().min(1).max(4000),
  answer: z.string().trim().min(1).max(4000),
});
export type ProfileExample = z.output<typeof profileExampleSchema>;

/**
 * A personal profile for the built-in model (chat playground, stage 1): another way to build the local prompt, no
 * training. Stays on this device (`local: true`): never synced, never in a backup, never in diagnostics.
 */
export const profileSchema = z.object({
  name: z.string().trim().min(1).max(80),
  /** Base model (catalogue id). */
  baseModel: z.string().min(1).max(60),
  /** Instructions: take the place of a chat's own instruction; always sent whole (fit the budget by themselves). */
  instructions: z.string().max(PROFILE_BUDGET).default(''),
  examples: z.array(profileExampleSchema).max(PROFILE_MAX_EXAMPLES).default([]),
  preset: z.enum(PROFILE_PRESETS).default('exact'),
  /**
   * Own numbers („Erweitert“), on top of the preset. Not clamped: out of range is refused before sending
   * (`samplingError`), as the shell refuses it.
   */
  sampling: z
    .object({
      temperature: z.number().optional(),
      topP: z.number().optional(),
      repeatPenalty: z.number().optional(),
      seed: z.number().optional(),
    })
    .optional(),
  /** Module data preset for new chats (the same shape as a thread's). Never `accounts`: refused here. */
  contextModules: z.array(z.string().refine((id) => !CHAT_CONTEXT_NEVER.includes(id))).default([]),
  contextOptions: z.record(z.string(), z.array(z.string())).optional(),
});
export type Profile = z.output<typeof profileSchema>;
