/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import type { hourOptions } from './settings';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  hourOptions: typeof hourOptions;
}

const workField = (key: 'workFrom' | 'workTo', { hourOptions }: FieldDeps): SettingField => ({
  key,
  get label() {
    return t.clock.meta[key];
  },
  get help() {
    return t.clock.meta.workHelp;
  },
  type: 'select',
  options: key === 'workFrom' ? hourOptions(0, 23) : hourOptions(1, 24),
});

export const fields = (d: FieldDeps): SettingField[] => [
  {
    key: 'showZone',
    get label() {
      return t.clock.meta.showZone;
    },
    get help() {
      return t.clock.meta.showZoneHelp;
    },
    type: 'boolean',
  },
  workField('workFrom', d),
  workField('workTo', d),
  {
    key: 'weather',
    get label() {
      return t.clock.meta.weather;
    },
    get help() {
      return t.clock.meta.weatherHelp;
    },
    type: 'boolean',
  },
];
