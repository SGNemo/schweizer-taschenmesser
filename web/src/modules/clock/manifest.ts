import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { migrations } from './migrations';
import { placeSchema } from './schema';
import { settings } from './settings';

/**
 * Uhr: places whose time is always in view (widget on the overview, list page). Offline: the zones come from `Intl`,
 * the city names from `core/time/cities.ts`. A meeting planner over the places (`?view=plan`, package 3); no own alarms
 * or timers (decisions: docs/decisions/modules.md, modules-zeit.md).
 */
const manifest: ModuleManifest = {
  id: 'clock',
  get name() {
    return t.clock.meta.name;
  },
  icon: 'globe',
  // lime is free in Planen and shares neither head nor widget with Budgets (the other lime); the compact `fokus` head
  // shows the local time large, the `dial` mark beside it (MODULE-IDENTITY.md).
  identity: {
    hue: 'lime',
    hue2: 'fern',
    widget: 'kacheln',
    head: 'standard',
    signature: 'dial',
    // the page's views „Orte | Planen“ (meeting planner, package 3): the frame holds their row from the first paint
    tabs: true,
  },
  version: 3,
  get description() {
    return t.clock.meta.description;
  },
  routes: [
    {
      path: '/clock',
      get label() {
        return t.clock.meta.name;
      },
      nav: true,
      component: () => import('./routes/ClockPage'),
    },
  ],
  dataSchema: {
    collections: {
      place: {
        schema: placeSchema,
        indexes: ['order'],
        example: { label: 'Tokyo', zone: 'Asia/Tokyo' },
      },
    },
  },
  migrations,
  widgets: [
    {
      id: 'places',
      get title() {
        return t.clock.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/ClockWidget'),
      // living scenes, package 5: sky tiles, drawn by the widget itself (`SkyTile`); no sign, the card keeps its mark
      picture: { step: 1 },
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: false,
  maturity: 'preview',
  seed: { version: 1, dependsOn: [] },
  layout: 'content',
  order: 47,
  area: 'plan',
  contributions: {
    onboarding: noOnboarding,
    aiCreateDefaults: () => import('./aiDefaults'),
    quickAdd: [
      {
        id: 'new',
        get label() {
          return t.clock.meta.quickAdd;
        },
        to: '/clock?new=1',
      },
    ],
  },
};

export default manifest;
