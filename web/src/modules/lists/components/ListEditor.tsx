import { changedFields } from '@/core/db/patch';
import { useState, type CSSProperties } from 'react';
import type { Stored } from '@/core/db/types';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import {
  Button,
  categoryColor,
  DayField,
  Dialog,
  Form,
  FormActions,
  Icon,
  SelectField,
  TextArea,
  TextField,
} from '@/ui';
import { iconOf, LIST_ICONS, LIST_NAME_MAX, nextOrder, type ListIcon } from '../logic';
import { deleteList, listRepo, setArchived } from '../repo';
import { KINDS, type List, type ListKind } from '../schema';
import { fillFromStarter, STARTERS, starterKind, starterName, type StarterId } from '../templates';
import { useUiStore } from '@/stores/ui';
import styles from './ListManage.module.css';
import { tLists } from '@/strings.lists';

export type ListTarget = Stored<List> | 'new' | null;

const TONES = [0, 1, 2, 3, 4, 5] as const;

export function ListEditor({
  target,
  existing,
  onClose,
  onSaved,
}: {
  target: ListTarget;
  /** Every live list (for the sort key of a new one). */
  existing: readonly Stored<List>[];
  onClose: () => void;
  /** Called with the id of the created or edited list. */
  onSaved: (id: string) => void;
}) {
  const list = target && target !== 'new' ? target : null;
  return (
    <Dialog
      askAfterTyping
      open={target !== null}
      onClose={onClose}
      title={list ? tLists.editList : tLists.newList}
    >
      {target ? (
        <Fields
          key={list?.id ?? 'new'}
          list={list}
          existing={existing}
          onClose={onClose}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}

/** Deletes a list (with its entries) behind "Rückgängig"; afterwards it waits in "Zuletzt gelöscht". */
export function deleteListWithUndo(id: string): void {
  void undoableWithToast(tLists.listDeleted, tLists.listDeleted, () => deleteList(id));
}

/** Archives a list or brings it back behind "Rückgängig". */
export function archiveWithUndo(list: Stored<List>, archived: boolean): void {
  const message = archived ? tLists.archivedDone(list.name) : tLists.unarchivedDone(list.name);
  void undoableWithToast(message, message, () => setArchived(list.id, archived));
}

function Fields({
  list,
  existing,
  onClose,
  onSaved,
}: {
  list: Stored<List> | null;
  existing: readonly Stored<List>[];
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(list);
  const [name, setName] = useState(list?.name ?? '');
  const [kind, setKind] = useState<ListKind>(list?.kind ?? 'checklist');
  // No own icon yet: the picker follows the kind until one is chosen.
  const [icon, setIcon] = useState<ListIcon | undefined>(
    list?.icon ? iconOf({ icon: list.icon, kind: list.kind }) : undefined,
  );
  const [tone, setTone] = useState<number | undefined>(list?.tone);
  const [note, setNote] = useState(list?.note ?? '');
  const [tripDate, setTripDate] = useState(list?.tripDate ?? '');
  const [place, setPlace] = useState(list?.place ?? '');
  const [error, setError] = useState('');
  const [starter, setStarter] = useState<StarterId | ''>('');
  const toast = useUiStore((x) => x.toast);
  const pickStarter = (id: StarterId | '') => {
    // The name follows the starter until the reader types one of their own.
    if (!name.trim() || (starter && name === starterName(starter)))
      setName(id ? starterName(id) : '');
    if (id) setKind(starterKind(id));
    setStarter(id);
  };
  const shownIcon = icon ?? iconOf({ kind });

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return setError(t.form.required);
    const trip = kind === 'packing';
    const data = {
      name: trimmed,
      kind,
      icon,
      tone,
      note: note.trim() || undefined,
      tripDate: trip ? tripDate || undefined : undefined,
      place: trip ? place.trim() || undefined : undefined,
    };
    if (list) {
      await listRepo.update(list.id, changedFields(opened ?? list, data));
      onSaved(list.id);
    } else {
      const inUse = existing.filter((l) => !l.archived);
      const created = await listRepo.create({ ...data, order: nextOrder(inUse) });
      if (starter) {
        const n = await fillFromStarter(created.id, starter);
        void toast(tLists.startedFrom(trimmed, n));
      }
      onSaved(created.id);
    }
    onClose();
  }

  return (
    <Form onSubmit={save}>
      {!list ? (
        <SelectField
          label={tLists.starters.label}
          hint={tLists.starters.hint}
          value={starter}
          onChange={(e) => pickStarter(e.target.value as StarterId | '')}
        >
          <option value="">{tLists.starters.none}</option>
          {STARTERS.map((id) => (
            <option key={id} value={id}>
              {starterName(id)}
            </option>
          ))}
        </SelectField>
      ) : null}
      <TextField
        label={tLists.listName}
        maxLength={LIST_NAME_MAX}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        error={error}
        data-autofocus
      />
      <SelectField
        label={tLists.kind}
        value={kind}
        onChange={(e) => setKind(e.target.value as ListKind)}
      >
        {KINDS.map((k) => (
          <option key={k} value={k}>
            {tLists.kinds[k]}
          </option>
        ))}
      </SelectField>
      <div className={styles.field} role="group" aria-labelledby="list-colour-legend">
        <span className={styles.legend} id="list-colour-legend">
          {tLists.listColour}
        </span>
        <div className={styles.choices}>
          <button
            type="button"
            className={`${styles.choice} ${styles.swatch}`}
            aria-pressed={tone === undefined}
            aria-label={tLists.noColour}
            title={tLists.noColour}
            onClick={() => setTone(undefined)}
          >
            <span className={`${styles.dot} ${styles.dotNone}`} />
          </button>
          {TONES.map((i) => (
            <button
              key={i}
              type="button"
              className={`${styles.choice} ${styles.swatch}`}
              aria-pressed={tone === i}
              aria-label={tLists.colourN(i + 1)}
              title={tLists.colourN(i + 1)}
              onClick={() => setTone(i)}
            >
              <span className={styles.dot} style={{ background: categoryColor(i) }} />
            </button>
          ))}
        </div>
      </div>
      <div className={styles.field} role="group" aria-labelledby="list-icon-legend">
        <span className={styles.legend} id="list-icon-legend">
          {tLists.listIcon}
        </span>
        <div className={styles.choices}>
          {LIST_ICONS.map((id) => (
            <button
              key={id}
              type="button"
              className={styles.choice}
              aria-pressed={shownIcon === id}
              aria-label={tLists.iconNames[id]}
              title={tLists.iconNames[id]}
              onClick={() => setIcon(id)}
            >
              <Icon name={id} size={20} />
            </button>
          ))}
        </div>
      </div>
      {kind === 'packing' ? (
        <>
          <TextField
            label={tLists.tripPlace}
            value={place}
            onChange={(e) => setPlace(e.target.value)}
          />
          <DayField label={tLists.tripDate} value={tripDate} onChange={setTripDate} />
        </>
      ) : null}
      <TextArea
        label={tLists.note}
        rows={3}
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <FormActions
        start={
          list ? (
            <Button
              variant="danger"
              onClick={() => {
                deleteListWithUndo(list.id);
                onClose();
              }}
            >
              {tLists.deleteList}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={onClose}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {t.actions.save}
        </Button>
      </FormActions>
    </Form>
  );
}

/** The list's icon, tinted with its colour when it has one (the name is always shown beside it). */
export function ListMark({
  list,
  size = 18,
}: {
  list: Pick<List, 'icon' | 'kind' | 'tone'>;
  size?: number;
}) {
  return (
    <span
      className={styles.mark}
      aria-hidden
      style={
        list.tone !== undefined
          ? ({ '--list-tone': categoryColor(list.tone) } as CSSProperties)
          : undefined
      }
    >
      <Icon name={iconOf(list)} size={size} />
    </span>
  );
}
