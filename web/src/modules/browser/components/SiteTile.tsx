import { hostOf } from '../lib/urlPolicy';
import styles from '../routes/BrowserPage.module.css';
import { SiteMedia } from './SiteMedia';

/**
 * One site on the start view: the picture area (preview picture or monogram plate, as on the tab
 * cards), the title on up to two lines and the host as a quiet line. The whole tile is one button
 * whose name is the title and the host.
 */
export function SiteTile({
  title,
  url,
  image,
  onOpen,
}: {
  title: string;
  url: string;
  /** Data URL of the stored preview picture; without one the monogram stands in. */
  image?: string;
  onOpen: () => void;
}) {
  const host = hostOf(url) || '';
  return (
    <button type="button" className={styles.tile} onClick={onOpen}>
      <SiteMedia url={url} title={title} image={image} />
      <span className={styles.tileLabel}>{title}</span>
      {host && host !== title ? (
        <span className={styles.tileSub}>
          <span className="sr-only">, </span>
          {host}
        </span>
      ) : null}
    </button>
  );
}
