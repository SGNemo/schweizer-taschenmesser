import { onboarding } from './onboarding';
import { ALL_WIDGET_SIZES, type ModuleManifest } from '@/core/modules/types';
import { aiSchema } from './ai';
import { migrations } from './migrations';
import { calendarSchema, eventSchema, externalEventSchema } from './schema';
import { settings } from './settings';
import { t } from '@/strings';

/** Living scenes, package 7: the picture's vars hook, loaded only when a picture shows (a `const`, so `check:modules`
 * does not count it as a widget file). */
const pictureVars = () => import('./picture');

const manifest: ModuleManifest = {
  id: 'calendar',
  get name() {
    return t.calendar.meta.name;
  },
  icon: 'calendar',
  identity: {
    hue: 'sky',
    hue2: 'ocean',
    widget: 'zeitleiste',
    head: 'standard',
    tabs: true,
    signature: 'calendarLeaf',
  },
  version: 5,
  get description() {
    return t.calendar.meta.description;
  },
  routes: [
    {
      path: '/calendar',
      get label() {
        return t.calendar.meta.route;
      },
      nav: true,
      component: () => import('./routes/CalendarPage'),
    },
  ],
  dataSchema: {
    collections: {
      event: { schema: eventSchema, indexes: ['startDate'] },
      calendar: { schema: calendarSchema, indexes: ['order'], dataApi: false },
      external: { schema: externalEventSchema, indexes: ['startDate', 'source'], dataApi: false },
    },
  },
  migrations,
  widgets: [
    {
      id: 'today',
      get title() {
        return t.calendar.meta.widget;
      },
      defaultSize: 'l',
      sizes: ALL_WIDGET_SIZES,
      component: () => import('./widgets/TodayWidget'),
      // living scenes, package 7: birds on the wire (modules/extras.md)
      picture: { step: 2, spot: 'wire', vars: pictureVars },
    },
    {
      id: 'next',
      get title() {
        return t.widgets.next;
      },
      defaultSize: 's',
      sizes: ALL_WIDGET_SIZES,
      // One figure ("in 20 Min"), not a time rail: the card has the shape of its content.
      variant: 'kennzahl',
      component: () => import('./widgets/NextWidget'),
    },
  ],
  aiSchema,
  settings,
  defaultEnabled: true,
  maturity: 'stable',
  seed: { version: 4, dependsOn: [] },
  layout: 'full',
  order: 10,
  area: 'plan',
  automation: () => import('./automation'),
  contributions: {
    attention: () => import('./attention'),
    // What a link to one of these says about its target (alive, gone); read through `resolveLink` only.
    linkTarget: () => import('./linkTarget'),
    // An appointment's panel under its blocker row in the planner (planner hub 2, package 9): own data only.
    planPanel: () => import('./components/PlanPanel'),
    onboarding: onboarding,
    quickAdd: [
      {
        id: 'event',
        get label() {
          return t.calendar.meta.quickAdd;
        },
        to: '/calendar?new=1',
      },
    ],
    calendarItems: () => import('./calendar'),
    notifications: () => import('./notifications'),
    aiCreateDefaults: () => import('./aiDefaults'),
    services: () => import('./services'),
    externalCalendar: () => import('./external'),
  },
};

export default manifest;
