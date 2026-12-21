import { useSettings } from '@/core/settings/settings';
import type { WaitingRule } from './queue';
import { settings } from './settings';

/** The mail page's settings, each with the default the page falls back to. */
export function useMailPrefs() {
  const [prefs] = useSettings('module.mail', settings.schema, settings.defaults);
  return {
    waitingRule: (prefs as { waitingRule?: WaitingRule } | undefined)?.waitingRule ?? 'reply',
    images: (prefs as { images?: string } | undefined)?.images === 'always',
    cacheBodies: (prefs as { cacheBodies?: boolean } | undefined)?.cacheBodies ?? true,
    confirmMoves: (prefs as { confirmMoves?: boolean } | undefined)?.confirmMoves ?? true,
    localAi: (prefs as { localAi?: boolean } | undefined)?.localAi ?? false,
    offerPersonal: (prefs as { offerPersonal?: boolean } | undefined)?.offerPersonal ?? true,
    offerPlanAll: (prefs as { offerPlanAll?: boolean } | undefined)?.offerPlanAll ?? true,
    offerInvoices: (prefs as { offerInvoices?: boolean } | undefined)?.offerInvoices ?? true,
    showAnswered: (prefs as { showAnswered?: boolean } | undefined)?.showAnswered ?? true,
    shortcuts: (prefs as { shortcuts?: boolean } | undefined)?.shortcuts ?? true,
  };
}

export type MailPrefs = ReturnType<typeof useMailPrefs>;
