import { changedFields } from '@/core/db/patch';
import { useState, type FormEvent } from 'react';
import type { Stored } from '@/core/db/types';
import { Button, Dialog, FormActions, patternStyles, Switch, TextField } from '@/ui';
import { t } from '@/strings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { deleteList, listRepo } from '../repo';
import type { TodoList } from '../schema';
import { tTodos } from '@/strings.todos';

interface Props {
  /** `null` = closed, `'new'` = create, a list = rename/delete. */
  target: Stored<TodoList> | 'new' | null;
  nextOrder: number;
  onClose: (createdId?: string) => void;
}

export function ListEditor({ target, nextOrder, onClose }: Props) {
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={() => onClose()}
      title={target === 'new' ? tTodos.newList : tTodos.renameList}
    >
      {target ? (
        <ListForm
          key={target === 'new' ? 'new' : target.id}
          target={target}
          nextOrder={nextOrder}
          onClose={onClose}
        />
      ) : null}
    </Dialog>
  );
}

function ListForm({
  target,
  nextOrder,
  onClose,
}: {
  target: Stored<TodoList> | 'new';
  nextOrder: number;
  onClose: Props['onClose'];
}) {
  const existing = target === 'new' ? null : target;
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [name, setName] = useState(existing?.name ?? '');
  const [project, setProject] = useState(existing?.kind === 'project');

  async function save(e: FormEvent) {
    e.preventDefault();
    const value = name.trim();
    if (!value) return;
    if (existing) {
      await listRepo.update(
        existing.id,
        changedFields(opened ?? existing, { name: value, kind: project ? 'project' : undefined }),
      );
      onClose();
    } else {
      const created = await listRepo.create({
        name: value,
        order: nextOrder,
        ...(project ? { kind: 'project' as const } : {}),
      });
      onClose(created.id);
    }
  }

  return (
    <form
      onSubmit={save}
      style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}
    >
      <TextField
        label={tTodos.listName}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        data-autofocus
      />
      <Switch label={tTodos.project} checked={project} onChange={setProject} />
      <p className={patternStyles.muted}>{tTodos.projectHint}</p>
      {existing ? <p className={patternStyles.muted}>{tTodos.deleteListHint}</p> : null}
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                await deleteWithUndo(() => deleteList(existing.id));
                onClose();
              }}
            >
              {tTodos.deleteList}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={() => onClose()}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {t.actions.save}
        </Button>
      </FormActions>
    </form>
  );
}
