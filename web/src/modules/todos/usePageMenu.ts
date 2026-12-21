import type { Stored } from '@/core/db/types';
import { useStartDataItems } from '@/core/importer/StartDataMenu';
import { useWriteAvailable, useWriteLabel } from '@/core/shell/writeAvailable';
import { tFocus } from '@/strings.focus';
import { tTodos } from '@/strings.todos';
import { useUiStore } from '@/stores/ui';
import type { RowMenuItem, useAdvancedMenuItem } from '@/ui';
import { ALL, SOMEDAY } from './pageViews';
import type { TodoList } from './schema';

interface Inputs {
  lists: Stored<TodoList>[] | undefined;
  selected: string;
  currentList: Stored<TodoList> | undefined;
  select: (id: string) => void;
  onListTarget: (target: Stored<TodoList> | 'new') => void;
  plannerOn: boolean;
  hasWaiting: boolean;
  onReplan: () => void;
  advancedItem: ReturnType<typeof useAdvancedMenuItem>;
}

/** The page head's "⋯" menu: the lists, then list options, „Neu planen“, more fields, writing, import and setup. */
export function usePageMenu({
  lists,
  selected,
  currentList,
  select,
  onListTarget,
  plannerOn,
  hasWaiting,
  onReplan,
  advancedItem,
}: Inputs): RowMenuItem[] {
  const writeAvailable = useWriteAvailable('todos');
  const writeLabel = useWriteLabel();
  const openWrite = useUiStore((s) => s.openWritePalette);
  const startItems = useStartDataItems('todos');
  return [
    {
      id: 'list-all',
      group: tTodos.listGroup,
      label: tTodos.allOpen,
      checked: selected === ALL,
      onSelect: () => select(ALL),
    },
    {
      id: 'list-someday',
      group: tTodos.listGroup,
      label: tTodos.someday,
      checked: selected === SOMEDAY,
      onSelect: () => select(SOMEDAY),
    },
    ...(lists ?? []).map((l) => ({
      id: `list-${l.id}`,
      group: tTodos.listGroup,
      label: l.name,
      checked: selected === l.id,
      onSelect: () => select(l.id),
    })),
    {
      id: 'new-list',
      group: tTodos.moreOptions,
      label: tTodos.newList,
      onSelect: () => onListTarget('new'),
    },
    ...(currentList
      ? [
          {
            id: 'rename-list',
            group: tTodos.moreOptions,
            label: tTodos.renameList,
            onSelect: () => onListTarget(currentList),
          },
        ]
      : []),
    // „Neu planen“ spreads the passed deadlines over the next days (planner off: with it the planner distributes). Since
    // QA 8 H1 they stand in „Heute“, so the way to spread them is one menu entry, not a button on the list.
    ...(!plannerOn && hasWaiting
      ? [
          {
            id: 'replan',
            group: tTodos.moreOptions,
            label: tFocus.waiting.replan,
            onSelect: onReplan,
          },
        ]
      : []),
    { ...advancedItem, group: tTodos.moreOptions },
    ...(writeAvailable
      ? [
          {
            id: 'write',
            group: tTodos.moreOptions,
            label: writeLabel.label,
            onSelect: openWrite,
          },
        ]
      : []),
    // C23: import and setup live here, not in the empty state.
    ...startItems.map((i) => ({ ...i, group: tTodos.moreOptions })),
  ];
}
