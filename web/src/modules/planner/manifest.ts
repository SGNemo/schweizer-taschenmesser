import { noOnboarding } from '@/core/importer/types';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';
import { migrations } from './migrations';
import { assignmentSchema, daySchema, itemSchema, measureSchema, topicSchema } from './schema';
import { settings } from './settings';
import { plannerShortcuts } from './keys';

/**
 * Planer (docs/design/plan/CONCEPT.md): distributes the open things of the sources
 * (`contributions.plannable`, ToDos first) over the coming days. No `aiSchema` (docs/decisions/plan.md): the
 * global assistant, search and the data API never see the plan; it reaches a chat only as chat context, attached
 * per chat by the person and shown before sending (`chatContext.ts`), and a chat answer changes it only through the
 * „Plan einfügen“ preview and its confirm button. `dataApi: false` for the whole module (the plan, blocker labels and
 * day notes describe the user's days).
 */
/** The vars of the card's sign (living scenes, package 8), loaded only while the sign shows. */
const signVars = () => import('./picture');

const manifest: ModuleManifest = {
  id: 'planner',
  get name() {
    return t.planner.meta.name;
  },
  icon: 'chartGantt',
  identity: {
    hue: 'indigo',
    hue2: 'cobalt',
    widget: 'fortschritt',
    head: 'standard',
    signature: 'weekBars',
    type: 'sans',
  },
  version: 11,
  get description() {
    return t.planner.meta.description;
  },
  routes: [
    {
      path: '/planner',
      get label() {
        return t.planner.meta.name;
      },
      nav: true,
      component: () => import('./routes/PlannerPage'),
    },
    {
      // Focus round of one session of the plan: the shell shows it without menus (`isFocusPath`).
      path: '/planner/focus/:item',
      get label() {
        return t.focus.mode.title;
      },
      layout: 'narrow',
      component: () => import('./routes/FocusPage'),
    },
  ],
  dataSchema: {
    collections: {
      day: { schema: daySchema, indexes: ['date'] },
      item: { schema: itemSchema, indexes: [] },
      assignment: { schema: assignmentSchema, indexes: ['date', 'itemKey'] },
      // Personal (CollectionDef.personal): never in a share file or a diagnosis; the module has no data API.
      measure: { schema: measureSchema, indexes: ['key'], personal: true },
      // Topics (package 11): a title only; the members are `topic` links (`planner:t_<id>` → thing).
      topic: { schema: topicSchema, indexes: [] },
    },
  },
  dataApi: false,
  migrations,
  widgets: [
    {
      id: 'week',
      get title() {
        return t.planner.meta.widget;
      },
      defaultSize: 'm',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/WeekWidget'),
      // The sign at the end of the card head (living scenes, package 8); the kit draws it.
      picture: { step: 1, sign: 'weekBars', vars: signVars },
    },
  ],
  // Living scenes 3b: the way of today in the overview's panorama „Mein Tag“ – never a card (the week card keeps its sign).
  scene: { spot: 'way', vars: () => import('./wayScene') },
  settings,
  // One event for rules (`planner.overloaded`); no `watch`, no `actions` (docs/decisions/plan.md).
  automation: () => import('./automation'),
  defaultEnabled: false,
  maturity: 'stable',
  seed: { version: 3, dependsOn: ['todos'] },
  layout: 'split',
  order: 15,
  area: 'plan',
  requires: ['todos'],
  contributions: {
    // Its keys in the `?` sheet (QA 7 P17): texts only, the handlers stay on the page.
    shortcuts: plannerShortcuts,
    // Only its topics are link targets (package 11): `planner:t_<id>` → a thing, rel `topic`.
    linkTarget: () => import('./linkTarget'),
    notifications: () => import('./notifications'),
    plannable: () => import('./plannable'),
    onboarding: noOnboarding,
    quickAdd: [
      {
        id: 'add',
        get label() {
          return t.planner.meta.quickAdd;
        },
        to: '/planner?new=1',
      },
    ],
    services: () => import('./services'),
    calendarItems: () => import('./calendar'),
    // L7 (planner day room 4): today's plan for the „Heute“ card only – never `calendarItems`.
    planToday: () => import('./today'),
    // The plan as chat context, opt-in per chat (blocker labels and day notes only with their own switch).
    chatContext: () => import('./chatContext'),
  },
};

export default manifest;
