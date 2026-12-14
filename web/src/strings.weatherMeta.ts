import { defineBundle } from '@/core/i18n/bundle';

/**
 * The few weather texts the start path needs (manifest, settings), split off `strings.weatherPage.ts` so the page texts
 * load with the page. Every UI language, like the page bundle.
 */
export const tWeatherMeta = defineBundle(
  {
    name: 'Wetter',
    description:
      'Eine eigene Seite für das Wetter deines Ortes: jetzt, die nächsten Stunden, sieben Tage, Luft und Pollen, auf Wunsch mehrere Orte.',
    widget: 'Wetter heute',
    warnNotify: 'Bei Unwetter benachrichtigen',
    warnNotifyHelp:
      'Aus. Nemo meldet Gewitter, Sturm, Starkregen, Glätte, Hitze oder Frost für deinen Hauptort mit einer einzigen Benachrichtigung am Morgen (heute) oder Abend davor (morgen). Es sind eigene Hinweise aus der Vorhersage, keine amtlichen Warnungen. Sie funktioniert nur, solange die App läuft.',
  },
  {
    en: {
      name: 'Weather',
      description:
        'A page of its own for the weather at your place: now, the next hours, seven days, air and pollen, several places if you like.',
      widget: 'Weather today',
      warnNotify: 'Notify about severe weather',
      warnNotifyHelp:
        'Off. Nemo reports thunderstorms, storm, heavy rain, ice, heat or frost for your main place with a single notification in the morning (today) or the evening before (tomorrow). These are own hints from the forecast, not official warnings. It only works while the app is running.',
    },
  },
);
