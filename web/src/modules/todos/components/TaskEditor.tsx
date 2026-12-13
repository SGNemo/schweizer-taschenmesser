import { PlanMark } from '@/core/entitylinks/PlanMark';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  linkEntries,
  removeLink as removeLinkRow,
  removeLinkOf,
  useLinks,
} from '@/core/entitylinks';
import { fromLegacy, LINK_KINDS, refKey, refOfKind } from '@/core/entitylinks/types';
import { useResolvedLinks } from '@/core/modules/contributions';
import { getPlatform } from '@/core/platform';
import type { NotificationPermissionState } from '@/core/notifications/service';
import { useFocusSettings } from '@/core/settings/focus';
import { changedFields } from '@/core/db/patch';
import type { Stored } from '@/core/db/types';
import { RecurrenceEditor } from '@/core/recurrence/RecurrenceEditor';
import type { Recurrence } from '@/core/recurrence/types';
import {
  AdvancedFields,
  FormActions,
  Button,
  Chip,
  Chips,
  DateField,
  Dialog,
  DoneTick,
  Icon,
  IconButton,
  SelectField,
  Switch,
  TextArea,
  TextField,
  TimeField,
} from '@/ui';
import { t } from '@/strings';
import { now, today } from '@/core/time/now';
import { undoableWithToast } from '@/core/undo/withToast';
import { PersonField } from '@/core/people/PersonField';
import { beginFocus, focusPath } from '../focus';
import { anchorPin, sameRule } from '../logic';
import { deleteTask, taskRepo } from '../repo';
import { userPlannedFor } from '../views';
import type { ChecklistItem, Task, TaskLink, TodoList } from '../schema';
import { parseTags } from '../tags';
import styles from '../routes/todos.module.css';
import { tTodos } from '@/strings.todos';

/** Deleting a task (with its subtasks) is one action: the toast and Ctrl+Z bring it back. */
function deleteTaskUndoable(id: string) {
  return undoableWithToast(tTodos.taskDeleted, tTodos.taskDeleted, () => deleteTask(id));
}

/** Offered effort estimates in minutes. */
const ESTIMATES = [5, 15, 30, 60] as const;

type StoredTask = Stored<Task>;
type StoredList = Stored<TodoList>;

interface Props {
  task: StoredTask | null;
  subtasks: StoredTask[];
  lists: StoredList[];
  onClose: () => void;
}

