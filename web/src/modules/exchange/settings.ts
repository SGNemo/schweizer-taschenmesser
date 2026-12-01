import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';

/**
 * The grant per device lives at the PC (never in synced settings) and the receive folder in the shell. Here only the
 * notification switch (package 4): PC only, off by default (FOCUS-GUIDELINES: a new automatic kind starts off); the
 * same switch sits in „Ruhige Erinnerungen“.
 */
const schema = z.object({
  /** One calm notification per burst of arrivals at the PC (counts only). */
  notify: z.boolean(),
});

export type ExchangeSettings = z.infer<typeof schema>;

export const settings: ModuleSettings = {
  schema,
  defaults: { notify: false },
  fields: [
    {
      key: 'notify',
      get label() {
        return t.exchange.meta.notify;
      },
      type: 'boolean',
      get help() {
        return t.exchange.meta.notifyHelp;
      },
    },
  ],
};
