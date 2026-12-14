/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'images',
    get label() {
      return t.mail.meta.images;
    },
    get help() {
      return t.mail.meta.imagesHelp;
    },
    type: 'select',
    get options() {
      return [
        { value: 'ask', label: t.mail.meta.imagesAsk },
        { value: 'always', label: t.mail.meta.imagesAlways },
      ];
    },
  },
  {
    key: 'cacheBodies',
    get label() {
      return t.mail.meta.cacheBodies;
    },
    get help() {
      return t.mail.meta.cacheBodiesHelp;
    },
    type: 'boolean',
  },
  {
    key: 'confirmMoves',
    get label() {
      return t.mail.meta.confirmMoves;
    },
    get help() {
      return t.mail.meta.confirmMovesHelp;
    },
    type: 'boolean',
  },
  {
    key: 'offerPersonal',
    get label() {
      return t.mail.meta.offerPersonal;
    },
    get help() {
      return t.mail.meta.offerPersonalHelp;
    },
    type: 'boolean',
  },
  {
    key: 'waitingRule',
    get label() {
      return t.mail.meta.waitingRule;
    },
    get help() {
      return t.mail.meta.waitingRuleHelp;
    },
    type: 'select',
    get options() {
      return [
        { value: 'reply', label: t.mail.meta.waitingReply },
        { value: 'starred', label: t.mail.meta.waitingStarred },
        { value: 'off', label: t.mail.meta.waitingOff },
      ];
    },
  },
  {
    key: 'offerPlanAll',
    get label() {
      return t.mail.meta.offerPlanAll;
    },
    get help() {
      return t.mail.meta.offerPlanAllHelp;
    },
    type: 'boolean',
  },
  {
    key: 'offerInvoices',
    get label() {
      return t.mail.meta.offerInvoices;
    },
    get help() {
      return t.mail.meta.offerInvoicesHelp;
    },
    type: 'boolean',
  },
  {
    key: 'showAnswered',
    get label() {
      return t.mail.meta.showAnswered;
    },
    get help() {
      return t.mail.meta.showAnsweredHelp;
    },
    type: 'boolean',
  },
  {
    key: 'shortcuts',
    get label() {
      return t.mail.meta.shortcuts;
    },
    get help() {
      return t.mail.meta.shortcutsHelp;
    },
    type: 'boolean',
  },
  {
    key: 'notify',
    get label() {
      return t.mail.meta.notify;
    },
    get help() {
      return t.mail.meta.notifyHelp;
    },
    type: 'boolean',
  },
  {
    key: 'notifyEvery',
    get label() {
      return t.mail.meta.notifyEvery;
    },
    type: 'select',
    get options() {
      return [
        { value: '5', label: t.mail.meta.every5 },
        { value: '15', label: t.mail.meta.every15 },
        { value: '30', label: t.mail.meta.every30 },
        { value: '60', label: t.mail.meta.every60 },
      ];
    },
  },
  {
    key: 'notifyNames',
    get label() {
      return t.mail.meta.notifyNames;
    },
    get help() {
      return t.mail.meta.notifyNamesHelp;
    },
    type: 'boolean',
  },
  {
    key: 'localAi',
    get label() {
      return t.mail.meta.localAi;
    },
    get help() {
      return t.mail.meta.localAiHelp;
    },
    type: 'boolean',
  },
];
