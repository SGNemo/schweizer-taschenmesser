import { t } from '@/strings';
import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

const schema = z.object({
  /** `ask`: external images stay blocked until "Bilder laden"; `always`: load them. */
  images: z.enum(['ask', 'always']),
  cacheBodies: z.boolean(),
  /** Ask before archiving and labelling (the trash and sending always ask). */
  confirmMoves: z.boolean(),
  /** New-mail notifications: off until switched on (`notifyService.ts` polls, `notifications.ts` tells). */
  notify: z.boolean(),
  /** Minutes between two looks (5, 15, 30, 60). */
  notifyEvery: z.enum(['5', '15', '30', '60']),
  /** Label ids that count (edited in the mail settings dialog, which knows the labels). */
  notifyLabels: z.array(z.string()),
  /** Sender names in the notification; off = only the count. */
  notifyNames: z.boolean(),
  /** A local model (built-in or Ollama on this computer, never a cloud one) may summarise mail. */
  localAi: z.boolean(),
  /** The list offers the filter „Persönlich“ (sender is a person, header logic). */
  offerPersonal: z.boolean(),
  /** The list offers „Alle in den Plan…“ (a preview with ticks). */
  offerPlanAll: z.boolean(),
  /** Rows read as an invoice or payment reminder show their values and one verb („Kopf leer“ 3b). */
  offerInvoices: z.boolean(),
  /** A planned mail whose last message is the person's own shows „Beantwortet? · Erledigt“ (display only). */
  showAnswered: z.boolean(),
  /** Gmail-style keyboard shortcuts on the mail page (`useMailKeys.ts`). */
  shortcuts: z.boolean(),
  /** What „Wartet auf mich“ holds (`queue.ts`): unanswered mail to the person, starred mail, or nothing. */
  waitingRule: z.enum(['reply', 'starred', 'off']),
});

export type MailSettings = z.output<typeof schema>;

export const settings: ModuleSettings = {
  schema,
  defaults: {
    images: 'ask',
    cacheBodies: true,
    confirmMoves: true,
    notify: false,
    notifyEvery: '15',
    notifyLabels: ['INBOX'],
    notifyNames: false,
    localAi: false,
    offerPersonal: true,
    offerPlanAll: true,
    offerInvoices: true,
    showAnswered: true,
    shortcuts: true,
    waitingRule: 'reply',
  },
  get keywords() {
    return [
      t.mail.meta.name,
      'Gmail',
      t.mail.page.labels.INBOX!,
      t.mail.meta.images,
      t.mail.panel.cache,
    ];
  },
  fields: () => import('./settingsFields').then((m) => m.fields),
};
