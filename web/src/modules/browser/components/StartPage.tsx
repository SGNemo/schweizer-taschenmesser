import { useLiveQuery } from 'dexie-react-hooks';
import type { ReactNode } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Stored } from '@/core/db/types';
import { Button, Icon, TextField } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { distinctByUrl, HISTORY_PANEL_ROWS, newestVisits, RECENT_ADDRESSES } from '../lib/history';
import { usePreviews } from '../lib/previews';
import { reopenTarget, type ReopenTarget } from '../lib/reopen';
import { displayUrl } from '../lib/urlPolicy';
import type { Bookmark } from '../schema';
import { useBrowserTabs } from '../tabsStore';
import styles from '../routes/BrowserPage.module.css';
import { SiteTile } from './SiteTile';
import { tBrowser } from '@/strings.browser';

/** Bookmark tiles on the start view; more are one click away ("Alle anzeigen"). */
const START_BOOKMARKS = 12;

/**
 * "Tab neu öffnen" on the start view (desktop only): the tab closed last in this session, else – only
 * while no page is open in any tab, which is the state after a restart – the last page of the history
 * (and only while the history is on). Not in a private tab: it would load a normal page there.
 */
function useReopen(
  enabled: boolean,
  inPrivateTab: boolean,
  historyOn: boolean,
  lastVisit: ReopenTarget | undefined,
) {
  const lastClosed = useBrowserTabs((s) => (enabled ? s.lastClosed : null));
  const anyOpen = useBrowserTabs((s) => enabled && s.tabs.some((x) => x.opened));
  const openUrls = useBrowserTabs(
    useShallow((s) =>
      enabled ? s.tabs.filter((x) => x.opened && !x.isPrivate).map((x) => x.url) : [],
    ),
  );
  if (!enabled) return null;
  return reopenTarget({ lastClosed, inPrivateTab, anyOpen, openUrls, historyOn, lastVisit });
}

/**
 * The start view of the browser, on the desktop (a tab without a page) and on Android (the whole page):
 * a hero with the address/search field, "Tab neu öffnen", bookmark tiles and the last pages visited as
 * tiles, and a quiet foot. Reads the history only while it is shown (never while a page is open).
 */
