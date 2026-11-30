import { useMemo } from 'react';
import { Link } from 'react-router';
import { moonNow } from '@/core/sky/moonDay';
import { dateTimeFormat } from '@/core/i18n/format';
import { now } from '@/core/time/now';
import { placeNowIso, rainsNow } from '@/core/weather/logic';
import { conditionId, inkOf, sceneHourOf } from '@/core/weather/scene';
import { skyOn, useWeatherSettings } from '@/core/weather/settings';
import { useWeather } from '@/core/weather/useWeather';
import { usePictures } from '@/stores/ui';
import { tWeather } from '@/strings.weather';
import { CARD_QUIET_SHARE, ScenePorthole, useSmallScene, WeatherScene } from '@/ui/weather-scene';
import styles from './CockpitStats.module.css';

/**
 * The weather tile of the cockpit's large display (maintainer 2026-11-29: "im Cockpit-Modus fehlt mir die schöne
 * Wetter-Grafik"): place, temperature and the word in the tile's anatomy (label → value → context), on the weather
 * card's own scene (the kit's card scene, no other drawing): the text on its quiet left in the scene's ink, the rain
 * hint an opaque chip. Under "Ruhig" or "Modulfarben: Aus" the plain tile with the porthole; under "Bilder:
 * Aufgeräumt" no tile, the large display as before. Only while the weather card is not on the cockpit (the overview's
 * rule for its weather line): never the same weather scene twice on one page. Asks nothing the weather card does not (cached forecast, main
 * place); no place yet: no tile.
 */
export default function CockpitWeather() {
  const tx = tWeather.use();
  const weather = useWeather();
  const [settings] = useWeatherSettings();
  const tidy = usePictures() === 'tidy';
  const lat = settings?.lat ?? 0;
  const lon = settings?.lon ?? 0;
  const tz = weather?.forecast.tz;
  const moonOn = !!weather && skyOn(settings);
  const minute = Math.floor(now() / 60_000);
  const moon = useMemo(
    () => (moonOn ? moonNow(minute * 60_000, lat, lon, tz) : undefined),
    [moonOn, minute, lat, lon, tz],
  );
  const scene = useSmallScene(weather, lat, moon);
  if (tidy || !weather || !scene) return null;
  const f = weather.forecast;
  const word =
    tx.conditions[conditionId(f.code, f.group, sceneHourOf(f, placeNowIso(f, weather.at, now())))];
  const rain =
    rainsNow(f.code, f.group) || !f.rainFrom || weather.stale ? undefined : tx.rainFrom(f.rainFrom);
  // an old reading says so, as on the weather card (a cockpit often stays open for hours)
  const stale = weather.stale
    ? tx.asOf(dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(weather.at))
    : undefined;
  const pictured = !scene.calm;
  return (
    <div
      className={`${styles.tile} ${styles.weather}`}
      data-testid="cockpit-weather"
      data-variant={pictured ? 'scene' : 'porthole'}
      data-ink={pictured ? inkOf(scene) : undefined}
    >
      {pictured ? (
        <div className={styles.weatherBackdrop}>
          <WeatherScene state={scene} quietShare={CARD_QUIET_SHARE} />
        </div>
      ) : (
        <span className={styles.weatherSky}>
          <ScenePorthole state={scene} size={64} />
        </span>
      )}
      {/* measured by the scene (`useSceneFit`): the land begins below the lowest text row, right of the text's end */}
      <div className={styles.weatherText} data-scene-text="">
        <span className={styles.label}>{weather.place.split(',')[0]}</span>
        <Link to="/weather" className={styles.value}>
          {tx.temp(f.temp)}
        </Link>
        <span className={`${styles.context} ${styles.weatherWord}`}>
          <span>{[word, stale].filter(Boolean).join(' · ')}</span>
          {rain ? <span className={styles.weatherRain}>{rain}</span> : null}
        </span>
      </div>
    </div>
  );
}
