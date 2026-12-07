import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/**
 * The thin line under the address row while the active tab loads. Selects `loading` itself, so the
 * page never re-renders for it; it lies on the lower edge of the chrome and takes no height.
 */
export function LoadingLine({ tabId }: { tabId: number | null }) {
  const loading = useBrowserTabs((s) => !!s.tabs.find((x) => x.id === tabId)?.loading);
  if (!loading) return null;
  return (
    <div
      className={styles.loading}
      role="progressbar"
      aria-label={tBrowser.toolbar.loading}
      data-testid="browser-loading"
    >
      <span className={styles.loadingBar} />
    </div>
  );
}
