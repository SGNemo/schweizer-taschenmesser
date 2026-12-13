import type { ModuleManifest } from '@/core/modules/types';

export const migrations: ModuleManifest['migrations'] = {
  // 2: optional person fields `phone`, `email`, `remindDaysBefore`, `giftBudgetCents`. A person without them reads as
  // "not set", so nothing is rewritten (a write on every device would race over sync): the step records the version.
  2: async () => {},
};
