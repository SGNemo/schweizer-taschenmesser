import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { EditorContent, useEditor } from '@tiptap/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BubbleToolbar } from './BubbleToolbar';
import { LinkMenu } from './LinkMenu';
import styles from './Editor.module.css';
import { noteExtensions } from './extensions';
import { storeImage } from './images';
import { SlashMenu } from './SlashMenu';
import { createNavRelay } from './wikiLinkNode';
import { tNotes } from '@/strings.notes';

export interface EditorApi {
  clear: () => void;
  focus: () => void;
  /** Replaces the whole text (history restore); goes through the normal autosave. */
  setMarkdown: (markdown: string) => void;
}

export interface EditorSurfaceProps {
  /** Markdown the editor starts with. */
  initial: string;
  /** Called on every change with a getter: serialise only when you need the text. */
  onDirty: (read: () => string) => void;
  /** Editor lost focus (a good moment to save). */
  onBlur: () => void;
  width: 'narrow' | 'medium' | 'full';
  /** Put the caret into the text when the editor appears (marked `data-autofocus` on the text box). */
  focusOnOpen: boolean;
  onError: (message: string) => void;
  /** The editor exists and `apiRef` is filled. */
  onReady?: () => void;
  /** Filled with imperative helpers once the editor exists. */
  apiRef?: { current: EditorApi | null };
  /** Scratch pad: offers "move to a new page" for the selection; receives its Markdown (already removed here). */
  onMoveSelection?: (markdown: string) => void;
  /** Page titles for the `[[` menu (matching `query`). */
  linkTitles?: (query: string) => string[];
  /** A `[[link]]` was clicked. */
  onOpenLink?: (target: string) => void;
  /** The selection (checklist item or any text) becomes a to-do. */
  onTodo?: (text: string) => void;
}

const noTitles = (): string[] => [];

/** A field that takes typing (the page's title, a search box …); the editor never takes the caret from one. */
function isTypingField(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement)
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'color', 'file'].includes(
      el.type,
    );
  return el instanceof HTMLElement && el.isContentEditable;
}

/** The rich-text surface (lazy chunk of the notes route). Markdown in, Markdown out. */
export default function EditorSurface({
  initial,
  onDirty,
  onBlur,
  width,
  focusOnOpen,
  onError,
  apiRef,
  onReady,
  onMoveSelection,
  linkTitles,
  onOpenLink,
  onTodo,
}: EditorSurfaceProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const editorRef = useRef<Editor | null>(null);
  const [relay] = useState(createNavRelay);
  useEffect(() => {
    relay.set(onOpenLink ?? (() => undefined));
  }, [relay, onOpenLink]);

  const insertImages = useCallback(
    async (files: File[]) => {
      for (const file of files) {
        try {
          const src = await storeImage(file);
          editorRef.current
            ?.chain()
            .focus()
            .setImage({ src, alt: file.name.replace(/\.[^.]+$/, '') })
            .run();
        } catch {
          onError(tNotes.imageFailed);
        }
      }
    },
    [onError],
  );

  const editor = useEditor({
    extensions: noteExtensions(relay.navigate),
    content: initial,
    contentType: 'markdown',
    // Not TipTap's `autofocus`: it focuses a tick later without looking, and so took the caret out of the title
    // field while someone was already typing there (the title landed in the text). See `focusOnOpen` below.
    autofocus: false,
    shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: {
        'aria-label': tNotes.editorLabel,
        'aria-multiline': 'true',
        role: 'textbox',
        spellcheck: 'true',
        ...(focusOnOpen ? { 'data-autofocus': 'true' } : {}),
      },
      handlePaste: (_view, event) => {
        const files = [...(event.clipboardData?.files ?? [])].filter((f) =>
          f.type.startsWith('image/'),
        );
        if (!files.length) return false;
        void insertImages(files);
        return true;
      },
      handleDrop: (_view, event) => {
        const files = [...(event.dataTransfer?.files ?? [])].filter((f) =>
          f.type.startsWith('image/'),
        );
        if (!files.length) return false;
        event.preventDefault();
        void insertImages(files);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => onDirty(() => e.getMarkdown()),
    onBlur: () => onBlur(),
  });

  useEffect(() => {
    editorRef.current = editor;
    if (apiRef && editor)
      apiRef.current = {
        // Synchronous (TipTap's own `focus()` is deferred, so fast typing would still land in the title).
        focus: () => {
          editor.view.dispatch(
            editor.state.tr.setSelection(TextSelection.atStart(editor.state.doc)),
          );
          editor.view.focus();
        },
        clear: () => void editor.chain().focus().clearContent(true).run(),
        setMarkdown: (markdown) =>
          void editor.chain().setContent(markdown, { contentType: 'markdown' }).run(),
      };
    if (editor) onReady?.();
    // Caret to the end of the text once the editor is there (a tick later, as TipTap's own option did), but never
    // out of another field the user is already typing in. The shell moves focus to the page's main region after a
    // navigation; when that lands later, take focus back (only from the page itself).
    const timers: ReturnType<typeof setTimeout>[] = [];
    if (editor && focusOnOpen) {
      const focusEnd = (from: (active: Element | null) => boolean) => {
        if (editor.isDestroyed || editor.isFocused || !from(document.activeElement)) return;
        // Synchronous: checking the focus and taking it happen in one step.
        editor.view.dispatch(editor.state.tr.setSelection(TextSelection.atEnd(editor.state.doc)));
        editor.view.focus();
      };
      timers.push(setTimeout(() => focusEnd((a) => !isTypingField(a)), 0));
      for (const ms of [50, 250]) {
        timers.push(
          setTimeout(() => focusEnd((a) => a === document.body || a?.tagName === 'MAIN'), ms),
        );
      }
    }
    return () => {
      timers.forEach(clearTimeout);
      if (apiRef) apiRef.current = null;
    };
    // `onReady` is a fresh function each render; the editor appearing is the only trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor, apiRef]);

  if (!editor) return null;
  return (
    <div className={styles.surface} data-width={width}>
      <EditorContent editor={editor} className={styles.content} />
      <BubbleToolbar
        editor={editor}
        onTodo={
          onTodo
            ? () => {
                const { from, to } = editor.state.selection;
                const text = editor.state.doc
                  .textBetween(from, to, ' ')
                  .replace(/\s+/g, ' ')
                  .trim();
                if (text) onTodo(text.slice(0, 200));
              }
            : undefined
        }
        onMove={
          onMoveSelection
            ? () => {
                const { from, to } = editor.state.selection;
                const content = editor.state.doc.slice(from, to).content.toJSON() as unknown[];
                const markdown = editor.markdown?.serialize({
                  type: 'doc',
                  content: content as never,
                });
                if (!markdown?.trim()) return;
                editor.chain().focus().deleteSelection().run();
                onMoveSelection(markdown.trim());
              }
            : undefined
        }
      />
      <LinkMenu editor={editor} titles={linkTitles ?? noTitles} />
      <SlashMenu editor={editor} onImage={() => fileInput.current?.click()} />
      <input
        ref={fileInput}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = '';
          void insertImages(files);
        }}
      />
    </div>
  );
}
