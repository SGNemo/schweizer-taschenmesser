import { changedFields } from '@/core/db/patch';
import { useState } from 'react';
import { Link } from 'react-router';
import { useLinks } from '@/core/entitylinks';
import type { Stored } from '@/core/db/types';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { formatMoneyInput, parseMoney } from '@/core/money';
import { Button, Checkbox, Dialog, Form, FormActions, SelectField, TextField } from '@/ui';
import { itemRepo, moveItem } from '../repo';
import { SECTIONS, SHOPPING_LIST_ID, type Item, type List, type Section } from '../schema';
import { tLists } from '@/strings.lists';

export function ItemEditor({
  item,
  kind,
  lists,
  onClose,
}: {
  item: Stored<Item> | null;
  kind: 'shopping' | 'packing' | 'checklist';
  /** Lists the entry can move to (in tab order); the entry's own list is always offered. */
  lists: readonly Stored<List>[];
  onClose: () => void;
}) {
  return (
    <Dialog askAfterTyping open={item !== null} onClose={onClose} title={tLists.editItem}>
      {item ? (
        <Fields key={item.id} item={item} kind={kind} lists={lists} onClose={onClose} />
      ) : null}
    </Dialog>
  );
}

function Fields({
  item,
  kind,
  lists,
  onClose,
}: {
  item: Stored<Item>;
  kind: 'shopping' | 'packing' | 'checklist';
  lists: readonly Stored<List>[];
  onClose: () => void;
}) {
  const [listId, setListId] = useState(item.listId);
  const shopping = kind === 'shopping' || item.listId === SHOPPING_LIST_ID;
  const [section, setSection] = useState<Section | ''>(item.section ?? '');
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(item);
  const [price, setPrice] = useState(
    item.priceCents === undefined ? '' : formatMoneyInput(item.priceCents),
  );
  const [recurring, setRecurring] = useState(item.recurring ?? false);
  const [category, setCategory] = useState(item.category ?? '');
  const [toBuy, setToBuy] = useState(item.toBuy ?? false);
  const [priceError, setPriceError] = useState('');
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(item.quantity ?? '');
  const [error, setError] = useState('');
  // The thing that asked for this entry (a pantry entry that ran low): the way back to it.
  const origin = useLinks({ module: 'lists', id: item.id })?.find(
    (l) => l.direction === 'out' && l.state.state === 'alive',
  );

  async function save() {
    if (!name.trim()) return setError(t.form.required);
    const cents = price.trim() === '' ? null : parseMoney(price);
    if (cents === undefined) return setPriceError(t.money.invalidAmount(formatMoneyInput(1250)));
    await itemRepo.update(
      item.id,
      changedFields(opened ?? item, {
        name: name.trim(),
        quantity: quantity.trim() || undefined,
        ...(shopping
          ? {
              section: section || undefined,
              priceCents: cents ?? undefined,
              recurring: recurring || undefined,
            }
          : {}),
        ...(kind === 'packing'
          ? { category: category.trim() || undefined, toBuy: toBuy || undefined }
          : {}),
      }),
    );
    const to = lists.find((l) => l.id === listId);
    if (to && listId !== item.listId) {
      const message = tLists.movedItem(name.trim(), to.name);
      void undoableWithToast(message, message, () => moveItem(item.id, listId));
    }
    onClose();
  }

  return (
    <Form onSubmit={save}>
      <TextField
        label={tLists.itemName}
        value={name}
        onChange={(e) => {
          setName(e.target.value);
          setError('');
        }}
        error={error}
        data-autofocus
      />
      {lists.length > 1 ? (
        <SelectField
          label={tLists.itemList}
          value={listId}
          onChange={(e) => setListId(e.target.value)}
        >
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </SelectField>
      ) : null}
      <TextField
        label={tLists.quantity}
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
      />
      {shopping ? (
        <>
          <SelectField
            label={tLists.section}
            value={section}
            onChange={(e) => setSection(e.target.value as Section | '')}
          >
            <option value="">{tLists.noSection}</option>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>
                {tLists.sections[s]}
              </option>
            ))}
          </SelectField>
          <TextField
            label={tLists.price}
            value={price}
            onChange={(e) => {
              setPrice(e.target.value);
              setPriceError('');
            }}
            error={priceError}
            inputMode="decimal"
          />
          <Checkbox
            label={tLists.recurring}
            checked={recurring}
            onChange={(e) => setRecurring(e.target.checked)}
          />
          <p>{tLists.recurringHint}</p>
        </>
      ) : null}
      {kind === 'packing' ? (
        <>
          <TextField
            label={tLists.category}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          <Checkbox
            label={tLists.toBuy}
            checked={toBuy}
            onChange={(e) => setToBuy(e.target.checked)}
          />
        </>
      ) : null}
      {origin?.state.state === 'alive' ? (
        <p>
          <Link to={origin.state.to} onClick={onClose}>
            {tLists.plan.fromPantry(origin.state.title)}
          </Link>
        </p>
      ) : null}
      <FormActions
        start={
          <Button
            variant="danger"
            onClick={() => {
              const message = tLists.removedItem(item.name);
              void undoableWithToast(message, message, () => itemRepo.remove(item.id));
              onClose();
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
    </Form>
  );
}
