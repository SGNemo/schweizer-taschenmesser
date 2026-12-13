/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'tileUrl',
    get label() {
      return t.maps.settings.tileUrl;
    },
    get help() {
      return t.maps.settings.tileUrlHelp;
    },
    type: 'text',
  },
  {
    key: 'searchUrl',
    get label() {
      return t.maps.settings.searchUrl;
    },
    get help() {
      return t.maps.settings.searchUrlHelp;
    },
    type: 'text',
  },
  {
    key: 'routingUrl',
    get label() {
      return t.maps.settings.routingUrl;
    },
    get help() {
      return t.maps.settings.routingUrlHelp;
    },
    type: 'text',
  },
  {
    key: 'transitUrl',
    get label() {
      return t.maps.settings.transitUrl;
    },
    get help() {
      return t.maps.settings.transitUrlHelp;
    },
    type: 'text',
  },
  {
    key: 'offlineOnly',
    get label() {
      return t.maps.settings.offlineOnly;
    },
    get help() {
      return t.maps.settings.offlineOnlyHelp;
    },
    type: 'boolean',
  },
  {
    key: 'overpassUrl',
    get label() {
      return t.maps.settings.overpassUrl;
    },
    get help() {
      return t.maps.settings.overpassUrlHelp;
    },
    type: 'text',
  },
  {
    key: 'showBuildProgress',
    get label() {
      return t.maps.settings.showBuildProgress;
    },
    get help() {
      return t.maps.settings.showBuildProgressHelp;
    },
    type: 'boolean',
  },
  {
    key: 'regionUrl',
    get label() {
      return t.maps.settings.regionUrl;
    },
    get help() {
      return t.maps.settings.regionUrlHelp;
    },
    type: 'text',
  },
];
