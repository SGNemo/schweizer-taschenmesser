/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import type { tSpotify } from '@/strings.spotify';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  tSpotify: typeof tSpotify;
}

export const fields = ({ tSpotify }: FieldDeps): SettingField[] => [
  {
    key: 'shortcuts',
    get label() {
      return tSpotify.get().shortcutsSetting;
    },
    get help() {
      return tSpotify.get().shortcutsHelp;
    },
    type: 'boolean',
  },
];