export function TaskEditor({ task, subtasks, lists, onClose }: Props) {
  return (
    <Dialog open={task !== null} onClose={onClose} title={tTodos.editTask} askAfterTyping>
      {task ? (
        <EditorForm key={task.id} task={task} subtasks={subtasks} lists={lists} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function EditorForm({
  task,
  subtasks,
  lists,
  onClose,
}: Omit<Props, 'task'> & { task: StoredTask }) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(task);
  const [title, setTitle] = useState(task.title);
  const [listId, setListId] = useState(task.listId);
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState(task.dueDate ?? '');
  const [dueTime, setDueTime] = useState(task.dueTime ?? '');
  const [dueRemind, setDueRemind] = useState(task.dueRemind ?? false);
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getPlatform().notifications.permission(),
  );
  const [recurrence, setRecurrence] = useState<Recurrence | undefined>(task.recurrence);
  const [someday, setSomeday] = useState(task.someday ?? false);
  const [estimate, setEstimate] = useState<number | undefined>(task.estimateMin);
  const [plannedFor, setPlannedFor] = useState(task.plannedFor ?? '');
  const [note, setNote] = useState(task.note ?? '');
  const [personId, setPersonId] = useState(task.personId ?? '');
  const [startDate, setStartDate] = useState(task.startDate ?? '');
  const [tagsText, setTagsText] = useState((task.tags ?? []).map((x) => `#${x}`).join(', '));
  const [checklist, setChecklist] = useState<ChecklistItem[]>(task.checklist ?? []);
  const [itemText, setItemText] = useState('');
  // Links are no draft: the list shows the stored record, and removing one is written at once (with undo).
  // Two places hold them: the task's own `links` (frozen field, still written) and the link table – shown as
  // one list, an entry of both once (same target).
  const rowLinks = useLinks({ module: 'todos', id: task.id });
  const links: TaskLink[] = useMemo(() => {
    const own = task.links ?? [];
    const seen = new Set(own.map((l) => refKey(fromLegacy(l).to)));
    const extra: TaskLink[] = [];
    for (const r of rowLinks ?? []) {
      const key = refKey(r.other);
      const kind = LINK_KINDS.find((k) => refOfKind[k] === r.other.module);
      // The editor names four kinds of target; a row to anything else has no line here yet.
      if (r.direction !== 'out' || !kind || seen.has(key)) continue;
      seen.add(key);
      extra.push({ kind, id: r.other.id, label: r.link.label });
    }
    return extra.length ? [...own, ...extra] : own;
  }, [task.links, rowLinks]);
  const linkList = useRef<HTMLUListElement>(null);
  // After a removal the focus goes to the remove control of the row that took its place (or the one before).
  const focusLink = useRef<number | null>(null);
  useEffect(() => {
    const at = focusLink.current;
    if (at === null) return;
    focusLink.current = null;
    const controls =
      linkList.current?.querySelectorAll<HTMLButtonElement>('li > button:last-child');
    if (controls?.length) controls[Math.min(at, controls.length - 1)]!.focus();
  }, [links.length]);
  // Every link is read through its target module (`resolveLink`): alive, gone, or not readable on this device.
  const linkStates = useResolvedLinks(links.map((l) => fromLegacy(l).to));
  const [subTitle, setSubTitle] = useState('');
  const isSub = Boolean(task.parentId);
  const navigate = useNavigate();
  const [focus] = useFocusSettings();

  /**
   * Removing a link (every row, gone or not) is one behaviour: written at once, with the usual undo. „Speichern“
   * never writes `links`, so an undo taken while the editor is open stays undone.
   */
  async function removeLink(l: TaskLink, index: number) {
    const without = (all: readonly TaskLink[] | undefined) =>
      (all ?? []).filter((x) => !(x.kind === l.kind && x.id === l.id));
    focusLink.current = index;
    await undoableWithToast(tTodos.links.removed, tTodos.links.removed, async () => {
      const from = { module: 'todos', id: task.id };
      // The row the entry stands for is removed as a tombstone even when this device has none yet (the removal
      // must reach the devices that do); then every other row to that target; each strips the array entry.
      await removeLinkOf({ from, ...fromLegacy(l) });
      const target = refKey(fromLegacy(l).to);
      for (const r of await linkEntries(from))
        if (r.direction === 'out' && refKey(r.other) === target) await removeLinkRow(r.id);
      // Whatever entry is still in the task's own field (a kind the table could not take).
      const current = await taskRepo.get(task.id);
      if (!current) return;
      const rest = without(current.links);
      if (rest.length !== (current.links ?? []).length)
        await taskRepo.update(task.id, { links: rest.length ? rest : undefined });
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    // Only what changed here: a field edited meanwhile elsewhere (another tab, sync) keeps its value.
    await taskRepo.update(
      task.id,
      changedFields(opened ?? task, {
        title: trimmed,
        listId,
        priority,
        dueDate: dueDate || undefined,
        // The hour and its reminder only exist with a date; the reminder only with an hour.
        dueTime: (dueDate && dueTime) || undefined,
        dueRemind: (dueDate && dueTime && dueRemind) || undefined,
        recurrence: dueDate ? recurrence : undefined,
        // A changed rule starts the series anew from this date; a moved date alone keeps the series day.
        ...(dueDate && recurrence && !sameRule(recurrence, (opened ?? task).recurrence)
          ? { seriesAnchor: dueDate }
          : anchorPin(opened ?? task, dueDate || undefined)),
        someday: someday || undefined,
        estimateMin: estimate,
        // The planner's mark goes only when the date really changes (`userPlannedFor`).
        ...userPlannedFor(opened ?? task, plannedFor || undefined),
        note: note.trim() || undefined,
        personId: personId || undefined,
        startDate: startDate || undefined,
        tags: parseTags(tagsText).length ? parseTags(tagsText) : undefined,
        checklist: checklist.length ? checklist : undefined,
      }),
    );
    // Subtasks always live in the list of their parent.
    if (listId !== (opened ?? task).listId) {
      await taskRepo.table
        .where('parentId')
        .equals(task.id)
        .filter((s) => s.deletedAt === null)
        .each((s) => void taskRepo.update(s.id, { listId }));
    }
    onClose();
  }

  function addItem(e: { preventDefault: () => void }) {
    e.preventDefault();
    const text = itemText.trim();
    if (!text) return;
    setChecklist((c) => [...c, { id: crypto.randomUUID(), text, done: false }]);
    setItemText('');
  }

  async function addSub(e: { preventDefault: () => void }) {
    e.preventDefault();
    const value = subTitle.trim();
    if (!value) return;
    await taskRepo.create({
      listId: task.listId,
      parentId: task.id,
      title: value,
      done: false,
      priority: 0,
      order: 0,
    });
    setSubTitle('');
  }

  return (
    <form onSubmit={save} className={styles.form}>
      {/* The editor's head: where the task stands in the plan, one link to its row (package 10b). */}
      {isSub ? null : (
        <PlanMark module="todos" id={task.id} variant="detail" done={task.done} onGo={onClose} />
      )}
      <TextField
        label={t.form.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        data-autofocus
      />
      {isSub ? null : (
        <SelectField label={tTodos.list} value={listId} onChange={(e) => setListId(e.target.value)}>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </SelectField>
      )}
      {isSub ? null : <PersonField value={personId} onChange={setPersonId} />}
      <SelectField
        label={tTodos.priority}
        value={String(priority)}
        onChange={(e) => setPriority(Number(e.target.value))}
      >
        {tTodos.prio.map((label, i) => (
          <option key={label} value={i}>
            {label}
          </option>
        ))}
      </SelectField>
      <TextField
        label={tTodos.due}
        type="date"
        value={dueDate}
        onChange={(e) => setDueDate(e.target.value)}
      />
      {dueDate ? <TimeField label={tTodos.dueTime} value={dueTime} onChange={setDueTime} /> : null}
      {dueDate && dueTime ? (
        <Switch
          label={tTodos.dueRemind}
          hint={tTodos.dueRemindHint}
          checked={dueRemind}
          onChange={setDueRemind}
        />
      ) : null}
      {/* Switched on without the system's permission: one calm line, asked only on a tap (as the calendar's lead). */}
      {dueDate && dueTime && dueRemind && (permission === 'default' || permission === 'denied') ? (
        <div className={styles.dueHint} role="note" data-testid="due-permission-hint">
          <span>
            {permission === 'denied'
              ? tTodos.dueRemindPermissionDenied
              : tTodos.dueRemindPermissionMissing}
          </span>
          {permission === 'default' ? (
            <Button
              variant="ghost"
              onClick={async () =>
                setPermission(await getPlatform().notifications.requestPermission())
              }
            >
              {tTodos.dueRemindAllow}
            </Button>
          ) : null}
        </div>
      ) : null}
      {isSub ? null : (
        <>
          <Chips label={tTodos.estimate}>
            <Chip
              label={tTodos.estimateNone}
              selected={estimate === undefined}
              onClick={() => setEstimate(undefined)}
            />
            {ESTIMATES.map((n) => (
              <Chip
                key={n}
                label={tTodos.estimateMin(n)}
                selected={estimate === n}
                onClick={() => setEstimate(n)}
              />
            ))}
          </Chips>
          <DateField
            label={tTodos.planned}
            value={plannedFor}
            onChange={(e) => setPlannedFor(e.target.value)}
          />
          <Chips label={tTodos.planned}>
            <Chip label={tTodos.planToday} onClick={() => setPlannedFor(today())} />
            {plannedFor ? (
              <Chip label={tTodos.planClear} onClick={() => setPlannedFor('')} />
            ) : null}
          </Chips>
          <AdvancedFields
            moduleId="todos"
            hasData={someday || !!recurrence || !!startDate || tagsText.trim() !== ''}
          >
            <DateField
              label={tTodos.startDate}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              hint={tTodos.startHint}
            />
            <TextField
              label={tTodos.tags.label}
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              hint={tTodos.tags.hint}
            />
            {dueDate ? (
              <RecurrenceEditor value={recurrence} onChange={setRecurrence} startDate={dueDate} />
            ) : null}
            <Switch label={tTodos.somedayLabel} checked={someday} onChange={setSomeday} />
          </AdvancedFields>
        </>
      )}
      <TextArea label={t.form.note} value={note} onChange={(e) => setNote(e.target.value)} />

      {isSub ? null : (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>
            {tTodos.checklist.title}
            {checklist.length > 0
              ? ` · ${tTodos.checklist.progress(checklist.filter((c) => c.done).length, checklist.length)}`
              : ''}
          </h3>
          <ul className={styles.checklist}>
            {checklist.map((c) => (
              <li key={c.id} className={styles.checkItem}>
                <DoneTick
                  label={c.text}
                  checked={c.done}
                  onChange={(on) =>
                    setChecklist((all) => all.map((x) => (x.id === c.id ? { ...x, done: on } : x)))
                  }
                />
                <span style={{ flex: 1 }}>{c.text}</span>
                <IconButton
                  label={tTodos.checklist.remove(c.text)}
                  onClick={() => setChecklist((all) => all.filter((x) => x.id !== c.id))}
                >
                  <Icon name="trash" />
                </IconButton>
              </li>
            ))}
          </ul>
          <div className={styles.add} style={{ marginBottom: 0 }}>
            <div className={styles.grow}>
              <TextField
                label={tTodos.checklist.add}
                value={itemText}
                onChange={(e) => setItemText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') addItem(e);
                }}
              />
            </div>
            <Button onClick={addItem}>{t.actions.add}</Button>
          </div>
        </div>
      )}

      {links.length > 0 ? (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>{tTodos.links.title}</h3>
          <ul className={styles.checklist} ref={linkList}>
            {links.map((l, index) => {
              const state = linkStates?.get(refKey(fromLegacy(l).to));
              // An alive target shows its title of today; everywhere else the label of the time stands in.
              const name = `${tTodos.links.kinds[l.kind]}: ${
                state?.state === 'alive' && state.title ? state.title : l.label
              }`;
              // Only a mail has a web address (its module is off, not on this device, or the thread is not cached).
              const url = state && 'url' in state ? state.url : undefined;
              return (
                <li key={`${l.kind}:${l.id}`} className={styles.checkItem}>
                  {state === undefined || state.state === 'alive' ? (
                    // While the answer loads the button is already there (nothing jumps), only not yet usable.
                    <Button
                      variant="ghost"
                      disabled={state === undefined}
                      onClick={() => {
                        if (!state) return;
                        onClose();
                        void navigate(state.to);
                      }}
                    >
                      {name}
                    </Button>
                  ) : (
                    <span className={styles.linkText}>
                      {name}
                      {state.state === 'gone' ? ` · ${tTodos.links.gone}` : null}
                      {/* Only where the way out exists (a mail thread outside this device's cache). */}
                      {state.state === 'elsewhere' && url ? ` · ${tTodos.links.elsewhere}` : null}
                    </span>
                  )}
                  {url ? (
                    <Button variant="ghost" onClick={() => void getPlatform().app.openUrl(url)}>
                      {tTodos.links.inBrowser}
                    </Button>
                  ) : null}
                  {state?.state === 'gone' ? (
                    <Button
                      aria-label={tTodos.links.remove(l.label)}
                      onClick={() => void removeLink(l, index)}
                    >
                      {tTodos.links.removeGone}
                    </Button>
                  ) : (
                    <IconButton
                      label={tTodos.links.remove(l.label)}
                      onClick={() => void removeLink(l, index)}
                    >
                      <Icon name="trash" />
                    </IconButton>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {isSub ? null : (
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>{tTodos.subtasks}</h3>
          <ul className={styles.subs}>
            {subtasks.map((s) => (
              <li key={s.id} className={styles.subRow}>
                <DoneTick
                  label={s.title}
                  checked={s.done}
                  onChange={(on) =>
                    void taskRepo.update(s.id, { done: on, completedAt: on ? now() : undefined })
                  }
                />
                <span className={styles.grow} style={{ flex: 1 }}>
                  {s.title}
                </span>
                <IconButton label={t.actions.delete} onClick={() => void deleteTaskUndoable(s.id)}>
                  <Icon name="trash" />
                </IconButton>
              </li>
            ))}
          </ul>
          <div className={styles.add} style={{ marginBottom: 0 }}>
            <div className={styles.grow}>
              <TextField
                label={tTodos.addSubtask}
                value={subTitle}
                onChange={(e) => setSubTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void addSub(e);
                }}
              />
            </div>
            <Button onClick={(e) => void addSub(e)}>{t.actions.add}</Button>
          </div>
        </div>
      )}

      {/* The focus round is a way out of the form, not part of its foot: the foot holds delete, cancel and save
          and stays at the lower edge of the sheet on the phone. */}
      {isSub || task.done ? null : (
        <div>
          <Button
            variant="ghost"
            onClick={async () => {
              await beginFocus(task, focus.focusMinutes);
              onClose();
              void navigate(focusPath(task.id));
            }}
          >
            {t.focus.mode.title}
          </Button>
        </div>
      )}
      <FormActions
        start={
          <Button
            variant="danger"
            onClick={async () => {
              onClose();
              await deleteTaskUndoable(task.id);
            }}
          >
            {t.actions.delete}
          </Button>
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {t.actions.save}
        </Button>
      </FormActions>
    </form>
  );
}
