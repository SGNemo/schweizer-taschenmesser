import type { CaptureType } from '@/quickCapture/parser';

/** The "Neu" sheet's starting type on a module's page (none: the sheet reads the text as before). */
const BY_MODULE: Record<string, CaptureType> = {
  todos: 'todo',
  planner: 'plan',
  calendar: 'event',
  notes: 'note',
  bookmarks: 'bookmark',
  lists: 'list',
  finance: 'finance',
  invoices: 'invoice',
  subscriptions: 'subscription',
  people: 'birthday',
  clock: 'place',
};

export function quickAddTypeForPath(pathname: string): CaptureType | undefined {
  const id = pathname.split('/')[1] ?? '';
  return BY_MODULE[id];
}
