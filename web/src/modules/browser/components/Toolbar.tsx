import { getPlatform } from '@/core/platform';
import { Icon, IconButton, TextField } from '@/ui';
import { isWebUrl } from '../lib/urlPolicy';
import styles from '../routes/BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/**
 * Row 2 of the desktop browser, shown while the active tab holds a page: back/forward/reload, the address
 * field and the bookmark star. On the start view the hero field of the start page is the address field.
 */
export function Toolbar({
  tabId,
  opened,
  isPrivate,
  input,
  current,
  marked,
  onInput,
  onSubmit,
  onToggleBookmark,
}: {
  /** The active tab, null without one. */
  tabId: number | null;
  opened: boolean;
  isPrivate: boolean;
  input: string;
  /** The address of the page open in the active tab ('' without one). */
  current: string;
  marked: boolean;
  onInput: (text: string) => void;
  onSubmit: () => void;
  onToggleBookmark: () => void;
}) {
  const browser = getPlatform().browser;
  return (
    <form
      className={styles.bar}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <IconButton
        label={tBrowser.toolbar.back}
        disabled={!opened}
        onClick={() => tabId !== null && void browser.back(tabId)}
      >
        <Icon name="chevronLeft" />
      </IconButton>
      <IconButton
        label={tBrowser.toolbar.forward}
        disabled={!opened}
        onClick={() => tabId !== null && void browser.forward(tabId)}
      >
        <Icon name="chevronRight" />
      </IconButton>
      <IconButton
        label={tBrowser.toolbar.reload}
        disabled={!opened}
        onClick={() => tabId !== null && void browser.reload(tabId)}
      >
        <Icon name="sync" />
      </IconButton>
      <div className={styles.address}>
        <TextField
          label={tBrowser.toolbar.address}
          labelHidden
          value={input}
          onChange={(e) => onInput(e.target.value)}
          onFocus={(e) => e.target.select()}
          placeholder={tBrowser.toolbar.address}
        />
      </div>
      {isPrivate ? <span className={styles.private}>{tBrowser.toolbar.privateTab}</span> : null}
      <IconButton
        label={marked ? tBrowser.toolbar.removeBookmark : tBrowser.toolbar.addBookmark}
        disabled={!isWebUrl(current)}
        onClick={onToggleBookmark}
      >
        <Icon name="star" />
      </IconButton>
    </form>
  );
}
