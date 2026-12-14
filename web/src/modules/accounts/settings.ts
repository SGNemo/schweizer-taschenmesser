import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';
import { tSecurity } from '@/strings.security';

export const settingsSchema = z.object({
  /** Minutes without interaction until the vault locks. */
  autoLockMinutes: z.enum(['1', '5', '15', '30']),
  /** When the app goes to the background: lock at once or after 30 s. */
  backgroundLock: z.enum(['now', '30s']),
  /** Which pages the browser extension may fill: the same registrable domain or exactly the host. */
  originMatch: z.enum(['domain', 'host']),
  /** Generator defaults the extension uses for new passwords. */
  genLength: z.enum(['16', '20', '24', '32']),
  genSymbols: z.boolean(),
  genAvoidAmbiguous: z.boolean(),
  /** Opt-in: ask Have I Been Pwned (first 5 hash characters only) whether a password is in a known leak. */
  breachCheck: z.boolean(),
  /** Seconds until a copied password, user name or code is cleared from the clipboard. */
  clipboardSeconds: z.enum(['10', '30', '60', '120']),
});
export type FullAccountsSettings = z.output<typeof settingsSchema>;
/** What the auto-lock needs; the other fields belong to the browser extension bridge. */
export type AccountsSettings = Pick<FullAccountsSettings, 'autoLockMinutes' | 'backgroundLock'>;

export const defaultSettings: FullAccountsSettings = {
  autoLockMinutes: '5',
  backgroundLock: 'now',
  originMatch: 'domain',
  genLength: '20',
  genSymbols: true,
  genAvoidAmbiguous: false,
  breachCheck: false,
  clipboardSeconds: '30',
};

export const settings: ModuleSettings = {
  category: 'sicherheit',
  // Between "Schutz auf diesem Gerät" (10) and "Zugriff auf dieses Gerät" (30).
  order: 20,
  get keywords() {
    return [...t.accounts.meta.settings.keywords];
  },
  schema: settingsSchema,
  defaults: defaultSettings,
  fields: () => import('./settingsFields').then((m) => m.fields({ tSecurity })),
};
