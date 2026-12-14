import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button, Icon, IconButton, PageTitle } from '@/ui';
import { BookmarkList } from '../components/BookmarkList';
import { StartPage } from '../components/StartPage';
import { purgePreviewsWhenOff } from '../lib/previews';
import { engineTemplate } from '../lib/searchEngines';
import { resolveInput } from '../lib/omnibox';
import { displayUrl, hostOf, isWebUrl } from '../lib/urlPolicy';
import { bookmarkRepo, historyRepo } from '../repo';
import { settings, type BrowserPrefs } from '../settings';
import styles from './BrowserPage.module.css';
import { tBrowser } from '@/strings.browser';

/**
 * Browser on Android: the page itself opens in a Chrome Custom Tab (the system browser inside the
 * app, with its own cookies, tabs, find, zoom and settings). Nemo keeps what it can do without
 * touching the page: the start view with the address/search field, bookmarks and history (recorded
 * when an address is opened here; nothing flows back from the Custom Tab). "Lesezeichen verwalten"
 * shows the bookmarks as a list to delete from.
 */
export default function ExternalBrowser() {
  const tabs = getPlatform().customTabs;
  const [stored] = useSettings('module.browser', settings.schema, settings.defaults);
  const prefs = (stored ?? settings.defaults) as BrowserPrefs;
  const [text, setText] = useState('');
  const [last, setLast] = useState('');
  const [manage, setManage] = useState(false);
  const toast = useUiStore.getState().toast;

  const marks = useLiveQuery(() => bookmarkRepo.active().toArray(), []);
  const template = engineTemplate(prefs.engine, prefs.customUrl);
  const marked = marks?.find((m) => m.url === last);
  // Setting off: pictures left from before are purged (one cheap look, deferred, once per open).
  const previewsOff = stored !== undefined && !prefs.tabPreview;
  useEffect(() => (previewsOff ? purgePreviewsWhenOff() : undefined), [previewsOff]);

  async function open(input: string) {
    const res = resolveInput(input, template);
    if (!res) return;
    setLast(res.url);
    setText('');
    if (prefs.history) await historyRepo.create({ title: '', url: res.url });
    try {
      await tabs.open(res.url);
    } catch {
      // No Custom Tabs on this device: the default browser does the same job.
      try {
        await getPlatform().app.openUrl(res.url);
      } catch {
        toast(tBrowser.external.failed);
      }
    }
  }

  async function toggleBookmark() {
    if (!isWebUrl(last)) return;
    if (marked) {
      await deleteWithUndo(() => bookmarkRepo.remove(marked.id), tBrowser.bookmarks.removed);
    } else {
      await bookmarkRepo.create({ title: displayUrl(last), url: last });
      toast(tBrowser.bookmarks.added);
    }
  }

  if (manage)
    return (
      <div className={styles.root}>
        <PageTitle title={t.browser.meta.name} />
        <div className={styles.manage}>
          <div className={styles.sectionHead}>
            <h2 className={styles.manageTitle}>{tBrowser.external.manage}</h2>
            <Button onClick={() => setManage(false)}>{tBrowser.external.manageDone}</Button>
          </div>
          <BookmarkList
            marks={marks}
            empty={tBrowser.external.noBookmarks}
            onOpen={(url) => void open(url)}
          />
        </div>
      </div>
    );

  return (
    <div className={styles.root}>
      <PageTitle title={t.browser.meta.name} />
      <StartPage
        input={text}
        onInput={setText}
        onSubmit={() => void open(text)}
        historyOn={prefs.history}
        marks={marks}
        onOpen={(url) => void open(url)}
        onShowAllBookmarks={() => setManage(true)}
        previews={prefs.tabPreview}
        afterHero={
          isWebUrl(last) ? (
            <p className={styles.lastOpened}>
              <span>{tBrowser.external.lastOpened(displayUrl(last))}</span>
              {/* The star toggles the bookmark of that address; its name says which site and what a tap does. */}
              <IconButton
                label={
                  marked
                    ? tBrowser.external.bookmarkRemove(hostOf(last) || displayUrl(last))
                    : tBrowser.external.bookmarkAdd(hostOf(last) || displayUrl(last))
                }
                aria-pressed={!!marked}
                className={`${styles.lastStar} ${marked ? styles.lastStarOn : ''}`}
                onClick={() => void toggleBookmark()}
              >
                <Icon name="star" />
              </IconButton>
            </p>
          ) : null
        }
        foot={
          <>
            {marks && marks.length > 0 ? (
              <Button variant="ghost" onClick={() => setManage(true)}>
                {tBrowser.external.manage}
              </Button>
            ) : null}
            <p className={styles.footHint}>{tBrowser.external.hint}</p>
          </>
        }
      />
    </div>
  );
}
