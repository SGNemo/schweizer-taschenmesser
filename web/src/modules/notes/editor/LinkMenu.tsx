import type { Editor } from '@tiptap/core';
import { useMemo } from 'react';
import styles from './Editor.module.css';
import { useTypeaheadKeys, useTypeaheadOpen } from './useTypeahead';
import { tNotes } from '@/strings.notes';

const TRIGGER = /\[\[([^\]\n|]*)$/;

/** Typing `[[` lists page titles; arrows + Enter/Tab insert a link, Esc closes. The new title becomes a link too. */
export function LinkMenu({
  editor,
  titles,
}: {
  editor: Editor;
  /** Called when the menu opens or the query changes: the current page titles. */
  titles: (query: string) => string[];
}) {
  const [open, close] = useTypeaheadOpen(editor, TRIGGER, 2);

  const items = useMemo(() => {
    if (!open) return [];
    const found = titles(open.query);
    const q = open.query.trim();
    const exact = found.some((x) => x.toLowerCase() === q.toLowerCase());
    return q && !exact ? [...found, q] : found;
  }, [open, titles]);

  const choose = (target: string) => {
    if (!open || !target) return;
    editor
      .chain()
      .focus()
      .deleteRange({ from: open.from, to: editor.state.selection.from })
      .insertContent({ type: 'wikiLink', attrs: { target } })
      .insertContent(' ')
      .run();
  };
  const index = useTypeaheadKeys(editor, open, close, items, choose);

  if (!open || items.length === 0) return null;
  return (
    <div
      className={styles.slash}
      style={{ left: open.left, top: open.top }}
      role="listbox"
      aria-label={tNotes.links.menu}
    >
      {items.map((title, i) => {
        const isNew =
          i === items.length - 1 &&
          open.query.trim() === title &&
          !titles(open.query).includes(title);
        return (
          <button
            key={`${i}-${title}`}
            type="button"
            role="option"
            aria-selected={i === index}
            className={i === index ? `${styles.slashItem} ${styles.slashActive}` : styles.slashItem}
            onMouseDown={(e) => {
              e.preventDefault();
              choose(title);
            }}
          >
            {isNew ? tNotes.links.newPage(title) : title}
          </button>
        );
      })}
    </div>
  );
}