export function StartPage({
  input,
  onInput,
  onSubmit,
  inPrivateTab = false,
  historyOn,
  marks,
  onOpen,
  onShowAllBookmarks,
  reopen: reopenOn = false,
  previews: previewsOn = false,
  heroEnd,
  afterHero,
  foot,
}: {
  /** The text of the address field (the same draft as the toolbar's field). */
  input: string;
  onInput: (text: string) => void;
  onSubmit: () => void;
  inPrivateTab?: boolean;
  historyOn: boolean;
  marks: Stored<Bookmark>[] | undefined;
  onOpen: (url: string) => void;
  /** "Alle anzeigen" after the bookmark tiles (the panel's bookmarks on the desktop, the manage list on Android). */
  onShowAllBookmarks: () => void;
  /** Offer "Tab neu öffnen" (desktop tabs only). */
  reopen?: boolean;
  /** Show (and fetch) preview pictures on the tiles: the setting is on and this is no private tab. */
  previews?: boolean;
  /** At the end of the hero row (desktop without tabs: "⋯", as there is no tab row then). */
  heroEnd?: ReactNode;
  /** A line right under the hero (Android: the address opened last, with its bookmark button). */
  afterHero?: ReactNode;
  /** The quiet foot of the view. */
  foot?: ReactNode;
}) {
  const visits = useLiveQuery(() => newestVisits(HISTORY_PANEL_ROWS), []);
  // The last pages visited, each address once (history is empty when it is switched off).
  const recent = distinctByUrl(visits ?? [], RECENT_ADDRESSES);
  const reopen = useReopen(reopenOn, inPrivateTab, historyOn, recent[0]);
  // The offer names its page: the tiles below do not repeat it.
  const recentTiles = reopen ? recent.filter((v) => v.url !== reopen.url) : recent;
  const shownMarks = (marks ?? []).slice(0, START_BOOKMARKS);
  // Pictures only for the tiles on screen; with the setting off nothing is read or fetched.
  const images = usePreviews(
    [...shownMarks.map((m) => m.url), ...recentTiles.map((v) => v.url)],
    previewsOn,
  );

  return (
    <div className={styles.start}>
      <div className={styles.hero}>
        {/* Mark and heading on one line: the hero stays short, the tiles start high. */}
        <div className={styles.heroHead}>
          <span className={styles.heroMark}>
            <SignatureMark id="addressBar" size={32} />
          </span>
          <h2 className={styles.heroTitle}>{tBrowser.start.title}</h2>
        </div>
        <form
          className={styles.heroForm}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          <div className={styles.heroField}>
            <span className={styles.heroIcon} aria-hidden="true">
              <Icon name="search" />
            </span>
            <TextField
              label={tBrowser.toolbar.address}
              labelHidden
              value={input}
              onChange={(e) => onInput(e.target.value)}
              placeholder={tBrowser.toolbar.address}
              autoComplete="off"
              spellCheck={false}
              data-autofocus
            />
          </div>
          {/* One button: the word on wide screens; on a phone only the arrow (the word stays its name), so the
              field keeps room for its whole placeholder. */}
          <Button type="submit" className={styles.heroGo}>
            <span className={styles.heroGoIcon} aria-hidden="true">
              <Icon name="arrowRight" />
            </span>
            <span className={styles.heroGoText}>{tBrowser.toolbar.go}</span>
          </Button>
        </form>
        {heroEnd ? <div className={styles.heroEnd}>{heroEnd}</div> : null}
        {inPrivateTab ? <p className={styles.heroPrivate}>{tBrowser.start.private}</p> : null}
        {afterHero}
      </div>

      <section className={styles.section} aria-labelledby="browser-start-marks">
        <div className={styles.sectionHead}>
          <h3 id="browser-start-marks">{tBrowser.start.bookmarks}</h3>
          {marks && marks.length > START_BOOKMARKS ? (
            <Button variant="ghost" size="sm" onClick={onShowAllBookmarks}>
              {tBrowser.start.showAll}
            </Button>
          ) : null}
        </div>
        {marks && marks.length === 0 ? <p className={styles.muted}>{tBrowser.start.none}</p> : null}
        {shownMarks.length > 0 ? (
          <ul className={styles.tiles} aria-label={tBrowser.start.bookmarks}>
            {shownMarks.map((m) => (
              <li key={m.id}>
                <SiteTile
                  title={m.title}
                  url={m.url}
                  image={images[m.url]}
                  onOpen={() => onOpen(m.url)}
                />
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {recentTiles.length > 0 || reopen ? (
        <section className={styles.section} aria-labelledby="browser-start-recent">
          <div className={styles.sectionHead}>
            <h3 id="browser-start-recent">{tBrowser.start.recent}</h3>
            {/* Tabs live in memory only: after a restart, or after closing the last tab, the page that was open is
                one click away (never a private tab; with the history off only the tab closed in this session).
                It heads the recent pages it belongs to, so the hero stays one short row. */}
            {reopen ? (
              <div className={styles.reopen} data-testid="browser-reopen">
                <span className={styles.reopenHint}>
                  {tBrowser.start.reopenHint(reopen.title || displayUrl(reopen.url))}
                </span>
                <Button
                  size="sm"
                  onClick={() => {
                    useBrowserTabs.getState().forgetClosed();
                    onOpen(reopen.url);
                  }}
                >
                  {tBrowser.start.reopen}
                </Button>
              </div>
            ) : null}
          </div>
          <ul className={styles.tiles} aria-label={tBrowser.start.recent}>
            {recentTiles.map((v) => (
              <li key={v.url}>
                <SiteTile
                  title={v.title || displayUrl(v.url)}
                  url={v.url}
                  image={images[v.url]}
                  onOpen={() => onOpen(v.url)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {foot ? <div className={styles.foot}>{foot}</div> : null}
    </div>
  );
}
