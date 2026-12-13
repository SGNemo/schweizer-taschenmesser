/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import type { tWeatherMeta } from '@/strings.weatherMeta';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  tWeatherMeta: typeof tWeatherMeta;
}

export const fields = ({ tWeatherMeta }: FieldDeps): SettingField[] => [
  {
    key: 'warnNotify',
    get label() {
      return tWeatherMeta.get().warnNotify;
    },
    get help() {
      return tWeatherMeta.get().warnNotifyHelp;
    },
    type: 'boolean',
  },
];
