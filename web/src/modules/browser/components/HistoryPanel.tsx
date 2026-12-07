import { useLiveQuery } from 'dexie-react-hooks';
import { deleteWithUndo } from '@/core/undo/withToast';
import { Button, ItemList, ItemRow } from '@/ui';
import { HISTORY_PANEL_ROWS, newestVisits, tidyHistoryAfterClear } from '../lib/history';
import { displayUrl } from '../lib/urlPolicy';
import { historyRepo } from '../repo';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/** "Verlauf": the newest visits, newest first; reads the history only while it is shown. */
export function HistoryPanel({
  historyOn,
  onOpen,
}: {
  historyOn: boolean;
  onOpen: (url: string) => void;
}) {
  const visits = useLiveQuery(() => newestVisits(HISTORY_PANEL_ROWS), []);

  async function clear() {
    // A cleared history names no page any more, not as "Zuletzt offen" either.
    useBrowserTabs.getState().forgetClosed();
    // One write for all rows (one live-query run instead of one per row); undo restores them all.
    await deleteWithUndo(async () => {
      const ids = await historyRepo.active().primaryKeys();
      await historyRepo.removeMany(ids);
    }, tBrowser.history.cleared);
    tidyHistoryAfterClear();
  }

  return (
    <div className={styles.panel}>
      <h2>{tBrowser.history.title}</h2>
      {!historyOn ? <p className={styles.muted}>{tBrowser.history.off}</p> : null}
      {visits && visits.length === 0 ? (
        <p className={styles.muted}>{tBrowser.history.empty}</p>
      ) : null}
      <ItemList label={tBrowser.history.title}>
        {(visits ?? []).map((v) => (
          <ItemRow
            key={v.id}
            title={v.title || displayUrl(v.url)}
            meta={displayUrl(v.url)}
            onOpen={() => onOpen(v.url)}
          />
        ))}
      </ItemList>
      {visits && visits.length > 0 ? (
        <div className={styles.actions}>
          <Button onClick={() => void clear()}>{tBrowser.history.clear}</Button>
        </div>
      ) : null}
    </div>
  );
}
