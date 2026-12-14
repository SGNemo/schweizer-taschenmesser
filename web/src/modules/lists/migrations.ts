import type { ModuleManifest } from '@/core/modules/types';

/**
 * Data migrations, keyed by target version. Both steps only record the shape version: every new field is optional
 * and a row without it reads as the default, so nothing is rewritten (a write on every device would race over sync).
 */
export const migrations: ModuleManifest['migrations'] = {
  // 2: optional item fields `section`, `priceCents`, `recurring`, `category`, `toBuy` and list fields `tripDate`,
  // `place`. Old rows stay valid as they are.
  2: async () => {},
  // 3: optional list fields `icon`, `tone`, `archived`. The fixed shopping list (`shopping-default`) stops being
  // special: it can be renamed, archived and deleted like any list. A list without the fields shows its kind's icon,
  // no tint, and is not archived.
  3: async () => {},
};
