import type { WidgetSetupStep } from '@/core/modules/types';
import { t } from '@/strings';
import { useHeaderState } from '../hooks';

/**
 * `WidgetDef.setup` of the vault's status card: not set up while no vault exists. Reads the header's state only
 * (never an entry); a locked vault is set up and stays a card.
 */
export default function useVaultSetup(): WidgetSetupStep | null | undefined {
  const header = useHeaderState();
  if (!header) return undefined;
  return header.state === 'none'
    ? { action: t.accountsWidget.setUp, to: '/accounts', stepId: 'accounts.vault' }
    : null;
}
