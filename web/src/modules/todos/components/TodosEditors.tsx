import type { Stored } from '@/core/db/types';
import { ALL } from '../pageViews';
import type { Task, TodoList } from '../schema';
import { InboxSorter } from './InboxSorter';
import { ListEditor } from './ListEditor';
import { TaskEditor } from './TaskEditor';

type StoredTask = Stored<Task>;

interface Props {
  lists: Stored<TodoList>[] | undefined;
  tasks: StoredTask[] | undefined;
  /** The inbox sorter: open, and the inbox's open tasks. */
  sorting: boolean;
  inboxOpen: StoredTask[];
  onSortClose: () => void;
  /** The task in its dialog (kept live from `tasks`). */
  editing: StoredTask | null;
  onEditClose: () => void;
  listTarget: Stored<TodoList> | 'new' | null;
  onListTargetClear: () => void;
  onSelectList: (id: string) => void;
}

/** The page's editing dialogs: the inbox sorter, the task editor and the list editor. */
export function TodosEditors({
  lists,
  tasks,
  sorting,
  inboxOpen,
  onSortClose,
  editing,
  onEditClose,
  listTarget,
  onListTargetClear,
  onSelectList,
}: Props) {
  const editingSubs = editing
    ? ((tasks ?? []).filter((x) => x.parentId === editing.id) as StoredTask[])
    : [];
  const editingLive = editing ? ((tasks ?? []).find((x) => x.id === editing.id) ?? null) : null;
  return (
    <>
      <InboxSorter
        open={sorting}
        tasks={inboxOpen}
        lists={(lists ?? []) as Stored<TodoList>[]}
        onClose={onSortClose}
      />
      <TaskEditor
        task={editingLive}
        subtasks={editingSubs}
        lists={(lists ?? []) as Stored<TodoList>[]}
        onClose={onEditClose}
      />
      <ListEditor
        target={listTarget}
        nextOrder={(lists?.length ?? 0) + 1}
        onClose={(createdId) => {
          onListTargetClear();
          if (createdId) onSelectList(createdId);
          else if (
            listTarget !== 'new' &&
            listTarget &&
            !lists?.some((l) => l.id === listTarget.id)
          )
            onSelectList(ALL);
        }}
      />
    </>
  );
}
