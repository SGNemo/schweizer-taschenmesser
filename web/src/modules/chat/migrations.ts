import type { ModuleManifest } from '@/core/modules/types';

/** Data migrations, keyed by target version. */
export const migrations: ModuleManifest['migrations'] = {
  // Live answers: messages gained the optional `tokensCached`, `costUsd`, `effort` and `thinking`.
  // Nothing is written: a stamp here would win LWW over fields another device set before syncing.
  2: () => Promise.resolve(),
  // Send errors: answers gained the optional `truncated`; token transparency: answers gained the
  // optional `tokensCacheWrite`, `usageMissing`, `inputChars`, threads `tokensCacheWrite` and
  // `unmeteredAnswers` (same unreleased version). Nothing is written, as for version 2.
  3: () => Promise.resolve(),
  // Chat context of modules without `aiSchema` (the planner): threads gained the optional `contextOptions`.
  // Nothing is written, as for version 2.
  4: () => Promise.resolve(),
  // Attached data only to its own engine: questions gained the optional `contextEngine`. Nothing is written, as for
  // version 2 (absent reads as `local`).
  5: () => Promise.resolve(),
  // Models hub: threads gained the optional `localModel` (catalogue id). Nothing is written, as for version 2.
  6: () => Promise.resolve(),
  // Chat profiles: threads gained the optional `profileId`; the new `profile` collection stays on the device.
  // Nothing is written, as for version 2.
  7: () => Promise.resolve(),
  // App access in the chat: answers gained the optional `lookups`, `dataEngine`, `proposal`, `invalidProposal`,
  // `capped` and `declined`, questions the optional `pendingRound`. Nothing is written, as for version 2.
  8: () => Promise.resolve(),
  // Answers store up to 40 lookups per round (was 40 per answer); a pending round gained the optional `earlier`
  // (the rounds already sent, for a round finished after a reload). Nothing is written, as for version 2.
  9: () => Promise.resolve(),
};
