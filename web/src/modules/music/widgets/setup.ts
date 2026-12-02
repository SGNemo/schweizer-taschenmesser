import { useConnectorStatus } from '@/core/connectors/state';
import type { WidgetSetupStep } from '@/core/modules/types';
import { settingsPath } from '@/core/settings/registry/paths';
import { tMusicPage } from '@/strings.musicPage';
import { def } from '../useNowPlaying';

/**
 * `WidgetDef.setup` of the mini player: not set up while no player is connected with "Anzeigen" (the same test as
 * `useNowPlayingAvailable`, the widget's "nicht verbunden" state).
 */
export default function useMusicSetup(): WidgetSetupStep | null | undefined {
  const tm = tMusicPage.use();
  const status = useConnectorStatus(def?.id ?? '');
  if (!status) return undefined;
  const on =
    !!def?.nowPlaying &&
    status.state !== 'disconnected' &&
    status.state !== 'expired' &&
    status.features.includes('show');
  return on
    ? null
    : {
        action: tm.widgetConnect,
        to: settingsPath('verbindungen'),
        stepId: 'core.connectors',
      };
}
