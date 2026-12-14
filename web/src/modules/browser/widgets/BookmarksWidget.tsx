import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { t } from '@/strings';
import { TileGrid } from '@/ui';
import styles from './BookmarksWidget.module.css';
import { loadBookmarkTiles } from './data';

/** Saved pages as quick-launch tiles (a tap opens the page in the Nemo browser) and one context line. */
export default function BookmarksWidget() {
  const navigate = useNavigate();
  const data = useLiveQuery(() => loadBookmarkTiles(8), []);
  const marks = data?.marks;
  return (
    <>
      <TileGrid
        loading={!marks}
        empty={t.browser.meta.widgetEmpty}
        emptyAction={{ label: t.browser.meta.widgetAction, to: '/browser' }}
        entries={(marks ?? []).map((m) => ({
          key: m.id,
          label: m.title,
          onOpen: () => void navigate(`/browser?url=${encodeURIComponent(m.url)}`),
        }))}
      />
      {data && data.total > 0 ? (
        <p className={styles.context}>{t.browser.meta.widgetContext(data.total)}</p>
      ) : null}
    </>
  );
}
