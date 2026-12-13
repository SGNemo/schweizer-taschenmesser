/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'haptics',
    get label() {
      return t.remote.meta.haptics;
    },
    get help() {
      return t.remote.meta.hapticsHelp;
    },
    type: 'boolean',
  },
  {
    key: 'keepAwake',
    get label() {
      return t.remote.meta.keepAwake;
    },
    get help() {
      return t.remote.meta.keepAwakeHelp;
    },
    type: 'boolean',
  },
  {
    key: 'volumeKeys',
    get label() {
      return t.remote.meta.volumeKeys;
    },
    get help() {
      return t.remote.meta.volumeKeysHelp;
    },
    type: 'boolean',
  },
  {
    key: 'padSpeed',
    get label() {
      return t.remote.meta.padSpeed;
    },
    get help() {
      return t.remote.meta.padSpeedHelp;
    },
    type: 'select',
    get options() {
      const m = t.remote.meta;
      return [
        { value: 'slow', label: m.padSlow },
        { value: 'normal', label: m.padNormal },
        { value: 'fast', label: m.padFast },
      ];
    },
  },
];
