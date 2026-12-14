import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const SORTS = ['newest', 'title', 'kind', 'status'] as const;
export type SortMode = (typeof SORTS)[number];

/** How the list is grouped: by when it was saved (default), by first tag ("Sammlung") or by type. */
export const GROUPINGS = ['recent', 'tag', 'kind'] as const;
export type Grouping = (typeof GROUPINGS)[number];

export const settingsSchema = z.object({
  view: z.enum(['list', 'cards']),
  sort: z.enum(SORTS),
  /** Kept across visits, so a list grouped by tag stays that way. */
  groupBy: z.enum(GROUPINGS),
  /** Fetch title, description and picture of a saved link from the page itself. Off until chosen. */
  linkPreview: z.boolean(),
  /** The line "Zuletzt nicht gekauft" under the Bedenkzeit group (finance & saving package 2). On. */
  letGoLine: z.boolean(),
  /** A soft reminder "Bedenkzeit vorbei", once per item. Off. */
  thinkReminder: z.boolean(),
});
export type BookmarksSettings = z.output<typeof settingsSchema>;

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: {
    // M1: the pinboard is the default view; the list stays one choice away.
    view: 'cards',
    sort: 'newest',
    groupBy: 'recent',
    linkPreview: false,
    letGoLine: true,
    thinkReminder: false,
  } satisfies BookmarksSettings,
  fields: () => import('./settingsFields').then((m) => m.fields({ GROUPINGS, SORTS })),
};
