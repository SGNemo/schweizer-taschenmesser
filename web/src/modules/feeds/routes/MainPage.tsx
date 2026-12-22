import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';
import { useLang } from '@/core/i18n/lang';
import { useNavigate, useSearchParams } from 'react-router';
import { collator } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { today } from '@/core/time/now';
import { buildOpml } from '@/importers/opml/parse';
import { useUiStore } from '@/stores/ui';
import { useSettings } from '@/core/settings/settings';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import {
  Button,
  Dialog,
  EmptyState,
  Form,
  GroupedList,
  Icon,
  ItemList,
  PageAction,
  PageHeader,
  TextField,
  useOpenParam,
  SectionTitle,
} from '@/ui';
import { formatNumber } from '@/core/i18n/format';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { catalogLang, suggestions, type CatalogEntry } from '../catalog';
import type { Stored } from '@/core/db/types';
import type { FeedPreview } from '../discover';
import { fetchHeadlines, forgetHeadlines } from '../headlines';
import { feedKey, groupFeeds, hostOf, normalizeFeedUrl } from '../logic';
import { feedRepo } from '../repo';
import type { Feed } from '../schema';
import { settings, type FeedsSettings } from '../settings';
import { AddDialog } from './AddDialog';
import { CatalogRow } from './CatalogRow';
import { FeedTile, groupHue } from './FeedTile';
import { FeedView } from './FeedView';
import tileStyles from './FeedTile.module.css';
import styles from './feeds.module.css';
import { tFeeds } from '@/strings.feeds';

interface Draft {
  id?: string;
  title: string;
  url: string;
  category: string;
}

const EMPTY: Draft = { title: '', url: '', category: '' };

