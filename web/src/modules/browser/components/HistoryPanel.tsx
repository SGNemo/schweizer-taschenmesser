import { useLiveQuery } from 'dexie-react-hooks';
import { Button, ItemList, ItemRow } from '@/ui';
import { clearHistory, HISTORY_PANEL_ROWS, newestVisits } from '../lib/history';
import { displayUrl } from '../lib/urlPolicy';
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
    await clearHistory(tBrowser.history.cleared);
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
