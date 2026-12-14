/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import type { HOLIDAY_REGIONS } from './holidays';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  HOLIDAY_REGIONS: typeof HOLIDAY_REGIONS;
}

export const fields = ({ HOLIDAY_REGIONS }: FieldDeps): SettingField[] => [
  {
    key: 'defaultView',
    get label() {
      return t.calendar.meta.settings.defaultView;
    },
    type: 'select',
    options: [
      {
        value: 'month',
        get label() {
          return t.calendar.meta.settings.defaultView_month;
        },
      },
      {
        value: 'week',
        get label() {
          return t.calendar.meta.settings.defaultView_week;
        },
      },
      {
        value: 'day',
        get label() {
          return t.calendar.meta.settings.defaultView_day;
        },
      },
      {
        value: 'agenda',
        get label() {
          return t.calendar.agenda;
        },
      },
      {
        value: 'year',
        get label() {
          return t.calendar.year;
        },
      },
    ],
  },
  {
    key: 'holidayRegion',
    get label() {
      return t.calendar.meta.settings.holidayRegion;
    },
    type: 'select',
    options: HOLIDAY_REGIONS.map((value) => ({
      value,
      get label() {
        return t.calendar.holidayRegions[value];
      },
    })),
    get help() {
      return t.calendar.meta.settings.holidayHelp;
    },
  },
  {
    key: 'defaultReminderTime',
    get label() {
      return t.calendar.meta.settings.defaultReminderTime;
    },
    type: 'text',
    get help() {
      return t.calendar.meta.settings.timeHelp;
    },
  },
  {
    key: 'allDayNotifyTime',
    get label() {
      return t.calendar.meta.settings.allDayNotifyTime;
    },
    type: 'text',
    get help() {
      return t.calendar.meta.settings.timeHelp;
    },
  },
];
