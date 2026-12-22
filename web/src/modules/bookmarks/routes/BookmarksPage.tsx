import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useMemo, useState, type CSSProperties } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { getPlatform } from '@/core/platform';
import { useAdvanced } from '@/core/settings/comfort';
import { useSettings } from '@/core/settings/settings';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { tAdvanced } from '@/strings.advanced';
import {
  Button,
  EmptyState,
  GroupedList,
  Icon,
  ItemList,
  ItemRow,
  LeadPlate,
  PageAction,
  PageHeader,
  RowMenu,
  Tabs,
  TextField,
  useOpenParam,
  type RowMenuItem,
  SectionTitle,
} from '@/ui';
import { usePlanMarks } from '@/core/entitylinks/PlanMark';
import { BookmarkCard } from '../components/BookmarkCard';
import { useDeviceTargets } from '@/core/exchange/send';
import { BookmarkRow, bookmarkMenu } from '../components/BookmarkRow';
import { LetGoLine, ThinkRow } from '../components/ThinkRow';
import { ItemEditor, type ItemTarget } from '../components/ItemEditor';
import {
  filterItems,
  groupItems,
  groupLinks,
  GROUPINGS,
  isWeekendNear,
  lastLetGo,
  linkOf,
  normalizeUrl,
  pickNext,
  tagCounts,
  thinkGroup,
  type Filter,
  type Grouping,
} from '../logic';
import { itemRepo } from '../repo';
import {
  type BookmarksSettings,
  settings as moduleSettings,
  settingsSchema,
  SORTS,
  type SortMode,
} from '../settings';
import { KINDS } from '../schema';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { useStartDataItems } from '@/core/importer/StartDataMenu';
import styles from './bookmarks.module.css';
import { Shelf } from './Shelf';
import { tBookmarks } from '@/strings.bookmarks';

/** The Web Share Target sends `title`, `text` and `url`; some apps put the link into `text`. */
function sharedDraft(params: URLSearchParams): {
  draft: true;
  title?: string;
  url?: string;
  shared: boolean;
} {
  const text = params.get('text') ?? '';
  const url = params.get('url') || text.match(/https?:\/\/\S+/)?.[0];
  const title = params.get('title') || text.replace(/https?:\/\/\S+/, '').trim();
  return {
    draft: true,
    title: title || undefined,
    url: url && normalizeUrl(url) ? url : undefined,
    // Only the share page (`/share`) sets `shared=1`; quick add and the full form open a plain draft.
    shared: params.get('shared') === '1',
  };
}

/** The words of a title that start with a letter: „Karte der Region (2)“ → „Karte der Region“ (the plate's initials). */
const plateName = (title: string): string =>
  title
    .split(/\s+/)
    .filter((w) => /^\p{L}/u.test(w))
    .join(' ') || title;

const useModuleStatesOn = (id: string): boolean => useModuleStates()?.[id] === true;

