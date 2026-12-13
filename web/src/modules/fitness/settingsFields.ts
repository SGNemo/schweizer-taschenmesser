/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'nutrition',
    get label() {
      return t.fitness.meta.settings.nutrition;
    },
    get help() {
      return t.fitness.meta.settings.nutritionHelp;
    },
    type: 'boolean',
  },
  {
    key: 'kcalGoal',
    get label() {
      return t.fitness.meta.settings.kcalGoal;
    },
    get help() {
      return t.fitness.meta.settings.kcalGoalHelp;
    },
    type: 'number',
  },
  {
    key: 'weekSessions',
    get label() {
      return t.fitness.meta.settings.weekSessions;
    },
    get help() {
      return t.fitness.meta.settings.weekSessionsHelp;
    },
    type: 'number',
  },
  {
    key: 'restSec',
    get label() {
      return t.fitness.meta.settings.restSec;
    },
    get help() {
      return t.fitness.meta.settings.restSecHelp;
    },
    type: 'number',
  },
];
