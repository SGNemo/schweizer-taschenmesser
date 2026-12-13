import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { itemSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'bookmarks',
  get name() {
    return t.bookmarks.meta.name;
  },
  icon: 'bookmark',
  identity: {
    hue: 'indigo',
    hue2: 'cobalt',
    widget: 'kacheln',
    head: 'standard',
    tabs: true,
    signature: 'pinboard',
  },
  version: 6,
  get description() {
    return t.bookmarks.meta.description;
  },
  routes: [
    {
      path: '/bookmarks',
      get label() {
        return t.bookmarks.meta.route;
      },
      nav: true,
      component: () => import('./routes/BookmarksPage'),
    },
    {
      path: '/bookmarks/read/:id',
      get label() {
        return t.bookmarks.reader.mode;
      },
      layout: 'content',
      component: () => import('./routes/ReaderPage'),
    },
  ],
  dataSchema: {
    collections: {
      item: { schema: itemSchema, indexes: ['done', 'kind', '*tags'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'recent',
      get title() {
        return t.bookmarks.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/RecentWidget'),
    },
    {
      id: 'links',
      get title() {
        return t.bookmarks.meta.widgetLinks;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/LinksWidget'),
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 3, dependsOn: [] },
  layout: 'wide',
  order: 70,
  area: 'knowledge',
  contributions: {
    linkTarget: () => import('./linkTarget'),
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'item',
        get label() {
          return t.bookmarks.meta.quickAdd;
        },
        to: '/bookmarks?new=1',
      },
    ],
    services: () => import('./services'),
    // "Bedenkzeit vorbei": a soft reminder, once per item, only with the switch on (off by default).
    notifications: () => import('./notifications'),
    plannable: () => import('./plannable'),
    // Its panel under an expanded plan row (planner hub 2, package 4a); mounted by `core/modules/PlanPanelHost` only.
    planPanel: () => import('./components/PlanPanel'),
  },
};

export default manifest;
