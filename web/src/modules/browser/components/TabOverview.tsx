import { Button, Icon, IconButton } from '@/ui';
import { displayUrl, hostOf } from '../lib/urlPolicy';
import type { Tab } from '../tabsStore';
import { SiteMedia } from './SiteMedia';
import styles from './TabOverview.module.css';
import { tBrowser } from '@/strings.browser';

const label = (tab: Tab): string =>
  tab.title || (tab.opened ? displayUrl(tab.url) : tBrowser.toolbar.untitled);

/**
 * All open tabs as cards: title, site and the picture area shared with the start tiles (`SiteMedia`: a
 * monogram plate in the module hue, or the stored preview picture when the setting is on). One click
 * switches to the tab, the × closes it. Private tabs are marked in words and never get a picture.
 */
export function TabOverview({
  tabs,
  activeId,
  previews,
  onPick,
  onClose,
  onNew,
}: {
  tabs: Tab[];
  activeId: number | null;
  previews: Record<string, string>;
  onPick: (id: number) => void;
  onClose: (id: number) => void;
  onNew: () => void;
}) {
  return (
    <div className={styles.wrap}>
      <h2>{tBrowser.tabs.title}</h2>
      {tabs.length === 0 ? <p className={styles.muted}>{tBrowser.tabs.none}</p> : null}
      <ul className={styles.grid}>
        {tabs.map((x) => (
          <li
            key={x.id}
            className={`${styles.card} ${x.id === activeId ? styles.active : ''}`}
            data-testid="tab-card"
          >
            <button
              type="button"
              className={styles.pick}
              aria-current={x.id === activeId ? 'page' : undefined}
              onClick={() => onPick(x.id)}
            >
              <SiteMedia
                url={x.url}
                title={label(x)}
                image={previews[x.url]}
                isPrivate={x.isPrivate}
              />
              <span className={styles.title}>{label(x)}</span>
              <span className={styles.meta}>
                {[x.isPrivate ? tBrowser.tabs.private : undefined, hostOf(x.url)]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
            <span className={styles.close}>
              <IconButton label={tBrowser.tabs.close(label(x))} onClick={() => onClose(x.id)}>
                <Icon name="close" />
              </IconButton>
            </span>
          </li>
        ))}
      </ul>
      <div>
        <Button onClick={onNew}>
          <Icon name="plus" size={18} />
          {tBrowser.tabs.new}
        </Button>
      </div>
    </div>
  );
}
