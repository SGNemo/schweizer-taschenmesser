import type { Strings } from '@/strings';

export const palette: Strings['palette'] = {
  /** Typing the start of the word for settings shows settings entries (first letters, lower case). */
  settingsPrefix: 'sett',
  recent: 'Recently used',
  title: 'Search',
  placeholder: 'Search, jump or ask …',
  empty: 'No results',
  nothingFound: 'Nothing found',
  hint: 'Ctrl+K',
  newEntry: (what: string) => `New: ${what}`,
  helpCommand: 'Open help and guide',
  shortcutsCommand: 'Show keyboard shortcuts',
  nextReminder: 'Show next reminder',
  randomReminder: 'Show a reminder',
  capture: 'New entry',
  captureConfirm: (text: string) => `Yes, enter ${text} as new`,
  captureArmed: (text: string) => `Nothing found. Press Enter again to enter ${text} as new.`,
  questionHint: 'Put “?” at the start or the end to ask instead.',
  pictures: (next: string) => `Pictures: ${next}`,
};
