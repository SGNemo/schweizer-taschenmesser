import { plural } from '@/core/i18n/format';
import type { Strings } from '@/strings';
import type { VaultStrings } from '@/strings.vault';

export const vault: Strings['vault'] & VaultStrings = {
  meta: {
    name: 'Documents',
    description:
      'IDs, contracts, insurance and warranties with end date, notice period and an attached file – in the calendar and with a reminder before a deadline passes. Files stay on this device only.',
    route: 'Documents',
    widget: 'Deadlines & expiry',
    quickAdd: 'Document',
    settings: {
      remindDaysBefore: 'Reminder before expiry (days)',
      remindDaysBeforeDeadline: 'Reminder before the notice period (days)',
      remindTime: 'Reminder time',
      remindTimeHelp: 'Format HH:mm',
      showInPlan: 'Show in the plan',
      showInPlanHelp:
        'Notice deadlines and expiry dates appear in the planner as “Cancel contract” or “Renew ID” (15 min, by the last day). The document’s name shows on the planner page only. Only with the planner on.',
    },
  },
  planCancel: (category: string) =>
    category === 'insurance' ? 'Cancel insurance' : 'Cancel contract',
  planRenew: (category: string) =>
    category === 'identity'
      ? 'Renew ID'
      : category === 'warranty'
        ? 'Check warranty'
        : category === 'contract' || category === 'insurance'
          ? 'Check contract end'
          : 'Renew document',
  planAction: 'Go to document',
  title: 'Documents',
  add: 'Add document',
  edit: 'Edit document',
  category: 'Category',
  allCategories: 'All categories',
  categories: {
    identity: 'IDs',
    insurance: 'Insurance',
    contract: 'Contracts',
    warranty: 'Warranties',
    tax: 'Tax',
    health: 'Health',
    other: 'No category',
  } as Record<string, string>,
  provider: 'Provider',
  startDate: 'Start',
  endDate: 'End / expiry',
  noticeDays: 'Notice period (days before the end)',
  noticeHint: 'Leave empty if there is no deadline (e.g. for IDs or warranties).',
  invalid: 'Please check the details (the end can’t be before the start).',
  endLabel: 'End',
  deadlineLabel: 'Last day to cancel',
  endsOn: (title: string, category: string) =>
    category === 'warranty'
      ? `Warranty ends: ${title}`
      : category === 'contract' || category === 'insurance'
        ? `Contract ends: ${title}`
        : `Expires: ${title}`,
  cancelBy: (title: string) => `Notice period: ${title}`,
  remindBody: (date: string) => `On ${date.split('-').reverse().join('.')}`,
  file: 'File',
  localOnly:
    'Files stay on this device only: they are neither synced nor written to the backup. Title, expiry date and notes are synced as usual.',
  fileElsewhere: 'File only on another device',
  removeFile: 'Remove file',
  tooLarge: (max: string) => `The file is too large (at most ${max}).`,
  renew: 'Renewed',
  renewAria: (title: string) => `Renewed: ${title}`,
  renewDialog: {
    title: 'Renewed',
    until: (date: string) => `Until now: ${date}.`,
    newEnd: 'New end',
    proposed: 'Proposal: the same term once more. You can change the date.',
    noStart: 'Without a start there is no proposal: please enter the new end.',
    newPaper: 'Renewed before it runs out: the new end is on the new document.',
    startMoves: (from: string) => `The start will move to ${from}.`,
    stillPast: 'This date is in the past.',
    gone: 'The document no longer exists.',
    notLater: 'The new end must be after the current one.',
    save: 'Save renewal',
  },
  views: { label: 'Views', documents: 'Filing', deadlines: 'Deadlines' },
  timeline: {
    label: 'Deadlines and expiry',
    today: 'Today',
    empty: 'No document has a date.',
    emptyHint: 'An end or expiry date in a document puts it here.',
    noneAhead: 'No deadline is coming up right now.',
    older: (n: number) =>
      n === 1
        ? '1 document expired more than 90 days ago and is not on the timeline. It is still under Filing.'
        : `${n} documents expired more than 90 days ago and are not on the timeline. They are still under Filing.`,
    kinds: {
      cancel: 'Last day to cancel',
      cancelIn: (days: number) =>
        days <= 0
          ? 'Last day to cancel: today'
          : days === 1
            ? 'Last day to cancel: tomorrow'
            : `Last day to cancel: in ${days} days`,
      cancelSoon: 'Last day to cancel: soon',
      end: 'Expires',
      endSoon: 'Expires soon',
      expired: 'Expired',
      missed: 'End of term · cancellation deadline passed',
    },
  },
  preview: {
    show: 'Show preview',
    hide: 'Hide preview',
    alt: (name: string) => `Preview: ${name}`,
    loading: 'Loading the preview …',
    missing: 'The file is not on this device.',
    noPicture: 'There is no preview for this file.',
  },
  renewed: (title: string, date: string) => `“${title}” now runs until ${date}.`,
  download: 'Download',
  search: 'Search documents',
  empty: 'No documents yet.',
  emptyFiltered: 'Nothing found.',
  widgetEmpty: 'No deadlines in sight.',
  figureLabel: 'Filing',
  labelCount: (label: string, n: number) => `${label} ${n}`,
  addFirst: 'Add your first document',
  detail: {
    label: 'Document',
    bare: 'No provider, date or file yet.',
  },
  stateGroups: {
    expired: 'Expired',
    due: 'Deadline ahead',
    ok: 'Fine',
  },
  privacyLine:
    'Files stay on this device and out of the backup · titles, deadlines and notes are synced',
  docCount: (n: number) => (n === 1 ? '1 document' : `${n} documents`),
  widgetRest: (due: number, total: number) =>
    [
      due > 0 ? `${due} with a deadline ahead` : '',
      total === 1 ? '1 document in total' : `${total} documents in total`,
    ]
      .filter(Boolean)
      .join(' · '),
  figureUnit: (n: number) => plural(n, { one: 'document', other: 'documents' }, 'en'),
  figureDetail: (expired: number, due: number) =>
    [expired > 0 ? `${expired} expired` : '', due > 0 ? `${due} with a deadline ahead` : '']
      .filter(Boolean)
      .join(' · '),
  categoryAdmin: {
    manage: 'Edit categories',
    title: 'Categories',
    add: 'New category',
    editTitle: 'Edit category',
    name: 'Name',
    colour: 'Colour',
    colourN: (n: number) => `Colour ${n}`,
    icon: 'Icon',
    iconNames: {
      files: 'Folder',
      file: 'Sheet',
      lock: 'Lock',
      receipt: 'Receipt',
      wallet: 'Wallet',
      home: 'House',
      car: 'Car',
      heart: 'Heart',
      calculator: 'Calculator',
      package: 'Parcel',
      luggage: 'Suitcase',
      users: 'People',
      umbrella: 'Umbrella',
    },
    up: (name: string) => `Move ${name} up`,
    down: (name: string) => `Move ${name} down`,
    edit: (name: string) => `Edit ${name}`,
    remove: (name: string) => `Delete ${name}`,
    fixedHint: '“No category” always stays. Documents whose category is deleted land here.',
    duplicate: 'A category with this name already exists.',
    removeTitle: (name: string) => `Delete “${name}”`,
    inUse: (n: number) =>
      n === 1 ? '1 document is in this category.' : `${n} documents are in this category.`,
    keepsDocs: (n: number) =>
      n === 1
        ? 'It is kept and moves to the category you choose here.'
        : 'They are kept and move to the category you choose here.',
    place: (name: string, at: number, of: number) => `${name}: place ${at} of ${of}`,
    failed: 'That did not work. Please try again.',
    moveTo: 'Move to',
    removeAndMove: 'Delete and move',
    removed: (name: string) => `“${name}” deleted`,
    removedMoved: (name: string, n: number, target: string) =>
      n === 1
        ? `“${name}” deleted · 1 document moved to “${target}”`
        : `“${name}” deleted · ${n} documents moved to “${target}”`,
    created: (name: string) => `“${name}” added`,
    emptyFolder: (name: string) => `No documents in “${name}” yet.`,
    done: 'Done',
  },
  widgetSummary: (n: number) =>
    n === 1 ? '1 document needs a look' : `${n} documents need a look`,
};
