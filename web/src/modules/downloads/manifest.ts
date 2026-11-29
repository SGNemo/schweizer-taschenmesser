import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { settings } from './settings';

/**
 * Download manager (desktop only). The jobs live in the Rust side (persisted there, resumed after a
 * restart), so the module has no collections, no `aiSchema` and `dataApi: false`: what you download
 * is nobody else's business. Nothing starts without a click and nothing downloaded is ever opened.
 */
/** The vars of the card's sign (living scenes, package 8), loaded only while the sign shows. */
const signVars = () => import('./picture');

const manifest: ModuleManifest = {
  id: 'downloads',
  get name() {
    return t.downloads.meta.name;
  },
  icon: 'download',
  identity: {
    hue: 'cobalt',
    hue2: 'sky',
    widget: 'fortschritt',
    head: 'standard',
    signature: 'arrowProgress',
    type: 'mono',
  },
  version: 1,
  get description() {
    return t.downloads.meta.description;
  },
  platforms: ['desktop'],
  // Stable since UI audit 2026-11, package V-1 (maintainer's approval of 2026-11-09); the torrent part stays opt-in.
  maturity: 'stable',
  routes: [
    {
      path: '/downloads',
      get label() {
        return t.downloads.meta.name;
      },
      nav: true,
      component: () => import('./routes/DownloadsPage'),
    },
  ],
  dataSchema: { collections: {} },
  migrations: {},
  widgets: [
    {
      id: 'running',
      get title() {
        return t.downloads.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/RunningWidget'),
      // The sign at the end of the card head (living scenes, package 8); the kit draws it.
      picture: { step: 1, sign: 'arrowBand', vars: signVars },
    },
  ],
  settings,
  dataApi: false,
  defaultEnabled: false,
  seed: { version: 1, dependsOn: [], none: 'live-data' },
  layout: 'content',
  order: 195,
  area: 'system',
  contributions: {
    onboarding: noOnboarding,
    // switching the module off stops the torrent engine (DL2)
    services: () => import('./services'),
  },
};

export default manifest;
