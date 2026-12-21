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

/** Characters of one stored lookup result (the layer's own cap per lookup). */
export const LOOKUP_TEXT_MAX = 2000;
/** Lookups stored per round (an answer's round or a pending round). */
export const LOOKUPS_MAX = 40;
/** Lookups stored per answer: `LOOKUPS_MAX` for each of the layer's `MAX_ROUNDS` (2) rounds. */
export const ANSWER_LOOKUPS_MAX = LOOKUPS_MAX * 2;

/**
 * One lookup of the chat tool layer as stored for its card: what ran, which modules it read, its result text and
 * whether that text went to the engine (`sent`). Never re-sent with a later question (see `toTurns`).
 */
export const lookupSchema = z.object({
  /** Round of the question it belongs to (1, 2). */
  round: z.number().int().min(1),
  tool: z.string().max(60),
  modules: z.array(z.string().max(60)).max(40),
  text: z.string().max(LOOKUP_TEXT_MAX),
  more: z.number().int().nonnegative().optional(),
  link: z.string().max(500).optional(),
  failed: z.boolean().optional(),
  sent: z.boolean(),
});
export type StoredLookup = z.output<typeof lookupSchema>;

/** A proposal of `propose_actions`: the validated write intent (JSON) and what the person did with its card. */
export const proposalSchema = z.object({
  intent: z.unknown(),
  state: z.enum(['open', 'confirmed', 'cancelled']),
  /** Operations written on confirm. */
  confirmed: z.number().int().nonnegative().optional(),
});
export type StoredProposal = z.output<typeof proposalSchema>;

/** A round of lookups waiting for the person's „Senden“ / „Nicht senden“ (survives a reload). */
export const pendingRoundSchema = z.object({
  /** The engine the preview is for: the results go only there. */
  engine: engineSchema,
  /** The assistant turn that stands for the round's tool calls (the model's words and calls only). */
  turn: z.string().max(10_000),
  lookups: z.array(lookupSchema).max(LOOKUPS_MAX),
  round: z.number().int().min(1),
  /**
   * Rounds of the same question already sent to this engine, in order (round 2 waiting: round 1). A round finished
   * after a reload sends them again, so the model still has their data; a lookup whose modules are no longer visible
   * is left out then.
   */
  earlier: z
    .array(
      z.object({
        turn: z.string().max(10_000),
        lookups: z.array(lookupSchema).max(LOOKUPS_MAX),
      }),
    )
    .max(1)
    .optional(),
});
export type PendingRound = z.output<typeof pendingRoundSchema>;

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
  /** Questions: a round of lookups waiting for the person's decision (cleared on decision or a new message). */
  pendingRound: pendingRoundSchema.optional(),
  /** Answers: the lookups of the chat tool layer, per round, for the cards. */
  lookups: z.array(lookupSchema).max(ANSWER_LOOKUPS_MAX).optional(),
  /**
   * Answers built on app data: the engine that data went to. When the history goes to another engine the answer is
   * replaced by a fixed marker (`toTurns`).
   */
  dataEngine: engineSchema.optional(),
  /** Answers: a proposal of `propose_actions` (nothing is written before its card is confirmed). */
  proposal: proposalSchema.optional(),
  /** Answers: the model proposed writes that did not pass validation. */
  invalidProposal: z.boolean().optional(),
  /** Answers: which cap ended the lookups. */
  capped: z.enum(['rounds', 'chars']).optional(),
  /** Answers: the person did not send a round's results. */
  declined: z.boolean().optional(),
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
