import type { RefObject } from 'react';
import type { MailAccountRef } from '@/core/mail/types';
import type { CachedThreadView } from '../cache';
import { STEPS } from '../mailActions';
import type { ListSelection } from '../useListSelection';
import { BatchBar } from './BatchBar';

/** The batch bar over the selected rows, wired to the page's selection, open thread and reload. */
export function ListBatchBar({
  account,
  selected,
  labelId,
  confirmMoves,
  selection,
  setSelecting,
  selectRow,
  threadId,
  update,
  onOpenChanged,
  reload,
}: {
  account: MailAccountRef;
  selected: CachedThreadView[];
  labelId: string;
  confirmMoves: boolean;
  selection: ListSelection['selection'];
  setSelecting: (on: boolean) => void;
  selectRow: RefObject<HTMLDivElement | null>;
  threadId: string | null;
  update: (next: Record<string, string | null>) => void;
  /** The open thread was part of the batch. */
  onOpenChanged: () => void;
  reload: () => void;
}) {
  return (
    <BatchBar
      account={account}
      targets={selected}
      labelId={labelId}
      confirmMoves={confirmMoves}
      onCancel={() => {
        selection.clear();
        setSelecting(false);
      }}
      onSettled={(failed) => {
        selection.clear();
        for (const id of failed) selection.toggle(id, false);
        // The bar goes away with the selection: focus stays on the page instead of falling to the body.
        if (failed.length === 0)
          selectRow.current?.querySelector<HTMLElement>('[data-testid="mail-select"]')?.focus();
      }}
      onDone={(direction, ids, action) => {
        if (direction === 'do') {
          if (threadId && ids.includes(threadId) && STEPS[action].leaves) update({ thread: null });
        }
        // The open thread was part of it: it reloads, so its buttons show the new state.
        if (threadId && ids.includes(threadId)) onOpenChanged();
        reload();
      }}
    />
  );
}
