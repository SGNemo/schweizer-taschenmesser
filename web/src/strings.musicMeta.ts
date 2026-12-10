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
    es: {
      name: 'Música',
      description:
        'Spotify en una página: qué suena, controles, escuchado hace poco, tus listas con portada, búsqueda y cola. Nemo no reproduce nada por sí mismo ni guarda títulos.',
      widget: 'Música',
    },
    fr: {
      name: 'Musique',
      description:
        'Spotify sur une page : ce qui joue, commandes, écoutés récemment, tes playlists avec pochette, recherche et file d’attente. Nemo ne joue rien lui-même et ne garde aucun titre.',
      widget: 'Musique',
    },
    'pt-BR': {
      name: 'Música',
      description:
        'Spotify numa página: o que toca, controles, tocadas recentemente, suas playlists com capa, busca e fila. O Nemo não toca nada sozinho e não guarda títulos.',
      widget: 'Música',
    },
  },
);
