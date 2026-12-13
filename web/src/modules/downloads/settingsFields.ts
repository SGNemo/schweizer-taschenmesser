/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'limitKb',
    get label() {
      return t.downloads.settings.limitKb;
    },
    type: 'number',
  },
  {
    key: 'torrentUpKb',
    get label() {
      return t.downloads.settings.torrentUpKb;
    },
    type: 'number',
  },
  {
    key: 'torrentDownKb',
    get label() {
      return t.downloads.settings.torrentDownKb;
    },
    type: 'number',
  },
  {
    key: 'seedRatio',
    get label() {
      return t.downloads.settings.seedRatio;
    },
    type: 'number',
  },
  {
    key: 'seedMinutes',
    get label() {
      return t.downloads.settings.seedMinutes;
    },
    type: 'number',
  },
];
