import { defineBundle } from '@/core/i18n/bundle';

/** Texts of the Basis/Erweitert view ("Erweitert" switch, "Mehr Felder", settings row), every UI language. */
export const tAdvanced = defineBundle(
  {
    switchLabel: 'Mehr Felder anzeigen',
    switchHint:
      'Blendet in diesem Modul zusätzliche Felder und seltene Funktionen ein, zum Beispiel Kategorien, Notizen oder Wiederholungen.',
    moreFields: 'Mehr Felder',
    moreFieldsAria: 'Mehr Felder anzeigen',
    settings: {
      title: 'Mehr Felder anzeigen',
      description:
        'Standard: Module zeigen, was du täglich brauchst. Hier schaltest du für alle Module zusätzliche Felder und seltene Funktionen dazu.',
      keywords: ['erweitert', 'basis', 'einfach', 'spezialfelder', 'mehr felder'],
      all: 'In allen Modulen mehr Felder anzeigen',
      allHint:
        'Der Schalter „Mehr Felder anzeigen“ im Kopf eines Moduls gilt dann nur für dieses Modul und überschreibt diese Einstellung.',
    },
  },
  {
    en: {
      switchLabel: 'Show more fields',
      switchHint:
        'Adds extra fields and rarely used functions to this module, for example categories, notes or repeats.',
      moreFields: 'More fields',
      moreFieldsAria: 'Show more fields',
      settings: {
        title: 'Show more fields',
        description:
          'By default modules show what you need every day. Here you add extra fields and rarely used functions to all modules.',
        keywords: ['advanced', 'basic', 'simple', 'special fields', 'more fields'],
        all: 'Show more fields in all modules',
        allHint:
          'The "Show more fields" switch in a module header then applies to that module only and overrides this setting.',
      },
    },
  },
);
