/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import type { GROUPINGS, SORTS } from './settings';
import { t } from '@/strings';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  GROUPINGS: typeof GROUPINGS;
  SORTS: typeof SORTS;
}

export const fields = ({ GROUPINGS, SORTS }: FieldDeps): SettingField[] => [
  {
    key: 'view',
    get label() {
      return t.bookmarks.meta.settings.view;
    },
    get help() {
      return t.bookmarks.meta.settings.viewHelp;
    },
    type: 'select',
    get options() {
      return [
        { value: 'list', label: t.bookmarks.viewList },
        { value: 'cards', label: t.bookmarks.viewCards },
      ];
    },
  },
  {
    key: 'sort',
    get label() {
      return t.bookmarks.meta.settings.sort;
    },
    get help() {
      return t.bookmarks.meta.settings.sortHelp;
    },
    type: 'select',
    get options() {
      return SORTS.map((value) => ({ value, label: t.bookmarks.sorts[value] }));
    },
  },
  {
    key: 'groupBy',
    get label() {
      return t.bookmarks.meta.settings.groupBy;
    },
    get help() {
      return t.bookmarks.meta.settings.groupByHelp;
    },
    type: 'select',
    get options() {
      return GROUPINGS.map((value) => ({ value, label: t.bookmarks.groupings[value] }));
    },
  },
  {
    key: 'linkPreview',
    get label() {
      return t.bookmarks.meta.settings.linkPreview;
    },
    get help() {
      return t.bookmarks.meta.settings.linkPreviewHint;
    },
    type: 'boolean',
  },
  // The Bedenkzeit switches live here; Einstellungen → Finanzen links to them (COPY §10).
  {
    key: 'letGoLine',
    get label() {
      return t.finance.settings.kept;
    },
    get help() {
      return t.finance.settings.keptHint;
    },
    type: 'boolean',
    group: 'display',
  },
  {
    key: 'thinkReminder',
    get label() {
      return t.finance.settings.thinkReminder;
    },
    get help() {
      return t.finance.settings.thinkReminderHint;
    },
    type: 'boolean',
    group: 'notifications',
  },
];
