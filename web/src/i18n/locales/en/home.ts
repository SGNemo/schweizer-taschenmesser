import type { Strings } from '@/strings';

export const home: Strings['home'] = {
  title: 'Overview',
  emptyTitle: 'No modules active yet',
  emptyText: 'Turn on modules in the library to see cards here.',
  toLibrary: 'Choose modules',
  noWidgets: 'The active modules offer no cards.',
  cardsLoading: 'Loading cards …',
  cardsLoaded: 'Overview is ready.',
  setupRow: {
    title: 'Still to set up',
    hint: 'These cards show something once one step is done.',
  },
  agenda: {
    title: 'Today · Tomorrow · this week',
    today: 'Today',
    tomorrow: 'Tomorrow',
    week: 'This week',
    empty: 'Nothing is coming up in the next few days.',
    emptyAction: 'Add event',
    all: 'All events',
  },
  lines: {
    label: 'The day',
    today: 'Today',
    due: 'Due',
    tomorrow: 'Tomorrow',
    inMinutes: (n: number) => `in ${n} min`,
    since: (day: string) => `(since ${day})`,
    more: (n: number) => `${n} more`,
  },
};
