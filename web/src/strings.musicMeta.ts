import { defineBundle } from '@/core/i18n/bundle';

/**
 * The few music texts the start path needs (manifest), split off `strings.musicPage.ts` so the page texts
 * load with the page. Every UI language, like the page bundle.
 */
export const tMusicMeta = defineBundle(
  {
    name: 'Musik',
    description:
      'Spotify auf einer Seite: was gerade läuft, Steuerung, Playlists, Suche und Warteschlange. Nemo spielt selbst nichts ab und speichert keine Titel.',
    widget: 'Musik',
  },
  {
    en: {
      name: 'Music',
      description:
        'Spotify on one page: what’s playing, controls, playlists, search and the queue. Nemo plays nothing itself and stores no tracks.',
      widget: 'Music',
    },
  },
);
