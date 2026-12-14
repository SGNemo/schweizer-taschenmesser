import type { Strings } from '@/strings';

export const ui: Strings['ui'] = {
  selectRow: 'Select',
  selectRowNamed: (title: string) => `Select “${title}”`,
  searchPlaceholder: 'Search …',
  retry: 'Try again',
  loading: 'Loading',
  discardTitle: 'Discard draft?',
  discardHint: 'What you entered will be lost.',
  keepEditing: 'Keep editing',
  discard: 'Discard',
  grabHandle: 'Drag down to close',
  undo: 'Undo',
  undone: 'Undone.',
  rowMenu: 'More actions',
  renameRow: 'Edit title',
  rowMenuBack: 'Back',
  datePresetsLabel: 'Quick pick',
  datePresets: { today: 'Today', tomorrow: 'Tomorrow', nextWeek: 'Next week' },
  deleted: 'Deleted.',
  changed: 'Changed.',
  undoFailed: 'That could no longer be undone.',
  nothingToUndo: 'Nothing to undo.',
  selection: 'Selection',
  selected: (n: number) => `${n} selected`,
  file: {
    choose: 'Choose file',
    chooseMany: 'Choose files',
    none: 'No file chosen',
    noneFolder: 'No folder chosen',
    count: (n: number) => `${n} files chosen`,
    remove: 'Remove',
  },
  rowPieces: {
    percent: (n: number) => `${n}%`,
    more: (n: number) => `+${n}`,
    moreLabel: (n: number) =>
      n === 1 ? '1 more detail in the panel' : `${n} more details in the panel`,
    steps: (s: { done: number; part: number; rest: number; total: number }) =>
      [
        `${s.done} of ${s.total} ${s.total === 1 ? 'step' : 'steps'} done`,
        s.part > 0 ? `${s.part} started` : '',
        s.rest > 0 ? `${s.rest} paused` : '',
      ]
        .filter(Boolean)
        .join(', '),
    days: (s: { done: number; part: number; rest: number; total: number }) =>
      [
        `Done on ${s.done} of ${s.total} ${s.total === 1 ? 'day' : 'days'}`,
        s.part > 0 ? `partly on ${s.part}` : '',
        s.rest > 0 ? `resting on ${s.rest}` : '',
      ]
        .filter(Boolean)
        .join(', '),
    named: (name: string, sentence: string) => `${name}: ${sentence}`,
  },
};
