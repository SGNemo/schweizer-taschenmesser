import { useEffect, useRef, useState, type RefObject } from 'react';
import type { SetURLSearchParams } from 'react-router';
import { now } from '@/core/time/now';
import { undoable } from '@/core/undo';
import { tTodos } from '@/strings.todos';
import { latestToastId, useUiStore } from '@/stores/ui';
import { SOMEDAY, type PageView } from './pageViews';
import { readQuickAdd } from './quickAdd';
import { taskRepo } from './repo';
import { userPlannedFor } from './views';

/** T1: how long a new row stays marked (its fade is in `todos.module.css` `.fresh`). */
const FRESH_MS = 1600;
/** T1: after this long a new row that is still not drawn is not in this view: then the toast says it was added. */
const FRESH_CHECK_MS = 500;

interface Inputs {
  params: URLSearchParams;
  setParams: SetURLSearchParams;
  targetListId: string | undefined;
  selected: string;
  pageView: PageView;
  day: string;
  /** Whether the list is drawn yet (Z6), read when the "added" check fires. */
  settledRef: RefObject<boolean>;
}

/** The page's one way to add a task: the small dialog (head, plus, `?new=1`, a shared title) and the new row's mark. */
export function useAddTask({
  params,
  setParams,
  targetListId,
  selected,
  pageView,
  day,
  settledRef,
}: Inputs) {
  // The page's one entry: the head's action, the plus on the phone, `?new=1` (quick add) and a shared title
  // (`/todos?new=1&title=…`, from the share page) all open the same small dialog.
  const [adding, setAdding] = useState<{ title: string } | null>(null);
  // T1: the task just added here – marked for a moment and brought into view (cleared after the mark).
  const [fresh, setFresh] = useState<string | null>(null);
  const freshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const addedCheckTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = useUiStore((s) => s.toast);

  // `?new=1` (Quick-Add) opens the dialog; derived from the URL, as the calendar does it.
  const fromUrl = params.get('new') ? { title: params.get('title') ?? '' } : null;
  const addTarget = adding ?? fromUrl;
  const closeAdd = () => {
    setAdding(null);
    if (params.get('new')) {
      const next = new URLSearchParams(params);
      next.delete('new');
      next.delete('title');
      setParams(next, { replace: true });
    }
  };

  async function add(title: string) {
    if (!title.trim() || !targetListId) return;
    const typed = readQuickAdd(title, new Date(now()));
    // One line of feedback; Ctrl+Z still takes it back (no second "Rückgängig" next to the next action's).
    const { result: created } = await undoable(tTodos.added, () =>
      taskRepo.create({
        listId: targetListId,
        title: typed.title,
        done: false,
        priority: typed.priority ?? 0,
        order: 0,
        ...(typed.dueDate ? { dueDate: typed.dueDate } : {}),
        ...(typed.dueDate && typed.dueTime ? { dueTime: typed.dueTime } : {}),
        ...(typed.estimateMin ? { estimateMin: typed.estimateMin } : {}),
        ...(typed.note ? { note: typed.note } : {}),
        ...((selected === SOMEDAY || pageView === 'someday') && !typed.dueDate
          ? { someday: true }
          : {}),
        ...(pageView === 'today' && !typed.dueDate ? userPlannedFor({}, day) : {}),
      }),
    );
    // T1: the new row says it itself (marked, in view); the line „ToDo hinzugefügt.“ only when this view does not
    // show it (another list, a filter, a view it does not belong to) – never a toast over the row it announces.
    clearTimeout(freshTimer.current);
    setFresh(created.id);
    freshTimer.current = setTimeout(() => setFresh(null), FRESH_MS);
    // A newer notice (the task ticked within the wait, which also takes its row away) is never replaced by this one.
    clearTimeout(addedCheckTimer.current);
    const seen = latestToastId();
    addedCheckTimer.current = setTimeout(() => {
      // before the list is shown (Z6) no row can say it yet: no notice then
      if (latestToastId() !== seen || !settledRef.current) return;
      if (!document.querySelector(`[data-row-key="todos:${CSS.escape(created.id)}"]`))
        toast(tTodos.added);
    }, FRESH_CHECK_MS);
  }

  useEffect(
    () => () => {
      clearTimeout(freshTimer.current);
      clearTimeout(addedCheckTimer.current);
    },
    [],
  );

  return { addTarget, setAdding, closeAdd, add, fresh };
}

/**
 * T1: the new row into view once it is drawn (smooth only without reduced motion; `nearest` never jumps a visible row).
 * Once per new task: a later regroup during the mark never pulls back someone who scrolled away.
 */
export function useScrollToFresh(fresh: string | null, groups: unknown, settled: boolean) {
  const scrolled = useRef<string | null>(null);
  useEffect(() => {
    if (!fresh || scrolled.current === fresh) return;
    const row = document.querySelector(`[data-row-key="todos:${CSS.escape(fresh)}"]`);
    if (!row) return;
    scrolled.current = fresh;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [fresh, groups, settled]);
}
