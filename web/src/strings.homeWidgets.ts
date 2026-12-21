import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of the Android home-screen widgets: what the page hands the widgets „Heute“ (`widgetSnapshot.ts`) and „Wetter“
 * (`weatherWidget.ts`), and the
 * switch under Einstellungen → Schnellerfassung. The widgets' fixed labels (button names, picker texts) are Android
 * resources of the plugin (`src-tauri/plugins/home-widgets/android/src/main/res/values*`).
 */
export const tHomeWidgets = defineBundle(
  {
    today: {
      heading: 'Heute',
      more: (n: number) => `+ ${n} weitere`,
      count: (n: number) => (n === 1 ? '1 Eintrag heute' : `${n} Einträge heute`),
      empty: 'Für heute steht nichts mehr an',
      stamp: (time: string) => `Stand ${time}`,
    },
    weather: {
      range: (max: string, min: string) => `${max} / ${min}`,
      noPlace: 'Wähle in Nemo einen Ort fürs Wetter',
      off: 'Wetter ist in Nemo ausgeschaltet',
      none: 'Noch keine Vorhersage – öffne das Wetter in Nemo',
    },
    settings: {
      group: 'Startbildschirm',
      titles: 'Titel im Widget „Heute“ zeigen',
      titlesLine: 'Aus: nur die Anzahl',
      titlesHint:
        'Den Startbildschirm sieht jeder, der auf dein Handy schaut. Ein Widget fügst du hinzu, indem du lange auf eine freie Stelle des Startbildschirms drückst und „Widgets“ wählst.',
    },
  },
  {
    en: {
      today: {
        heading: 'Today',
        more: (n: number) => `+ ${n} more`,
        count: (n: number) => (n === 1 ? '1 entry today' : `${n} entries today`),
        empty: 'Nothing left for today',
        stamp: (time: string) => `As of ${time}`,
      },
      weather: {
        range: (max: string, min: string) => `${max} / ${min}`,
        noPlace: 'Choose a place for the weather in Nemo',
        off: 'Weather is switched off in Nemo',
        none: 'No forecast yet – open the weather in Nemo',
      },
      settings: {
        group: 'Home screen',
        titles: 'Show titles in the “Today” widget',
        titlesLine: 'Off: only the count',
        titlesHint:
          'Anyone who looks at your phone sees the home screen. To add a widget, long-press an empty spot on the home screen and choose “Widgets”.',
      },
    },
  },
);
