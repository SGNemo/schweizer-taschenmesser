import type { Editor } from '@tiptap/core';
import { useMemo } from 'react';
import { SLASH_COMMANDS, type SlashCommand } from './commands';
import styles from './Editor.module.css';
import { useTypeaheadKeys, useTypeaheadOpen } from './useTypeahead';
import { tNotes } from '@/strings.notes';

const TRIGGER = /(?:^|\s)\/([\p{L}\d]*)$/u;

/** `/` at the start of a word opens the command list; arrows + Enter/Tab choose, Esc closes. */
export function SlashMenu({ editor, onImage }: { editor: Editor; onImage: () => void }) {
  const [open, close] = useTypeaheadOpen(editor, TRIGGER, 1);

  const items = useMemo(() => {
    const q = open?.query.toLowerCase() ?? '';
    const all: SlashCommand[] = [
      ...SLASH_COMMANDS,
      {
        id: 'image',
        label: () => tNotes.fmt.image,
        keywords: 'bild image foto',
        run: () => onImage(),
      },
    ];
    return all.filter((c) => !q || `${c.label().toLowerCase()} ${c.keywords}`.includes(q));
  }, [open?.query, onImage]);

  const choose = (cmd: SlashCommand) => {
    if (!open) return;
    editor.chain().focus().deleteRange({ from: open.from, to: editor.state.selection.from }).run();
    cmd.run(editor);
  };
  const index = useTypeaheadKeys(editor, open, close, items, choose);

  if (!open) return null;
  return (
    <div
      className={styles.slash}
      style={{ left: open.left, top: open.top }}
      role="listbox"
      aria-label={tNotes.fmt.slash}
    >
      {items.length === 0 ? <div className={styles.slashEmpty}>{tNotes.fmt.slashEmpty}</div> : null}
      {items.map((c, i) => (
        <button
          key={c.id}
          type="button"
          role="option"
          aria-selected={i === index}
          className={i === index ? `${styles.slashItem} ${styles.slashActive}` : styles.slashItem}
          onMouseDown={(e) => {
            e.preventDefault();
            choose(c);
          }}
        >
          {c.label()}
        </button>
      ))}
    </div>
  );
}
