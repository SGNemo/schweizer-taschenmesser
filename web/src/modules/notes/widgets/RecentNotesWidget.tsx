import { useLiveQuery } from 'dexie-react-hooks';
import { t } from '@/strings';
import { WidgetBody } from '@/ui';
import { displayTitle, excerpt } from '../logic';
import { loadRecentNotes } from './data';
import styles from './RecentNotesWidget.module.css';
import { tNotes } from '@/strings.notes';

/**
 * Widget variant `notiz`: the scratch pad as a little sheet (serif title, the first lines), the pages changed last
 * underneath as small print, and "new page" when empty.
 */
export default function RecentNotesWidget() {
  const data = useLiveQuery(loadRecentNotes, []);
  const scratch = data?.scratch;
  const scratchText = scratch ? excerpt({ title: tNotes.scratch, body: scratch.body }, 120) : '';
  const recent = data?.recent ?? [];
  return (
    <WidgetBody
      loading={!data}
      isEmpty={!scratchText && recent.length === 0}
      empty={tNotes.widgetEmpty}
      emptyAction={{ label: t.homeEmpty.notes, to: '/notes?new=1' }}
    >
      {scratchText ? (
        // no inner link: the card's title leads to the notes (DESIGN-SPEC §4a)
        <div className={styles.sheet}>
          <span className={styles.title}>{tNotes.scratch}</span>
          <span className={styles.text}>{scratchText}</span>
        </div>
      ) : null}
      {recent.length > 0 ? (
        <ul className={styles.list}>
          {recent.map((n) => (
            <li key={n.id}>{displayTitle(n)}</li>
          ))}
        </ul>
      ) : null}
    </WidgetBody>
  );
}
