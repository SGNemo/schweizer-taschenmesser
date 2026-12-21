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
    calendar: {
      heading: 'Kalender',
      today: 'Heute',
      tomorrow: 'Morgen',
      more: (n: number) => `+ ${n} weitere`,
      count: (n: number) => (n === 1 ? '1 Termin in 7 Tagen' : `${n} Termine in 7 Tagen`),
      empty: 'Keine Termine in den nächsten 7 Tagen',
    },
    mail: {
      heading: 'Posteingang',
      unread: (n: number) => `${n} ungelesen`,
      allRead: 'Alles gelesen',
    },
    weather: {
      range: (max: string, min: string) => `${max} / ${min}`,
      noPlace: 'Wähle in Nemo einen Ort fürs Wetter',
      off: 'Wetter ist in Nemo ausgeschaltet',
      none: 'Noch keine Vorhersage – öffne das Wetter in Nemo',
    },
    settings: {
      group: 'Startbildschirm',
      titles: 'Titel in den Widgets „Heute“ und „Kalender“ zeigen',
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
      calendar: {
        heading: 'Calendar',
        today: 'Today',
        tomorrow: 'Tomorrow',
        more: (n: number) => `+ ${n} more`,
        count: (n: number) => (n === 1 ? '1 appointment in 7 days' : `${n} appointments in 7 days`),
        empty: 'No appointments in the next 7 days',
      },
      mail: {
        heading: 'Inbox',
        unread: (n: number) => `${n} unread`,
        allRead: 'All read',
      },
      weather: {
        range: (max: string, min: string) => `${max} / ${min}`,
        noPlace: 'Choose a place for the weather in Nemo',
        off: 'Weather is switched off in Nemo',
        none: 'No forecast yet – open the weather in Nemo',
      },
      settings: {
        group: 'Home screen',
        titles: 'Show titles in the “Today” and “Calendar” widgets',
        titlesLine: 'Off: only the count',
        titlesHint:
          'Anyone who looks at your phone sees the home screen. To add a widget, long-press an empty spot on the home screen and choose “Widgets”.',
      },
    },
  },
);
