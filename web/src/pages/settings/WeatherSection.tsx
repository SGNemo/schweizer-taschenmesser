import { PlaceSearch } from '@/core/weather/PlaceSearch';
import {
  chooseWeatherPlace,
  clearWeatherPlace,
  sceneModeOf,
  setWeatherEnabled,
  setWeatherScene,
  setWeatherSky,
  setWeatherOfficial,
  officialOn,
  skyOn,
  useWeatherSettings,
  type SceneMode,
} from '@/core/weather/settings';
import { tWeather } from '@/strings.weather';
import { tWeatherPage } from '@/strings.weatherPage';
import { Button, SelectField, Switch, SettingRow } from '@/ui';
import { usePictures } from '@/stores/ui';
import { pictureGate } from '@/ui/scene';
import { t } from '@/strings';
import styles from './settings.module.css';

/** Weather line: the switch, the chosen place and a place search (one request per search, on a click). */
export function WeatherSection() {
  const tx = tWeather.use();
  const tp = tWeatherPage.use();
  const [settings] = useWeatherSettings();
  // "Bilder: Dezent" and "Aufgeräumt" draw the head without a scene whatever the setting says (QA round 7, W5).
  const noScene = !pictureGate(usePictures()).scene;
  if (!settings) return null;
  return (
    <>
      <SettingRow id="weather--enabled" label={tx.enable} description={tx.enableHint}>
        <Switch
          label={tx.enable}
          labelHidden
          checked={settings.enabled}
          onChange={(enabled) => void setWeatherEnabled(enabled)}
        />
      </SettingRow>
      <SettingRow
        id="weather--place"
        label={tx.placeLabel}
        description={tx.privacy}
        hint={tx.privacyMore}
        stacked
      >
        <p data-testid="weather-place" className={styles.placeName}>
          {settings.place || tx.placeNone}
        </p>
        {settings.place ? (
          <Button variant="ghost" onClick={() => void clearWeatherPlace()}>
            {tx.remove}
          </Button>
        ) : null}
        <PlaceSearch
          testId="weather-results"
          onPick={(r) => chooseWeatherPlace(r.label, r.lat, r.lon)}
          footer={
            <p data-testid="weather-attribution" className={styles.muted}>
              {tx.attribution}{' '}
              <a href="https://open-meteo.com/" target="_blank" rel="noreferrer noopener">
                {tx.attributionLink}
              </a>
              {' · '}
              {tx.creditWarnings} · {tx.creditAurora}
            </p>
          }
        />
      </SettingRow>
      <SettingRow
        id="weather--scene"
        label={tp.sceneSetting}
        hint={tp.sceneSettingMore}
        // Without scenes ("Bilder: Dezent" or "Aufgeräumt") the head is "Schlicht" whatever this says: the row says so.
        description={
          noScene
            ? `${tp.sceneSettingHelp} ${t.settings.pictures.weatherNote}`
            : tp.sceneSettingHelp
        }
      >
        <SelectField
          label={tp.sceneSetting}
          labelHidden
          value={sceneModeOf(settings)}
          onChange={(e) => void setWeatherScene(e.target.value as SceneMode)}
        >
          <option value="motion">{tp.sceneMotion}</option>
          <option value="still">{tp.sceneStill}</option>
          <option value="plain">{tp.scenePlain}</option>
        </SelectField>
      </SettingRow>
      <SettingRow
        id="weather--sky"
        label={tp.skySetting}
        description={tp.skySettingHelp}
        hint={tp.skySettingMore}
      >
        <Switch
          label={tp.skySetting}
          labelHidden
          checked={skyOn(settings)}
          onChange={(on) => void setWeatherSky(on)}
        />
      </SettingRow>
      <SettingRow
        id="weather--official"
        label={tp.officialSetting}
        description={tp.officialSettingHelp}
      >
        <Switch
          label={tp.officialSetting}
          labelHidden
          checked={officialOn(settings)}
          onChange={(on) => void setWeatherOfficial(on)}
        />
      </SettingRow>
    </>
  );
}
