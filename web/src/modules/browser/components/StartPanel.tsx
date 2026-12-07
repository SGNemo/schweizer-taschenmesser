import { useLiveQuery } from 'dexie-react-hooks';
import { useShallow } from 'zustand/react/shallow';
import type { Stored } from '@/core/db/types';
import { Button, ItemList, ItemRow } from '@/ui';
import { distinctByUrl, HISTORY_PANEL_ROWS, newestVisits, RECENT_ADDRESSES } from '../lib/history';
import { reopenTarget } from '../lib/reopen';
import { displayUrl, hostOf } from '../lib/urlPolicy';
import type { Bookmark } from '../schema';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/**
 * The start view of a tab without a page: bookmark tiles, "Tab neu öffnen" and the last pages
 * visited. Reads the history only while it is shown (never while a page is open).
 */
export function StartPanel({
  inPrivateTab,
  historyOn,
  marks,
  onOpen,
}: {
  inPrivateTab: boolean;
  historyOn: boolean;
  marks: Stored<Bookmark>[] | undefined;
  onOpen: (url: string) => void;
}) {
  const visits = useLiveQuery(() => newestVisits(HISTORY_PANEL_ROWS), []);
  // The last pages visited, each address once (history is empty when it is switched off).
  const recent = distinctByUrl(visits ?? [], RECENT_ADDRESSES);

  // "Tab neu öffnen" on the start view: the tab closed last in this session, else – only while no page is open in any
  // tab, which is the state after a restart – the last page of the history (and only while the history is on). Not in
  // a private tab: it would load a normal page there.
  const lastClosed = useBrowserTabs((s) => s.lastClosed);
  const anyOpen = useBrowserTabs((s) => s.tabs.some((x) => x.opened));
  const openUrls = useBrowserTabs(
    useShallow((s) => s.tabs.filter((x) => x.opened && !x.isPrivate).map((x) => x.url)),
  );
  const reopen = reopenTarget({
    lastClosed,
    inPrivateTab,
    anyOpen,
    openUrls,
    historyOn,
    lastVisit: recent[0],
  });
  // The offer names its page: the list below does not repeat it.
  const recentRows = reopen ? recent.filter((v) => v.url !== reopen.url) : recent;

  return (
    <div className={styles.panel}>
      <h2>{tBrowser.start.title}</h2>
      <p className={styles.muted}>{tBrowser.start.body}</p>
      {/* Tabs live in memory only: after a restart, or after closing the last tab, the page that was open is one
          click away (never a private tab; with the history off only the tab closed in this session). */}
      {reopen ? (
        <div className={styles.reopen} data-testid="browser-reopen">
          <Button
            onClick={() => {
              useBrowserTabs.getState().forgetClosed();
              onOpen(reopen.url);
            }}
          >
            {tBrowser.start.reopen}
          </Button>
          <span className={styles.muted}>
            {tBrowser.start.reopenHint(reopen.title || displayUrl(reopen.url))}
          </span>
        </div>
      ) : null}
      <h3>{tBrowser.start.bookmarks}</h3>
      {marks && marks.length === 0 ? <p className={styles.muted}>{tBrowser.start.none}</p> : null}
      <ul className={styles.tiles} aria-label={tBrowser.start.bookmarks}>
        {(marks ?? []).slice(0, 12).map((m) => (
          <li key={m.id}>
            <button
              type="button"
              className={styles.tile}
              title={m.title}
              onClick={() => onOpen(m.url)}
            >
              <span className={styles.tileMark} aria-hidden="true">
                {(hostOf(m.url) ?? m.title)
                  .replace(/^[^\p{L}\p{N}]+/u, '')
                  .charAt(0)
                  .toUpperCase() || '·'}
              </span>
              <span className={styles.tileLabel}>{m.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {recentRows.length > 0 ? (
        <>
          <h3>{tBrowser.start.recent}</h3>
          <ItemList label={tBrowser.start.recent}>
            {recentRows.map((v) => (
              <ItemRow
                key={v.id}
                title={v.title || displayUrl(v.url)}
                meta={displayUrl(v.url)}
                onOpen={() => onOpen(v.url)}
              />
            ))}
          </ItemList>
        </>
      ) : null}
      <div className={styles.actions}>
        <Button onClick={() => useBrowserTabs.getState().newTab(true)}>
          {tBrowser.start.newPrivate}
        </Button>
      </div>
    </div>
  );
}
