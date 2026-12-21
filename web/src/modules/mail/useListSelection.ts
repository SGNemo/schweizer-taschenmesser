import { useMemo, useRef, useState } from 'react';
import { useSelection } from '@/ui';
import type { CachedThreadView } from './cache';

/**
 * Select mode (manage permission): checkboxes on the rows and the batch bar. A new folder, search or
 * account (`viewKey`) starts without a selection.
 */
export function useListSelection(shown: CachedThreadView[], loading: boolean, viewKey: string) {
  const [selecting, setSelecting] = useState(false);
  // The row that holds the select switch (`Button` takes no ref): focus goes back to the switch after a batch.
  const selectRow = useRef<HTMLDivElement>(null);
  const order = useMemo(() => shown.map((th) => th.id), [shown]);
  const selection = useSelection(order);
  // Only what is on screen counts (a reload can drop a selected thread).
  const selected = shown.filter((th) => selection.isSelected(th.id));
  // A batch emptied the list: select mode ends with it (its switch is gone).
  if (selecting && shown.length === 0 && !loading) setSelecting(false);
  const [seenView, setSeenView] = useState(viewKey);
  if (seenView !== viewKey) {
    setSeenView(viewKey);
    setSelecting(false);
    if (selection.count > 0) selection.clear();
  }
  return { selecting, setSelecting, selectRow, selection, selected };
}

export type ListSelection = ReturnType<typeof useListSelection>;
