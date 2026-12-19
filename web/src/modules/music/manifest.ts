import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { tMusicMeta } from '@/strings.musicMeta';
import { settings } from './settings';

/**
 * Music (Spotify): a module with a page of its own (the former player dialog), built on the module frame. The connection lives in
 * Einstellungen → Verbindungen (connector `spotify`, `connectors/spotify`); the module has no collections: what plays, your playlists
 * and the queue are read from Spotify on request and kept only while the page is open (hidden songs: ids only, on this device).
 * Preview like the connector; switch it on in the library (Wissen). No `aiSchema`, `dataApi: false`; a chat reads what plays
 * through `chatContext`.
 */
const manifest: ModuleManifest = {
  id: 'music',
  get name() {
    return tMusicMeta.get().name;
  },
  icon: 'music',
  identity: {
    hue: 'orchid',
    hue2: 'violet',
    widget: 'cover',
    head: 'stage',
    signature: 'coverTone',
    type: 'mono',
    // Stage, player and start view are built from the first reads of the connection: head and page wait for them (0b-8).
    firstRead: true,
  },
  version: 1,
  get description() {
    return tMusicMeta.get().description;
  },
  maturity: 'preview',
  routes: [
    {
      path: '/music',
      get label() {
        return tMusicMeta.get().name;
      },
      nav: true,
      component: () => import('./routes/MusicPage'),
    },
  ],
  dataSchema: { collections: {} },
  migrations: {},
  widgets: [
    {
      id: 'player',
      get title() {
        return tMusicMeta.get().widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      to: '/music',
      component: () => import('./widgets/NowPlayingWidget'),
      setup: () => import('./widgetSetup'),
      // living scenes, package 7: a sky tile with the cover's tone as an aurora while it plays (modules/extras.md);
      // the widget places the tile itself (no spot); its aurora stays in the card and the music head, never in the
      // panorama's sky (maintainer 2026-12-02: no music veil over the overview's weather)
      picture: { step: 2 },
    },
  ],
  settings,
  dataApi: false,
  defaultEnabled: false,
  seed: { version: 1, dependsOn: [], none: 'live-data' },
  layout: 'wide',
  order: 160,
  area: 'knowledge',
  contributions: {
    onboarding: noOnboarding,
    // The sleep timer runs while the module is on, also with no page or widget open.
    services: () => import('./services'),
    // Read-only context of a chat, only where the person made it visible (concept docs/features/ai-app-access.md).
    chatContext: () => import('./chatContext'),
  },
};

export default manifest;
