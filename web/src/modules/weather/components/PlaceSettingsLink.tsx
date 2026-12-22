/** On the module's settings page: the way to place and picture, which the overview shares (Einstellungen → Verbindungen). */
import { useNavigate } from 'react-router';
import { settingsPath } from '@/core/settings/registry/paths';
import { tWeatherPage } from '@/strings.weatherPage';
import { Button, SettingRow } from '@/ui';

export default function PlaceSettingsLink() {
  const tx = tWeatherPage.use();
  const navigate = useNavigate();
  return (
    <SettingRow label={tx.placeSettings} description={tx.placeSettingsHint}>
      <Button onClick={() => void navigate(settingsPath('verbindungen', 'weather'))}>
        {tx.placeSettingsOpen}
      </Button>
    </SettingRow>
  );
}
