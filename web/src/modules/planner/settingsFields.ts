/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import type { formatMinutes } from '@/core/i18n/format';
import { t } from '@/strings';
import type { BUFFER_SHARES, HORIZONS, LOW_ENERGY_SHARES, MAX_SESSIONS } from './settings';

const s = () => t.planner.meta.settings;

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  formatMinutes: typeof formatMinutes;
  BUFFER_SHARES: typeof BUFFER_SHARES;
  HORIZONS: typeof HORIZONS;
  MAX_SESSIONS: typeof MAX_SESSIONS;
  LOW_ENERGY_SHARES: typeof LOW_ENERGY_SHARES;
}

export const fields = ({
  formatMinutes,
  BUFFER_SHARES,
  HORIZONS,
  MAX_SESSIONS,
  LOW_ENERGY_SHARES,
}: FieldDeps): SettingField[] => [
  {
    key: 'availableWeekday',
    type: 'number',
    get label() {
      return s().availableWeekday;
    },
    get help() {
      return s().availableWeekdayHelp;
    },
  },
  {
    key: 'windowWeekday',
    type: 'text',
    get label() {
      return s().windowWeekday;
    },
    get help() {
      return s().windowWeekdayHelp;
    },
  },
  {
    key: 'availableSaturday',
    type: 'number',
    get label() {
      return s().availableSaturday;
    },
    get help() {
      return s().availableSaturdayHelp;
    },
  },
  {
    key: 'windowSaturday',
    type: 'text',
    get label() {
      return s().windowSaturday;
    },
    get help() {
      return s().windowSaturdayHelp;
    },
  },
  {
    key: 'availableSunday',
    type: 'number',
    get label() {
      return s().availableSunday;
    },
    get help() {
      return s().availableSundayHelp;
    },
  },
  {
    key: 'windowSunday',
    type: 'text',
    get label() {
      return s().windowSunday;
    },
    get help() {
      return s().windowSundayHelp;
    },
  },
  {
    key: 'dayEnd',
    type: 'text',
    get label() {
      return s().dayEnd;
    },
    get help() {
      return s().dayEndHelp;
    },
  },
  {
    key: 'bufferShare',
    type: 'select',
    level: 'advanced',
    get label() {
      return s().bufferShare;
    },
    get help() {
      return s().bufferShareHelp;
    },
    get options() {
      return BUFFER_SHARES.map((pct) => ({ value: pct, label: s().bufferOption(Number(pct)) }));
    },
  },
  {
    key: 'horizonDays',
    type: 'select',
    level: 'advanced',
    get label() {
      return s().horizonDays;
    },
    get help() {
      return s().horizonDaysHelp;
    },
    get options() {
      return HORIZONS.map((d) => ({ value: d, label: s().horizonOption(Number(d)) }));
    },
  },
  {
    key: 'maxSessionMin',
    type: 'select',
    level: 'advanced',
    get label() {
      return s().maxSessionMin;
    },
    get help() {
      return s().maxSessionMinHelp;
    },
    get options() {
      return MAX_SESSIONS.map((m) => ({
        value: m,
        label: formatMinutes(Number(m), { compact: true }),
      }));
    },
  },
  {
    key: 'minSessionMin',
    type: 'number',
    level: 'advanced',
    get label() {
      return s().minSessionMin;
    },
    get help() {
      return s().minSessionMinHelp;
    },
  },
  {
    key: 'openWith',
    type: 'select',
    get label() {
      return s().openWith;
    },
    get help() {
      return s().openWithHelp;
    },
    get options() {
      return [
        { value: 'day', label: s().openWithDay },
        { value: 'week', label: s().openWithWeek },
      ];
    },
  },
  {
    key: 'passOffer',
    type: 'boolean',
    get label() {
      return s().passOffer;
    },
    get help() {
      return s().passOfferHelp;
    },
  },
  {
    key: 'showDone',
    type: 'boolean',
    get label() {
      return s().showDone;
    },
    get help() {
      return s().showDoneHelp;
    },
  },
  {
    key: 'closeOffer',
    type: 'boolean',
    get label() {
      return s().closeOffer;
    },
    get help() {
      return s().closeOfferHelp;
    },
  },
  {
    key: 'checkIn',
    type: 'boolean',
    get label() {
      return s().checkIn;
    },
    get help() {
      return s().checkInHelp;
    },
  },
  {
    key: 'checkInMeds',
    type: 'boolean',
    get label() {
      return s().checkInMeds;
    },
    get help() {
      return s().checkInMedsHelp;
    },
  },
  {
    key: 'lowEnergyShare',
    type: 'select',
    get label() {
      return s().lowEnergyShare;
    },
    get help() {
      return s().lowEnergyShareHelp;
    },
    get options() {
      return LOW_ENERGY_SHARES.map((pct) => ({
        value: pct,
        label: s().lowEnergyOption(Number(pct)),
      }));
    },
  },
  {
    key: 'expandRows',
    type: 'boolean',
    get label() {
      return s().expandRows;
    },
    get help() {
      return s().expandRowsHelp;
    },
  },
  {
    key: 'pileMoney',
    type: 'boolean',
    get label() {
      return s().pileMoney;
    },
    get help() {
      return s().pileHelp;
    },
  },
  {
    key: 'pileMail',
    type: 'boolean',
    get label() {
      return s().pileMail;
    },
    get help() {
      return s().pileHelp;
    },
  },
  {
    key: 'kindsInField',
    type: 'boolean',
    get label() {
      return s().kindsInField;
    },
    get help() {
      return s().kindsInFieldHelp;
    },
  },
  {
    key: 'measurePropose',
    type: 'boolean',
    get label() {
      return s().measurePropose;
    },
    get help() {
      return s().measureProposeHelp;
    },
  },
  {
    key: 'calendarBlocks',
    type: 'boolean',
    get label() {
      return s().calendarBlocks;
    },
    get help() {
      return s().calendarBlocksHelp;
    },
  },
  {
    key: 'suggestNew',
    type: 'boolean',
    get label() {
      return s().suggestNew;
    },
    get help() {
      return s().suggestNewHelp;
    },
  },
  {
    key: 'calendarChips',
    type: 'boolean',
    get label() {
      return s().calendarChips;
    },
    get help() {
      return s().calendarChipsHelp;
    },
  },
  {
    key: 'overloadToast',
    type: 'boolean',
    get label() {
      return s().overloadToast;
    },
    get help() {
      return s().overloadToastHelp;
    },
  },
  {
    key: 'allDayBlocks',
    type: 'boolean',
    level: 'advanced',
    get label() {
      return s().allDayBlocks;
    },
    get help() {
      return s().allDayBlocksHelp;
    },
  },
];
