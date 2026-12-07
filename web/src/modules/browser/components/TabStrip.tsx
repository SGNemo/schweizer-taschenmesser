import { useShallow } from 'zustand/react/shallow';
import { Icon, IconButton } from '@/ui';
import { displayUrl } from '../lib/urlPolicy';
import { useBrowserTabs, type Tab } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

const tabLabel = (x: Tab): string =>
  (x.isPrivate ? '◐ ' : '') +
  (x.title || (x.opened ? displayUrl(x.url) : tBrowser.toolbar.untitled));

/** One tab of the strip: re-renders only when its own label or the active tab changes. */
function TabItem({
  id,
  active,
  onPick,
}: {
  id: number;
  active: boolean;
  onPick: (id: number) => void;
}) {
  const label = useBrowserTabs((s) => {
    const x = s.tabs.find((t) => t.id === id);
    return x ? tabLabel(x) : '';
  });
  return (
    <div className={`${styles.tab} ${active ? styles.tabActive : ''}`}>
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        className={styles.tabTitle}
        onClick={() => onPick(id)}
      >
        {label}
      </button>
      <IconButton
        label={tBrowser.toolbar.closeTab}
        onClick={() => void useBrowserTabs.getState().closeTab(id)}
      >
        <Icon name="close" />
      </IconButton>
    </div>
  );
}

/**
 * The tab strip. Selects only the tab ids and the active id: page events (`blocked`, `seen`, `loading`)
 * never re-render it, a title only re-renders its own tab.
 */
export function TabStrip({
  overview,
  onPick,
  onNew,
  onToggleOverview,
}: {
  /** The tab overview is shown (the grid button goes back). */
  overview: boolean;
  onPick: (id: number) => void;
  onNew: () => void;
  onToggleOverview: () => void;
}) {
  const ids = useBrowserTabs(useShallow((s) => s.tabs.map((x) => x.id)));
  const activeId = useBrowserTabs((s) => s.activeId);
  return (
    <nav className={styles.tabs} aria-label={tBrowser.toolbar.tabs} data-testid="tab-strip">
      {ids.map((id) => (
        <TabItem key={id} id={id} active={id === activeId} onPick={onPick} />
      ))}
      <IconButton label={tBrowser.toolbar.newTab} onClick={onNew}>
        <Icon name="plus" />
      </IconButton>
      {ids.length > 0 ? (
        <IconButton
          label={overview ? tBrowser.tabs.back : tBrowser.tabs.openAll}
          onClick={onToggleOverview}
        >
          <Icon name="grid" />
        </IconButton>
      ) : null}
    </nav>
  );
}
