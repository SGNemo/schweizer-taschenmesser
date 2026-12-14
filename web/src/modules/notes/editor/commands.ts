import type { Editor } from '@tiptap/core';
import { type HighlightTone, toneAttrs } from './extensions';
import { tNotes } from '@/strings.notes';

export interface SlashCommand {
  id: string;
  label: () => string;
  /** Lowercase search words in all UI languages that matter (German + English). */
  keywords: string;
  run: (editor: Editor) => void;
}

const c = (e: Editor) => e.chain().focus();

/** The `/` menu; the same actions as the toolbar and the Markdown shortcuts. */
export const SLASH_COMMANDS: SlashCommand[] = [
  {
    id: 'h1',
    label: () => tNotes.fmt.h1,
    keywords: 'h1 heading title',
    run: (e) => void c(e).toggleHeading({ level: 1 }).run(),
  },
  {
    id: 'h2',
    label: () => tNotes.fmt.h2,
    keywords: 'h2 heading',
    run: (e) => void c(e).toggleHeading({ level: 2 }).run(),
  },
  {
    id: 'h3',
    label: () => tNotes.fmt.h3,
    keywords: 'h3 heading',
    run: (e) => void c(e).toggleHeading({ level: 3 }).run(),
  },
  {
    id: 'bullet',
    label: () => tNotes.fmt.bullet,
    keywords: 'liste list bullet punkte',
    run: (e) => void c(e).toggleBulletList().run(),
  },
  {
    id: 'ordered',
    label: () => tNotes.fmt.ordered,
    keywords: 'nummeriert numbered ordered',
    run: (e) => void c(e).toggleOrderedList().run(),
  },
  {
    id: 'task',
    label: () => tNotes.fmt.task,
    keywords: 'checkliste todo task check aufgabe',
    run: (e) => void c(e).toggleTaskList().run(),
  },
  {
    id: 'quote',
    label: () => tNotes.fmt.quote,
    keywords: 'zitat quote',
    run: (e) => void c(e).toggleBlockquote().run(),
  },
  {
    id: 'code',
    label: () => tNotes.fmt.codeBlock,
    keywords: 'code block codeblock',
    run: (e) => void c(e).toggleCodeBlock().run(),
  },
  {
    id: 'table',
    label: () => tNotes.fmt.table,
    keywords: 'tabelle table',
    run: (e) => void c(e).insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(),
  },
  {
    id: 'rule',
    label: () => tNotes.fmt.rule,
    keywords: 'trennlinie linie divider rule hr',
    run: (e) => void c(e).setHorizontalRule().run(),
  },
  {
    id: 'highlight',
    label: () => tNotes.fmt.highlight,
    keywords: 'hervorheben highlight markieren',
    run: (e) => void c(e).toggleHighlight(toneAttrs('accent')).run(),
  },
];

export const toneLabel = (tone: HighlightTone): string => tNotes.tones[tone];
