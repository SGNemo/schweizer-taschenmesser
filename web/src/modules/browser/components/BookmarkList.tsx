import type { Stored } from '@/core/db/types';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import { Icon, IconButton, ItemList, ItemRow } from '@/ui';
import { displayUrl } from '../lib/urlPolicy';
import { bookmarkRepo } from '../repo';
import type { Bookmark } from '../schema';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/** Every bookmark as a row: a click opens it, the bin deletes it (with "Rückgängig"). */
export function BookmarkList({
  marks,
  empty,
  onOpen,
}: {
  marks: Stored<Bookmark>[] | undefined;
  /** What the list says while there are no bookmarks. */
  empty: string;
  onOpen: (url: string) => void;
}) {
  return (
    <div className={styles.panel}>
      {marks && marks.length === 0 ? <p className={styles.muted}>{empty}</p> : null}
      <ItemList label={tBrowser.bookmarks.title}>
        {(marks ?? []).map((m) => (
          <ItemRow
            key={m.id}
            title={m.title}
            meta={displayUrl(m.url)}
            onOpen={() => onOpen(m.url)}
            actions={
              <IconButton
                label={t.actions.delete}
                onClick={() =>
                  void deleteWithUndo(() => bookmarkRepo.remove(m.id), tBrowser.bookmarks.removed)
                }
              >
                <Icon name="trash" />
              </IconButton>
            }
          />
        ))}
      </ItemList>
    </div>
  );
}
