import { useLiveQuery } from 'dexie-react-hooks';
import { getPlatform } from '@/core/platform';
import { TileGrid } from '@/ui';
import { linkOf } from '../logic';
import { loadLinks } from './data';
import styles from './LinksWidget.module.css';
import { tBookmarks } from '@/strings.bookmarks';

/** Lesezeichen as quick-launch tiles (one tap opens the address) and one context line: how many, in how many groups. */
export default function LinksWidget() {
  const data = useLiveQuery(loadLinks, []);
  const links = data?.links;
  return (
    <>
      <div className={styles.tiles}>
        <TileGrid
          loading={!links}
          empty={tBookmarks.linksWidgetEmpty}
          emptyAction={{ label: tBookmarks.addLink, to: '/bookmarks?view=links' }}
          entries={(links ?? []).map((l) => ({
            key: l.id,
            label: l.title,
            onOpen: () => {
              const url = linkOf(l.url);
              if (url) void getPlatform().app.openUrl(url);
            },
          }))}
        />
      </div>
      {links && links.length > 0 ? (
        <p className={styles.context}>{tBookmarks.linksContext(links.length, data.groups)}</p>
      ) : null}
    </>
  );
}