export default function MainPage() {
  const feeds = useLiveQuery(() => feedRepo.active().toArray(), []);
  const [edited, setDraft] = useState<Draft | null>(null);
  const [finding, setFinding] = useState(false);
  const [closed, setClosed] = useState(false);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const toast = useUiStore((st) => st.toast);
  const [prefs] = useSettings('module.feeds', settings.schema, settings.defaults);
  const lang = catalogLang(useLang());
  const navigate = useNavigate();
  const tidy = useUiStore((st) => st.pictures === 'tidy');

  // `?new=1` (quick add, widget) and `?add=<address>` (share sheet) open the add dialog.
  const shared = params.get('add') ?? '';
  const wantsAdd = (params.get('new') !== null || shared !== '') && !closed;
  const addOpen = finding || (wantsAdd && edited === null);
  const draft = edited;
  useOpenParam(
    (id) => feedRepo.get(id),
    (feed) => setDraft({ id: feed.id, title: feed.title, url: feed.url, category: feed.category }),
  );

  const grouped = ((prefs ?? settings.defaults) as FeedsSettings).grouped;
  const groups = groupFeeds(
    (feeds ?? []).map((f) => (grouped ? f : { ...f, category: '' })),
    collator(),
  );
  const categories = [...new Set((feeds ?? []).map((f) => f.category).filter(Boolean))];
  // The tiles get the stored feed, not the ungrouped copy: its group names its kind and goes into the edit form.
  const byId = new Map((feeds ?? []).map((f) => [f.id, f]));
  const groupLabel = (category: string) =>
    category || (grouped ? tFeeds.ungrouped : tFeeds.allFeeds);
  const isEmpty = !!feeds && feeds.length === 0;
  const subscribed = new Set((feeds ?? []).map((f) => feedKey(f.url)));

  // The open feed lives in the address (`?feed=<id>`), so the phone's back gesture closes it. Only a click fetches:
  // a reload or a link with `?feed=` shows the feed with its last fetch (none after a reload) and „Aktualisieren“.
  const openId = params.get('feed');
  const open = openId ? byId.get(openId) : undefined;
  const pushedOpen = useRef(false);
  const returnTo = useRef<string | null>(null);
  const refresh = (feed: Stored<Feed>) =>
    void fetchHeadlines(feed.id, feed.url, { pictures: !tidy });
  function openFeed(feed: Stored<Feed>) {
    refresh(feed);
    returnTo.current = feed.id;
    pushedOpen.current = true;
    setParams((p) => {
      const next = new URLSearchParams(p);
      next.set('feed', feed.id);
      return next;
    });
  }
  function closeFeed() {
    if (pushedOpen.current) {
      pushedOpen.current = false;
      void navigate(-1);
      return;
    }
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        next.delete('feed');
        return next;
      },
      { replace: true },
    );
  }
  // Back on the tiles, the focus returns to the tile that opened the feed.
  useEffect(() => {
    if (openId || !returnTo.current) return;
    const id = returnTo.current;
    returnTo.current = null;
    document
      .querySelector<HTMLElement>(`[data-feed-id="${CSS.escape(id)}"] [data-feed-open]`)
      ?.focus();
  }, [openId]);

  /** One tap in the catalogue: subscribed under the group's name, nothing else to fill in. */
  const adding = useRef(new Set<string>());
  // Once the live list shows a feed, its key is no longer "on its way" (removing it later must not block a new add).
  useEffect(() => {
    for (const key of adding.current) if (subscribed.has(key)) adding.current.delete(key);
  });
  async function addEntry(entry: CatalogEntry) {
    const key = feedKey(entry.url);
    // A double tap lands before the live list knows the first one: keys on their way count too.
    if (subscribed.has(key) || adding.current.has(key)) return;
    adding.current.add(key);
    try {
      await feedRepo.create({
        title: entry.title,
        url: entry.url,
        category: tFeeds.catalog.categories[entry.category],
        siteUrl: entry.site,
      });
      toast(tFeeds.catalog.addedToast(entry.title));
    } catch (e) {
      // Kept on success: the live list may not know the new feed yet.
      adding.current.delete(key);
      throw e;
    }
  }

  /** "Abonnieren" under a preview: the feed's own name, no group yet (it can be set in the list). */
  async function addPreview(feed: FeedPreview, siteUrl?: string) {
    const key = feedKey(feed.url);
    if (subscribed.has(key) || adding.current.has(key)) return;
    adding.current.add(key);
    const title = feed.title || hostOf(feed.url);
    const site = siteUrl && feedKey(siteUrl) !== key ? siteUrl : undefined;
    try {
      await feedRepo.create({
        title,
        url: feed.url,
        category: '',
        ...(site ? { siteUrl: site } : {}),
      });
      toast(tFeeds.catalog.addedToast(title));
    } catch (e) {
      adding.current.delete(key);
      throw e;
    }
  }

  async function save() {
    if (!draft) return;
    const url = normalizeFeedUrl(draft.url);
    if (!url) return setError(tFeeds.errors.url);
    const others = (feeds ?? []).filter((f) => f.id !== draft.id);
    if (others.some((f) => feedKey(f.url) === feedKey(url)))
      return setError(tFeeds.errors.duplicate);
    const data = {
      title: draft.title.trim() || hostOf(url),
      url,
      category: draft.category.trim(),
    };
    if (draft.id) await feedRepo.update(draft.id, data);
    else await feedRepo.create(data);
    close();
  }

  async function exportOpml() {
    const data = buildOpml(feeds ?? [], tFeeds.opmlTitle);
    const fileName = `nemo-feeds-${today()}.opml`;
    if ((await getPlatform().saveFile({ fileName, data, mime: 'text/x-opml' })) === 'saved')
      toast(tFeeds.exported);
  }

  function close() {
    setDraft(null);
    setFinding(false);
    setClosed(true);
    setError('');
    if (params.get('new') !== null || params.get('add') !== null) setParams({}, { replace: true });
  }

  /** From the add dialog to the form: the typed address with name and group still to fill in. */
  function toForm(url: string) {
    setFinding(false);
    setClosed(true);
    setDraft({ ...EMPTY, url });
  }

  return (
    <>
      <PageHeader
        title={tFeeds.title}
        // Grouped, the page starts with a group heading at the left: the phone's "⋯" lies beside it.
        besideContent={grouped && !open}
      >
        <PageAction
          short={t.nav.plusThings.feed}
          variant={isEmpty ? 'secondary' : 'primary'}
          onClick={() => setFinding(true)}
        >
          <Icon name="plus" size={18} />
          {tFeeds.add}
        </PageAction>
        {/* Import and export in the ⋯ menu: an empty page offers one verb (C23). */}
        <StartDataMenu
          moduleId="feeds"
          items={
            feeds && feeds.length > 0
              ? [{ id: 'export', label: tFeeds.exportOpml, onSelect: () => void exportOpml() }]
              : []
          }
        />
      </PageHeader>
      {feeds && feeds.length > 0 && !open ? (
        <HeroSlot area="figure">
          <HeroFigure
            label={tFeeds.title}
            value={formatNumber(feeds.length)}
            unit={tFeeds.widget.label}
            detail={tFeeds.groupsCount(categories.length) || undefined}
            testId="feeds-total"
          />
        </HeroSlot>
      ) : null}
      {feeds && feeds.length === 0 ? (
        <EmptyState
          title={tFeeds.empty}
          testId="feeds-empty"
          motif={<SignatureMark id="masthead" size={64} />}
        >
          <p>{tFeeds.emptyHint}</p>
          <Button variant="primary" onClick={() => setFinding(true)}>
            {tFeeds.add}
          </Button>
        </EmptyState>
      ) : null}
      {isEmpty ? (
        <section aria-labelledby="feeds-suggestions" data-testid="feeds-suggestions">
          <SectionTitle id="feeds-suggestions" className={styles.subhead}>
            {tFeeds.suggestions}
          </SectionTitle>
          <ItemList>
            {suggestions(lang, subscribed).map((entry) => (
              <CatalogRow
                key={entry.id}
                entry={entry}
                subscribed={subscribed}
                onAdd={(e) => void addEntry(e)}
              />
            ))}
          </ItemList>
        </section>
      ) : null}
      {open ? (
        <FeedView
          key={open.id}
          feed={open}
          hue={grouped ? groupHue(open.category) : undefined}
          onBack={closeFeed}
          onRefresh={() => refresh(open)}
          onEdit={() =>
            setDraft({ id: open.id, title: open.title, url: open.url, category: open.category })
          }
        />
      ) : groups.length > 0 ? (
        <GroupedList
          listId="feeds"
          label={tFeeds.listLabel}
          groups={groups.map((g) => ({
            id: g.category || '_none',
            label: groupLabel(g.category),
            count: g.feeds.length,
            children: (
              <ul className={tileStyles.grid} aria-label={groupLabel(g.category)}>
                {g.feeds.map((feed) => (
                  <FeedTile
                    key={feed.id}
                    feed={byId.get(feed.id) ?? feed}
                    // F1: the hue of the group named in the heading above; not grouped = the module's hue.
                    hue={grouped ? groupHue(g.category) : undefined}
                    onOpen={openFeed}
                    onEdit={(f) =>
                      setDraft({ id: f.id, title: f.title, url: f.url, category: f.category })
                    }
                    onRemove={(f) =>
                      void deleteWithUndo(() => feedRepo.remove(f.id)).then(() =>
                        forgetHeadlines(f.id),
                      )
                    }
                  />
                ))}
              </ul>
            ),
          }))}
        />
      ) : null}
      {addOpen ? (
        <AddDialog
          open
          initialQuery={shared}
          subscribed={subscribed}
          onAdd={(e) => void addEntry(e)}
          onSubscribe={(feed, site) => void addPreview(feed, site)}
          onAddress={toForm}
          onClose={close}
        />
      ) : null}
      <Dialog
        open={draft !== null}
        onClose={close}
        title={draft?.id ? tFeeds.edit : tFeeds.add}
        dirty={draft !== null && (draft.url !== '' || draft.title !== '')}
        footer={
          <>
            <Button onClick={close}>{t.actions.cancel}</Button>
            <Button variant="primary" type="submit" form="feed-form">
              {draft?.id ? t.actions.save : tFeeds.add}
            </Button>
          </>
        }
      >
        {draft ? (
          // QA 8 F1: `Form` takes no second submit while the first one saves (a double click made two feeds).
          <Form id="feed-form" onSubmit={save}>
            <TextField
              label={tFeeds.fields.url}
              hint={tFeeds.fields.urlHint}
              value={draft.url}
              required
              data-autofocus
              inputMode="url"
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              error={error || undefined}
            />
            <TextField
              label={tFeeds.fields.title}
              hint={tFeeds.fields.titleHint}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <TextField
              label={tFeeds.fields.category}
              value={draft.category}
              list="feed-categories"
              onChange={(e) => setDraft({ ...draft, category: e.target.value })}
            />
            <datalist id="feed-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Form>
        ) : null}
      </Dialog>
    </>
  );
}
