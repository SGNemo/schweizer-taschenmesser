/** The rows of the browser's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import type { SEARCH_ENGINES } from './lib/searchEngines';

/** (No platform import here: manifests are loaded by the database module, which would make a cycle.) */
/**
 * Settings that steer the embedded desktop tabs; Custom Tabs on Android have the system's own. The
 * preview pictures are not among them: the start tiles show them on Android too.
 */
const DESKTOP_ONLY = new Set(['httpWarning', 'blocker', 'hint']);

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  SEARCH_ENGINES: typeof SEARCH_ENGINES;
}

const allFields = ({ SEARCH_ENGINES }: FieldDeps): SettingField[] => [
  {
    key: 'engine',
    get label() {
      return t.browser.settings.engine;
    },
    type: 'select',
    get options() {
      return [
        ...SEARCH_ENGINES.map((e) => ({ value: e.id, label: e.name })),
        { value: 'custom', label: t.browser.settings.engineCustom },
      ];
    },
  },
  {
    key: 'customUrl',
    get label() {
      return t.browser.settings.customUrl;
    },
    type: 'text',
    get help() {
      return t.browser.settings.customUrlHelp;
    },
  },
  {
    key: 'history',
    get label() {
      return t.browser.settings.history;
    },
    type: 'boolean',
  },
  {
    key: 'httpWarning',
    get label() {
      return t.browser.settings.httpWarning;
    },
    type: 'boolean',
  },
  {
    key: 'blocker',
    get label() {
      return t.browser.settings.blocker;
    },
    type: 'boolean',
  },
  {
    key: 'hint',
    get label() {
      return t.browser.settings.hint;
    },
    type: 'boolean',
  },
  {
    key: 'tabPreview',
    get label() {
      return t.browser.settings.tabPreview;
    },
    get help() {
      return t.browser.settings.tabPreviewHelp;
    },
    type: 'boolean',
  },
];

/** The rows for this device (no desktop-tab rows on Android). */
export const visibleFields = (d: FieldDeps): SettingField[] =>
  allFields(d).filter((f) => !/Android/i.test(navigator.userAgent) || !DESKTOP_ONLY.has(f.key));
