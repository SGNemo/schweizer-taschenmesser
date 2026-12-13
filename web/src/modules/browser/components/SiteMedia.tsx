import { monogram } from '../lib/monogram';
import styles from './SiteMedia.module.css';

/**
 * The picture area of a site (start tile, tab card): the stored preview picture, else the site's
 * monogram on a plate in the module hue (`--module-color`, set by the page container). Decorative:
 * the tile or card names the site in words.
 */
export function SiteMedia({
  url,
  title,
  image,
  isPrivate = false,
}: {
  url: string;
  title: string;
  /** Data URL of the stored preview picture, when the setting is on and one is known. */
  image?: string;
  /** A private tab: never a picture, the half circle instead of a letter. */
  isPrivate?: boolean;
}) {
  return (
    <span className={`${styles.media} ${isPrivate ? styles.mediaPlain : ''}`} aria-hidden="true">
      {!isPrivate && image ? (
        <img src={image} alt="" className={styles.image} loading="lazy" decoding="async" />
      ) : (
        <span className={styles.monogram}>{isPrivate ? '◐' : monogram(url, title)}</span>
      )}
    </span>
  );
}
