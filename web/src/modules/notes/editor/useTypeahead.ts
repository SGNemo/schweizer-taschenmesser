import type { Editor } from '@tiptap/core';
import { useEffect, useState } from 'react';

export interface TypeaheadOpen {
  /** Document position where the typed trigger (`/`, `[[`) starts. */
  from: number;
  query: string;
  left: number;
  top: number;
}

/**
 * Where a menu at the cursor is open: `trigger` matches the text before the cursor, its first group is the
 * query, `mark` is the length of the sign in front of it. `trigger` must be a constant.
 */
export function useTypeaheadOpen(editor: Editor, trigger: RegExp, mark: number) {
  const [open, setOpen] = useState<TypeaheadOpen | null>(null);
  useEffect(() => {
    const update = () => {
      const { selection } = editor.state;
      if (!selection.empty || selection.$from.parent.type.name === 'codeBlock')
        return setOpen(null);
      const before = selection.$from.parent.textBetween(
        0,
        selection.$from.parentOffset,
        undefined,
        '￼',
      );
      const m = trigger.exec(before);
      if (!m) return setOpen(null);
      const from = selection.from - m[1]!.length - mark;
      const box = editor.view.coordsAtPos(selection.from);
      const host = editor.view.dom.getBoundingClientRect();
      setOpen({ from, query: m[1]!, left: box.left - host.left, top: box.bottom - host.top });
    };
    editor.on('transaction', update);
    return () => void editor.off('transaction', update);
  }, [editor, trigger, mark]);
  return [open, () => setOpen(null)] as const;
}

/** Arrows move, Enter/Tab choose, Esc closes. Returns the marked entry; a new query starts at the first one. */
export function useTypeaheadKeys<T>(
  editor: Editor,
  open: TypeaheadOpen | null,
  close: () => void,
  items: readonly T[],
  choose: (item: T) => void,
): number {
  const [pick, setPick] = useState({ q: '', i: 0 });
  const index = open && pick.q === open.query ? Math.min(pick.i, Math.max(items.length - 1, 0)) : 0;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      const item = items[index];
      if (e.key === 'Escape') {
        close();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const next = items.length
          ? (index + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length
          : 0;
        setPick({ q: open.query, i: next });
      } else if ((e.key === 'Enter' || e.key === 'Tab') && item !== undefined) {
        choose(item);
      } else {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const dom = editor.view.dom;
    dom.addEventListener('keydown', onKey, true);
    return () => dom.removeEventListener('keydown', onKey, true);
  }, [editor, open, close, items, index, choose]);
  return index;
}
