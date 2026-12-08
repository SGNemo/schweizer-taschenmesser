import { MODULE_HUES, type ModuleHue } from '@/core/modules/types';
import { useUiStore } from '@/stores/ui';
import { tTodos } from '@/strings.todos';
import styles from '../routes/todos.module.css';
import { INBOX_ID } from '../repo';

/**
 * The hue of a list (T1): the inbox is slate, every other list takes one of the other hues from its id, so the same
 * list always has the same dot on every device. Tokens only – a list's own `color` is data nothing in the UI sets.
 */
export function listHue(id: string): ModuleHue {
  if (id === INBOX_ID) return 'slate';
  const pool = MODULE_HUES.filter((h) => h !== 'slate');
  let sum = 0;
  for (const ch of id) sum = (sum * 31 + ch.codePointAt(0)!) >>> 0;
  return pool[sum % pool.length]!;
}

/**
 * A list as a small dot in its hue (rows of „Alle“ and „Irgendwann“, board cards). The dot only tells lists apart: its
 * name is its text for a screen reader and the hover title; under „Bilder: Aufgeräumt“ the name stands as a word.
 */
export function ListDot({ id, name }: { id: string; name: string }) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  if (!name) return null;
  if (tidy) return <span className={styles.listName}>{name}</span>;
  return (
    <span
      className={styles.listDot}
      data-hue={listHue(id)}
      role="img"
      aria-label={tTodos.listDot(name)}
      title={name}
    />
  );
}
