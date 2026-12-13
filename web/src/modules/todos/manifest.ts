import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { migrations } from './migrations';
import { listSchema, taskSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

const manifest: ModuleManifest = {
  id: 'todos',
  get name() {
    return t.todos.meta.name;
  },
  icon: 'checklist',
  identity: {
    hue: 'moss',
    hue2: 'lime',
    widget: 'fokus',
    head: 'standard',
    tabs: true,
    signature: 'todayCard',
  },
  version: 8,
  get description() {
    return t.todos.meta.description;
  },
  routes: [
    {
      path: '/todos',
      get label() {
        return t.todos.meta.route;
      },
      nav: true,
      component: () => import('./routes/TodosPage'),
    },
    {
      // Focus screen: the shell shows it without menus (`isFocusPath`).
      path: '/todos/focus/:taskId',
      get label() {
        return t.focus.mode.title;
      },
      layout: 'narrow',
      component: () => import('./routes/FocusPage'),
    },
  ],
  dataSchema: {
    collections: {
      list: { schema: listSchema, indexes: ['order'] },
      task: { schema: taskSchema, indexes: ['listId', 'dueDate', 'parentId'] },
    },
  },
  migrations,
  widgets: [
    {
      id: 'next',
      // The one ToDo card (pictures round 2): „Jetzt dran“, „Heute“, „Danach“; the key `todos:next` stays, so layouts
      // keep working, and `todos:open` maps onto it (`LEGACY_WIDGET_KEYS`). Titled „Heute“ since it also holds the
      // routines' and habits' rows of the day (QA round 7 H3).
      get title() {
        return t.focus.todayCard.title;
      },
      defaultSize: 'l',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/NextWidget'),
      // the lake – one boat per thing ticked today; upright at the card's right edge in the wide place, the strip
      // elsewhere; the fallback sign is the today card
      picture: {
        step: 2,
        spot: 'lake',
        sign: 'ticks',
        wide: 'upright',
        vars: () => import('./picture'),
      },
    },
  ],
  aiSchema: () => import('./ai').then((m) => m.aiSchema),
  settings,
  defaultEnabled: true,
  maturity: 'stable',
  seed: { version: 3, dependsOn: [] },
  layout: 'split',
  order: 20,
  area: 'plan',
  automation: () => import('./automation'),
  contributions: {
    attention: () => import('./attention'),
    notifications: () => import('./notifications'),
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'task',
        get label() {
          return t.todos.meta.quickAdd;
        },
        to: '/todos?new=1',
      },
    ],
    calendarItems: () => import('./calendar'),
    plannable: () => import('./plannable'),
    // Its panel under an expanded plan row (planner hub 2, package 4a); mounted by `core/modules/PlanPanelHost` only.
    planPanel: () => import('./components/PlanPanel'),
    // What a link to one of these says about its target (alive, gone); read through `resolveLink` only.
    linkTarget: () => import('./linkTarget'),
    aiCreateDefaults: () => import('./aiDefaults'),
    services: () => import('./services'),
  },
};

export default manifest;
