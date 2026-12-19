import { TODO_VIEWS, type TodoView } from './views';

/** The "list" pick of all open tasks across lists. */
export const ALL = 'all';
/** The "list" pick of the someday tasks. */
export const SOMEDAY = 'someday';

/** The page shows the grouped list (default), one of the four views, or the board. */
export type PageView = 'list' | TodoView | 'board';
export const PAGE_VIEWS: PageView[] = ['list', ...TODO_VIEWS, 'board'];
