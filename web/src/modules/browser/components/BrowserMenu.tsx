import { sendLabel, sendLine, sendToDevice, useDeviceTargets } from '@/core/exchange/send';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { Icon, IconButton, ItemList, ItemRow } from '@/ui';
import { isWebUrl } from '../lib/urlPolicy';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/**
 * The browser menu in the side panel, in two groups: „Diese Seite" (only while a page is open) and
 * „Browser". Zoom and the blocked count of the active tab are selected here, so a flood of `blocked`
 * events re-renders this list (while it is open) and not the page.
 */
export function BrowserMenu({
  tabId,
  isPrivate,
  current,
  pageOpen,
  canRead,
  inOverview,
  onReader,
  onSaveToList,
  onSaveAsNote,
  onNewPrivate,
  onAllTabs,
  onBookmarks,
  onHistory,
  onBlocker,
  onClear,
}: {
  tabId: number | null;
  isPrivate: boolean;
  current: string;
  /** A page is open in the active tab: the group „Diese Seite" is shown. */
  pageOpen: boolean;
  canRead: boolean;
  /** The tab overview is shown: its entry goes back to the page. */
  inOverview: boolean;
  onReader: () => void;
  onSaveToList: () => void;
  onSaveAsNote: () => void;
  onNewPrivate: () => void;
  onAllTabs: () => void;
  onBookmarks: () => void;
  onHistory: () => void;
  onBlocker: () => void;
  onClear: () => void;
}) {
  const zoom = useBrowserTabs((s) => s.tabs.find((x) => x.id === tabId)?.zoom ?? 1);
  const blocked = useBrowserTabs((s) => s.tabs.find((x) => x.id === tabId)?.blocked ?? 0);
  // „An dein Handy senden“ (device exchange, package 3): the page's address, never from a private tab
  const deviceSide = useDeviceTargets((s) => s.side);
  const deviceTargets = useDeviceTargets((s) => s.targets);
  const toast = useUiStore.getState().toast;
  const zoomBy = (delta: number | 'reset') =>
    tabId !== null && void useBrowserTabs.getState().zoomBy(tabId, delta);

  return (
    <div className={styles.menu}>
      {pageOpen ? (
        <section className={styles.menuGroup} aria-labelledby="browser-menu-page">
          <h3 id="browser-menu-page" className={styles.menuHead}>
            {tBrowser.menu.groupPage}
          </h3>
          <ItemList label={tBrowser.menu.groupPage}>
            {canRead ? (
              <ItemRow title={tBrowser.menu.reader} lead={<Icon name="text" />} onOpen={onReader} />
            ) : null}
            <ItemRow
              title={tBrowser.menu.saveToList}
              lead={<Icon name="bookmark" />}
              onOpen={onSaveToList}
            />
            <ItemRow
              title={tBrowser.menu.saveAsNote}
              lead={<Icon name="note" />}
              onOpen={onSaveAsNote}
            />
            {tabId !== null && !isPrivate && isWebUrl(current)
              ? deviceTargets.map((d) => (
                  <ItemRow
                    key={`send-${d.id}`}
                    title={sendLabel(deviceSide, d)}
                    lead={<Icon name="swap" />}
                    onOpen={() =>
                      void sendToDevice({ body: current, peer: d.id }).then((o) =>
                        toast(sendLine(deviceSide, o)),
                      )
                    }
                  />
                ))
              : null}
            <ItemRow
              title={tBrowser.menu.openSystem}
              lead={<Icon name="external" />}
              onOpen={() => {
                if (isWebUrl(current)) void getPlatform().app.openUrl(current);
              }}
            />
            <ItemRow
              title={tBrowser.menu.zoom(Math.round(zoom * 100))}
              meta={tBrowser.menu.findHint}
              lead={<Icon name="maximize" />}
              end={
                <span className={styles.zoom}>
                  <IconButton label={tBrowser.menu.zoomOut} onClick={() => zoomBy(-0.1)}>
                    <Icon name="minus" />
                  </IconButton>
                  <IconButton label={tBrowser.menu.zoomIn} onClick={() => zoomBy(0.1)}>
                    <Icon name="plus" />
                  </IconButton>
                  <IconButton label={tBrowser.menu.zoomReset} onClick={() => zoomBy('reset')}>
                    <Icon name="reset" />
                  </IconButton>
                </span>
              }
            />
          </ItemList>
        </section>
      ) : null}
      <section className={styles.menuGroup} aria-labelledby="browser-menu-browser">
        <h3 id="browser-menu-browser" className={styles.menuHead}>
          {tBrowser.menu.groupBrowser}
        </h3>
        <ItemList label={tBrowser.menu.groupBrowser}>
          <ItemRow
            title={tBrowser.menu.newPrivate}
            lead={<Icon name="lock" />}
            onOpen={onNewPrivate}
          />
          <ItemRow
            title={inOverview ? tBrowser.tabs.back : tBrowser.tabs.openAll}
            lead={<Icon name="grid" />}
            onOpen={onAllTabs}
          />
          <ItemRow
            title={tBrowser.menu.bookmarks}
            lead={<Icon name="star" />}
            onOpen={onBookmarks}
          />
          <ItemRow title={tBrowser.menu.history} lead={<Icon name="clock" />} onOpen={onHistory} />
          <ItemRow
            title={tBrowser.menu.blocker}
            meta={blocked ? tBrowser.blocker.blockedCount(blocked) : undefined}
            lead={<Icon name="eyeOff" />}
            onOpen={onBlocker}
          />
          <ItemRow title={tBrowser.menu.clearData} lead={<Icon name="trash" />} onOpen={onClear} />
        </ItemList>
      </section>
    </div>
  );
}
