import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { aiSchema } from './ai';
import { migrations } from './migrations';
import { listSchema, taskSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

/** The lake's vars (living scenes, package 6), loaded only when the picture shows; kept outside `widgets`, whose
 * `import()` calls check-modules counts as widget files. */
const lakeVars = () => import('./picture');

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
  version: 6,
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
      // The "Heute" card (focus audit 2); the key `todos:next` stays, so layouts keep working.
      get title() {
        return t.focus.plan.title;
      },
      defaultSize: 'l',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/NextWidget'),
    },
    {
      id: 'open',
      get title() {
        return t.todos.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      // The module's main shape is "fokus" (the Heute card); the open list is the checklist next to it.
      variant: 'checkliste',
      component: () => import('./widgets/OpenTasksWidget'),
      // Living scenes, package 6: the lake – one boat per thing ticked today; the fallback sign is the today card.
      picture: { step: 2, spot: 'lake', sign: 'ticks', vars: lakeVars },
    },
  ],
  aiSchema,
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
