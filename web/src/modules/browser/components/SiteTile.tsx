import { monogram } from '../lib/monogram';
import styles from '../routes/BrowserPage.module.css';

/**
 * One site on the start view: a 48 px icon slot (the site's icon once one is known, else its monogram),
 * the title on up to two lines and an optional quiet second line (the host). A button whose name is
 * the full title.
 */
export function SiteTile({
  title,
  url,
  sub,
  icon,
  onOpen,
}: {
  title: string;
  url: string;
  /** A quiet second line under the title (the host of a visited page). */
  sub?: string;
  /** Image source of the site's icon; without one the monogram stands in. */
  icon?: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className={styles.tile} title={title} onClick={onOpen}>
      <span className={styles.tileMark} aria-hidden="true">
        {icon ? <img src={icon} alt="" className={styles.tileIcon} /> : monogram(url, title)}
      </span>
      <span className={styles.tileLabel}>{title}</span>
      {sub ? <span className={styles.tileSub}>{sub}</span> : null}
    </button>
  );
}