export default function BookmarksPage() {
  // the „⋯“ menus offer „An dein Handy senden“ once a device may take it (device exchange, package 3)
  useDeviceTargets((s) => s.targets);
  const items = useLiveQuery(() => itemRepo.active().toArray(), []);
  const [stored, setPrefs] = useSettings(
    'module.bookmarks',
    settingsSchema,
    moduleSettings.defaults as never,
  );
  const prefs = stored ?? (moduleSettings.defaults as BookmarksSettings);
  const pinboard = prefs.view === 'cards';
  // M1: the pinboard stands in shelves by kind or collection, never by date: "Zuletzt hinzugefügt" is the list's.
  const grouping: Grouping = pinboard && prefs.groupBy === 'recent' ? 'kind' : prefs.groupBy;
  const navigate = useNavigate();
  const read = (i: { id: string }) => void navigate(`/bookmarks/read/${i.id}`);
  const [filter, setFilter] = useState<Filter>({ view: 'open', kind: 'all', query: '' });
  const [menuOpen, setMenuOpen] = useState(false);
  const [advanced, setAdvanced] = useAdvanced('bookmarks');
  const tx = tAdvanced.use();
  const [target, setTarget] = useState<ItemTarget>(null);
  useOpenParam((id) => itemRepo.get(id), setTarget);
  const [params, setParams] = useSearchParams();

  // `?new=1` (Quick-Add) or shared content (Web Share Target: title/text/url) opens the create dialog.
  const incoming = ['new', 'title', 'text', 'url'].some((k) => params.get(k));
  const openTarget = target ?? (incoming ? sharedDraft(params) : null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  const closeEditor = () => {
    setTarget(null);
    if (incoming) setParams({}, { replace: true });
    backToPlan();
  };

  const linksView = params.get('view') === 'links';
  const shown = useMemo(
    () => filterItems(items ?? [], filter, prefs.sort),
    [items, filter, prefs.sort],
  );
  // The plan mark of every row, read at once from the planner (`inPlan` is its fallback: M3 until the planner has a row).
  const markThings = useMemo(
    () =>
      shown
        .filter((i) => i.kind !== 'link')
        .map((i) => ({ id: i.id, done: i.done, fallback: i.inPlan === true })),
    [shown],
  );
  const marks = usePlanMarks('bookmarks', markThings);
  const tags = useMemo(() => tagCounts(items ?? []), [items]);
  const planner = useModuleStatesOn('planner');
  // M1: the head counts what to pick next ("3 fürs Wochenende", the widget's three), never what waits ("31 offen");
  // its line names their kinds (short: the head's context line stays whole, head-height.seed.spec).
  const next = useMemo(() => pickNext(items ?? [], 3, planner), [items, planner]);
  // "Lesezeichen": links as tiles, the first tag is the group (the former "Apps & Links").
  const links = useMemo(
    () =>
      groupLinks(
        filterItems(
          (items ?? []).filter((i) => i.kind === 'link'),
          { view: 'all', kind: 'all', query: filter.query },
        ),
      ),
    [items, filter.query],
  );
  // Bedenkzeit (finance & saving package 2): open things to buy with a Bedenkzeit, as their own group above the others.
  const thinking = useMemo(() => thinkGroup(shown), [shown]);
  const kept = useMemo(
    () => (prefs.letGoLine ? lastLetGo(items ?? [], today()) : undefined),
    [items, prefs.letGoLine],
  );
  // After "Doch nicht" focus goes to the next row's title, else to the group head (A11Y §5).
  const focusAfterLetGo = (id: string) => {
    const at = thinking.findIndex((i) => i.id === id);
    const next = thinking[at + 1] ?? thinking[at - 1];
    setTimeout(() => {
      const row = next
        ? document.querySelector<HTMLElement>(`[data-row-key="${next.id}"] [data-row]`)
        : null;
      (
        row ?? document.querySelector<HTMLElement>('[data-testid="bookmarks-think"] button')
      )?.focus();
    }, 0);
  };
  const thinkGroupEntry = useMemo(
    () =>
      thinking.length > 0
        ? [
            {
              id: 'think',
              label: tBookmarks.think.group,
              count: thinking.length,
              children: (
                <div data-testid="bookmarks-think">
                  <ItemList>
                    {thinking.map((i) => (
                      <ThinkRow
                        key={i.id}
                        item={i}
                        onEdit={setTarget}
                        onLetGo={focusAfterLetGo}
                        menu={bookmarkMenu(i, {
                          edit: setTarget,
                          filterTag,
                          preview: false,
                          plan: planner,
                        })}
                      />
                    ))}
                  </ItemList>
                  {kept ? <LetGoLine item={kept} /> : null}
                </div>
              ),
            },
          ]
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filterTag` and `focusAfterLetGo` only use state setters and `thinking`
    [thinking, kept, planner],
  );
  const groups = useMemo(
    () =>
      groupItems(
        shown.filter((i) => !thinking.includes(i)),
        grouping,
        today(),
        prefs.sort,
      ).map((g) => {
        const label =
          grouping === 'recent'
            ? tBookmarks.recent[g.id as keyof typeof tBookmarks.recent]
            : grouping === 'kind'
              ? tBookmarks.kinds[g.id]!
              : g.tag || tBookmarks.noGroup;
        return {
          id: g.id,
          label,
          count: g.items.length,
          children: pinboard ? (
            // A shelf: one row of cards to scroll sideways, like "Zuletzt gespielt" (M1), with a visible edge (QA 8 M10).
            <Shelf label={label}>
              {g.items.map((i) => (
                <li key={i.id} className={styles.shelfItem}>
                  <BookmarkCard
                    item={i}
                    mark={marks?.get(i.id)}
                    kindInHeading={grouping === 'kind'}
                    onEdit={setTarget}
                    onFilterTag={filterTag}
                    onRead={read}
                  />
                </li>
              ))}
            </Shelf>
          ) : (
            // A group off the screen is not laid out or painted (Z16, like the Listen blocks).
            <div
              className={styles.groupBlock}
              style={{ '--block-rows': g.items.length } as CSSProperties}
            >
              <ItemList>
                {g.items.map((i) => (
                  <BookmarkRow
                    key={i.id}
                    item={i}
                    mark={marks?.get(i.id)}
                    onEdit={setTarget}
                    onFilterTag={filterTag}
                    onRead={read}
                  />
                ))}
              </ItemList>
            </div>
          ),
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `filterTag` and `read` only use a state setter and `navigate`; a language switch remounts the app
    [shown, thinking, grouping, pinboard, prefs.sort, marks],
  );
  const sameTag = (a?: string, b?: string) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
  function filterTag(tag: string) {
    setFilter((f) => ({ ...f, tag: sameTag(f.tag, tag) ? undefined : tag }));
  }
  const setView = (view: 'list' | 'links') => {
    const next = new URLSearchParams(params);
    if (view === 'links') next.set('view', 'links');
    else next.delete('view');
    setParams(next, { replace: true });
  };

  const listMenu: RowMenuItem[] = [
    ...(['list', 'cards'] as const).map((v) => ({
      id: `layout-${v}`,
      group: tBookmarks.tabsLabel,
      label: v === 'list' ? t.bookmarks.viewList : t.bookmarks.viewCards,
      checked: prefs.view === v,
      onSelect: () => void setPrefs({ view: v }),
    })),
    ...(['open', 'done', 'all'] as const).map((v) => ({
      id: `view-${v}`,
      group: tBookmarks.view,
      label: tBookmarks.views[v],
      checked: filter.view === v,
      onSelect: () => setFilter({ ...filter, view: v }),
    })),
    ...(['all', ...KINDS] as const).map((k) => ({
      id: `kind-${k}`,
      group: tBookmarks.kind,
      label: k === 'all' ? tBookmarks.allKinds : tBookmarks.kinds[k]!,
      checked: filter.kind === k,
      onSelect: () => setFilter({ ...filter, kind: k }),
    })),
    ...tags.map(([tag, n]) => ({
      id: `tag-${tag}`,
      group: tBookmarks.filterTags,
      label: `${tag} (${n})`,
      checked: sameTag(filter.tag, tag),
      onSelect: () => filterTag(tag),
    })),
    ...SORTS.map((m) => ({
      id: `sort-${m}`,
      group: tBookmarks.sortBy,
      label: t.bookmarks.sorts[m],
      checked: prefs.sort === m,
      onSelect: () => void setPrefs({ sort: m satisfies SortMode }),
    })),
    ...GROUPINGS.filter((g) => !pinboard || g !== 'recent').map((g) => ({
      id: `group-${g}`,
      group: tBookmarks.groupBy,
      label: t.bookmarks.groupings[g],
      checked: grouping === g,
      onSelect: () => void setPrefs({ groupBy: g }),
    })),
  ];
  const startItems = useStartDataItems('bookmarks');
  const pageMenu: RowMenuItem[] = [
    ...(linksView ? [] : listMenu),
    {
      id: 'advanced',
      group: tBookmarks.moreOptions,
      label: tx.switchLabel,
      checked: advanced,
      onSelect: () => setAdvanced(!advanced),
    },
    ...startItems.map((i) => ({ ...i, group: tBookmarks.moreOptions })),
  ];
  // Nothing saved yet: the empty state holds the one filled button, the head's action steps back.
  const isEmpty = !!items && (linksView ? links.length === 0 && !filter.query : items.length === 0);
  const activeFilters = [
    filter.view !== 'open' ? tBookmarks.views[filter.view] : '',
    filter.kind !== 'all' ? tBookmarks.kinds[filter.kind]! : '',
    filter.tag ? `#${filter.tag}` : '',
  ].filter(Boolean);

  return (
    <>
      {next.length > 0 ? (
        <HeroSlot area="figure">
          <HeroFigure
            label={tBookmarks.title}
            value={String(next.length)}
            unit={isWeekendNear(today()) ? tBookmarks.figureWeekend : tBookmarks.figureNext}
            detail={
              [...new Set(next.map((i) => tBookmarks.kinds[i.kind]))].join(' · ') || undefined
            }
            testId="bookmarks-open"
          />
        </HeroSlot>
      ) : null}
      <PageHeader
        title={tBookmarks.title}
        besideContent
        views={
          <Tabs
            label={tBookmarks.tabsLabel}
            value={linksView ? 'links' : 'list'}
            options={[
              { value: 'list', label: tBookmarks.tabList },
              { value: 'links', label: tBookmarks.tabLinks },
            ]}
            onChange={(id) => setView(id === 'links' ? 'links' : 'list')}
          />
        }
      >
        <PageAction
          short={linksView ? t.nav.plusThings.link : t.bookmarks.meta.quickAdd}
          variant={isEmpty ? 'secondary' : 'primary'}
          onClick={() => setTarget(linksView ? { draft: true, kind: 'link' } : { draft: true })}
        >
          <Icon name="plus" size={18} />
          {linksView ? tBookmarks.addLink : tBookmarks.add}
        </PageAction>
        <RowMenu
          label={tBookmarks.moreOptions}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          items={pageMenu}
        />
      </PageHeader>
      {/* The page's first row: on the phone the "⋯" menu lies beside it (`besideContent`). An empty page has nothing
          to search; its row is the menu alone. */}
      <div className={styles.search}>
        {isEmpty ? null : (
          <TextField
            label={tBookmarks.search}
            labelHidden
            placeholder={tBookmarks.search}
            type="search"
            data-list-search
            value={filter.query}
            onChange={(e) => setFilter({ ...filter, query: e.target.value })}
          />
        )}
      </div>
      {!linksView && activeFilters.length > 0 ? (
        <p className={styles.note} data-testid="bookmarks-filter">
          {tBookmarks.showing(activeFilters.join(' · '))}
          <Button
            variant="ghost"
            onClick={() => setFilter({ ...filter, view: 'open', kind: 'all', tag: undefined })}
          >
            {tBookmarks.showAll}
          </Button>
        </p>
      ) : null}

      {linksView ? (
        <>
          {items && links.length === 0 ? (
            <EmptyState
              title={tBookmarks.linksEmpty}
              testId="bookmarks-empty"
              motif={<SignatureMark id="pinboard" size={64} />}
            >
              {filter.query ? null : (
                <Button variant="primary" onClick={() => setTarget({ draft: true, kind: 'link' })}>
                  {tBookmarks.addLink}
                </Button>
              )}
            </EmptyState>
          ) : null}
          {links.map(([group, list]) => (
            <section
              key={group || '-'}
              className={styles.linkGroup}
              aria-label={group || tBookmarks.noGroup}
            >
              <SectionTitle>{group || tBookmarks.noGroup}</SectionTitle>
              <ItemList layout="grid" label={group || tBookmarks.noGroup}>
                {list.map((i) => {
                  const link = linkOf(i.url);
                  return (
                    // M1: a bookmark is a small icon tile – a plate with its initials and the name; the address is the title's.
                    <ItemRow
                      key={i.id}
                      title={i.title}
                      lead={<LeadPlate name={plateName(i.title)} />}
                      onOpen={
                        link ? () => void getPlatform().app.openUrl(link) : () => setTarget(i)
                      }
                      menu={bookmarkMenu(i, { edit: setTarget, read })}
                    />
                  );
                })}
              </ItemList>
            </section>
          ))}
        </>
      ) : null}
      {linksView ? null : items && shown.length === 0 ? (
        <EmptyState
          title={items.length === 0 ? tBookmarks.empty : tBookmarks.emptyFiltered}
          testId="bookmarks-empty"
          motif={<SignatureMark id="pinboard" size={64} />}
        >
          {items.length === 0 ? (
            <Button variant="primary" onClick={() => setTarget({ draft: true })}>
              {tBookmarks.emptyAction}
            </Button>
          ) : null}
        </EmptyState>
      ) : null}
      {/* The line stands under its group; with no Bedenkzeit left it stands alone – also when nothing is open any more
          (the last "Doch nicht" leaves an empty list). */}
      {!linksView && kept && thinking.length === 0 ? <LetGoLine item={kept} /> : null}
      {linksView || shown.length === 0 ? null : (
        <GroupedList
          listId={`bookmarks-${grouping}`}
          groups={[...thinkGroupEntry, ...groups]}
          label={tBookmarks.title}
        />
      )}

      <ItemEditor
        target={openTarget}
        onClose={closeEditor}
        onOpenExisting={(item) => {
          if (incoming) setParams({}, { replace: true });
          setTarget(item);
        }}
      />
    </>
  );
}
