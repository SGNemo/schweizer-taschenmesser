import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { tWeatherMeta } from '@/strings.weatherMeta';
import { settings } from './settings';

/**
 * Weather: a module with a page of its own (the former preview dialog), built on the module frame. The place and the switch live in
 * Einstellungen → Verbindungen (shared scope `weather`, `core/weather`); the module has no collections: the forecast comes from
 * open-meteo.com on request and is cached on the device only. Not for the data API and no `aiSchema`; a chat reads the cached
 * forecast through `chatContext`.
 */
const manifest: ModuleManifest = {
  id: 'weather',
  get name() {
    return tWeatherMeta.get().name;
  },
  icon: 'cloudSun',
  identity: {
    hue: 'cobalt',
    hue2: 'sky',
    widget: 'himmel',
    head: 'stage',
    signature: 'sky',
    type: 'thin',
    shape: 'round',
    // The severe-weather hint above the head comes with the forecast: head and page wait for it (0b-8).
    firstRead: true,
  },
  version: 1,
  get description() {
    return tWeatherMeta.get().description;
  },
  maturity: 'stable',
  routes: [
    {
      path: '/weather',
      get label() {
        return tWeatherMeta.get().name;
      },
      nav: true,
      component: () => import('./routes/WeatherPage'),
    },
  ],
  dataSchema: { collections: {} },
  migrations: {},
  widgets: [
    {
      id: 'today',
      get title() {
        return tWeatherMeta.get().widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      to: '/weather',
      component: () => import('./widgets/WeatherWidget'),
      setup: () => import('./widgetSetup'),
      // the built exception (CONCEPT-KIT §4): always its own scene, untouched by "Bilder"
      picture: { step: 2, own: true },
    },
  ],
  settings,
  dataApi: false,
  defaultEnabled: true,
  seed: { version: 1, dependsOn: [], none: 'live-data' },
  layout: 'wide',
  order: 45,
  area: 'plan',
  contributions: {
    onboarding: noOnboarding,
    // Severe-weather hints from the cached forecast: "Jetzt wichtig" always, a notification only when switched on.
    attention: () => import('./attention'),
    notifications: () => import('./notifications'),
    // Read-only context of a chat, only where the person made it visible (concept docs/features/ai-app-access.md).
    chatContext: () => import('./chatContext'),
  },
};

export default manifest;
