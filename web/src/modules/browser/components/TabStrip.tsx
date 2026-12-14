import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { Icon, IconButton } from '@/ui';
import { displayUrl } from '../lib/urlPolicy';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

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
  const { label, isPrivate } = useBrowserTabs(
    useShallow((s) => {
      const x = s.tabs.find((t) => t.id === id);
      if (!x) return { label: '', isPrivate: false };
      const label = x.title || (x.opened ? displayUrl(x.url) : tBrowser.toolbar.untitled);
      return { label, isPrivate: x.isPrivate };
    }),
  );
  const ref = useRef<HTMLDivElement>(null);
  // The active tab is brought into view when it changes (a new tab, a tab picked in the overview).
  useEffect(() => {
    if (active) ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [active]);
  return (
    <div ref={ref} className={`${styles.tab} ${active ? styles.tabActive : ''}`}>
      <button
        type="button"
        aria-current={active ? 'page' : undefined}
        className={styles.tabTitle}
        title={label}
        onClick={() => onPick(id)}
      >
        {/* No site letter on the tabs (every tab the same, the title names the page). A private tab carries the
            half circle for the eye and says so in words for the screen reader. */}
        {isPrivate ? (
          <>
            <span className={styles.tabMark} aria-hidden="true">
              ◐
            </span>
            <span className="sr-only">{`${tBrowser.toolbar.privateTab}: `}</span>
          </>
        ) : null}
        <span className={styles.tabLabel}>{label}</span>
      </button>
      {/* The open tab always shows its ×; on another tab it lies over the end of the title and shows on
          hover or keyboard focus (fine pointers; on touch: open the tab first, or the tab overview). */}
      <IconButton
        label={tBrowser.toolbar.closeTab}
        className={styles.tabClose}
        onClick={() => void useBrowserTabs.getState().closeTab(id)}
      >
        <Icon name="close" />
      </IconButton>
    </div>
  );
}

/**
 * The tab strip and the "Neuer Tab" button right after it. Only the tabs scroll; the button stays in
 * sight. Selects only the tab ids and the active id: page events (`blocked`, `seen`, `loading`) never
 * re-render it, a title only re-renders its own tab.
 */
export function TabStrip({ onPick, onNew }: { onPick: (id: number) => void; onNew: () => void }) {
  const ids = useBrowserTabs(useShallow((s) => s.tabs.map((x) => x.id)));
  const activeId = useBrowserTabs((s) => s.activeId);
  return (
    <>
      <nav className={styles.tabs} aria-label={tBrowser.toolbar.tabs} data-testid="tab-strip">
        {ids.map((id) => (
          <TabItem key={id} id={id} active={id === activeId} onPick={onPick} />
        ))}
      </nav>
      <IconButton label={tBrowser.toolbar.newTab} onClick={onNew}>
        <Icon name="plus" />
      </IconButton>
    </>
  );
}
