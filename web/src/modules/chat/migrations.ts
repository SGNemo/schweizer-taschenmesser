import type { ModuleManifest } from '@/core/modules/types';

/** Data migrations, keyed by target version. */
export const migrations: ModuleManifest['migrations'] = {
  // Live answers: messages gained the optional `tokensCached`, `costUsd`, `effort` and `thinking`.
  // Nothing is written: a stamp here would win LWW over fields another device set before syncing.
  2: () => Promise.resolve(),
  // Send errors: answers gained the optional `truncated`. Nothing is written, as for version 2.
  3: () => Promise.resolve(),
};
