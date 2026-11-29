import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { aiSchema } from './ai';
import { migrations } from './migrations';
import { onboarding } from './onboarding';
import { itemSchema, listSchema } from './schema';
import { settings } from './settings';

/** Living scenes, package 7: the picture's vars hook, loaded only when a picture shows (a `const`, so `check:modules`
 * does not count it as a widget file). */
const pictureVars = () => import('./picture');

const manifest: ModuleManifest = {
  id: 'lists',
  get name() {
    return t.lists.meta.name;
  },
  icon: 'cart',
  identity: {
    hue: 'orchid',
    hue2: 'violet',
    widget: 'checkliste',
    head: 'standard',
    signature: 'receipt',
    tabs: true,
  },
  version: 3,
  get description() {
    return t.lists.meta.description;
  },
  routes: [
    {
      path: '/lists',
      get label() {
        return t.lists.meta.route;
      },
      nav: true,
      component: () => import('./routes/ListsPage'),
    },
  ],
  dataSchema: {
    collections: {
      list: { schema: listSchema, indexes: ['kind'] },
      item: { schema: itemSchema, indexes: ['listId', 'done'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'open',
      get title() {
        return t.lists.meta.widget;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/OpenListsWidget'),
    },
    {
      id: 'packing',
      get title() {
        return t.lists.meta.widgetPacking;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      // Progress bars of the trips under way: the frame follows the body, not the module default (checklist).
      variant: 'fortschritt',
      component: () => import('./widgets/PackingWidget'),
      // living scenes, package 7: the camp on the near shore (modules/extras.md)
      picture: { step: 2, spot: 'camp', vars: pictureVars },
    },
  ],
  aiSchema,
  settings,
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 3, dependsOn: [] },
  layout: 'content',
  order: 90,
  area: 'household',
  automation: () => import('./automation'),
  contributions: {
    onboarding,
    quickAdd: [
      {
        id: 'item',
        get label() {
          return t.lists.meta.quickAdd;
        },
        to: '/lists?new=1',
      },
    ],
    services: () => import('./services'),
    plannable: () => import('./plannable'),
    // Its panel under an expanded plan row (planner hub 2, package 4a); mounted by `core/modules/PlanPanelHost` only.
    planPanel: () => import('./components/PlanPanel'),
    linkTarget: () => import('./linkTarget'),
    aiCreateDefaults: () => import('./aiDefaults'),
  },
};

export default manifest;
