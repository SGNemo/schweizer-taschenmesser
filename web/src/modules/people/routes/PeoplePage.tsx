import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useMemo, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { SignatureMark } from '@/ui/identity';
import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { compareText } from '@/core/i18n/format';
import { formatDay, today } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Badge,
  Button,
  DetailPanel,
  EmptyState,
  GroupedList,
  type GroupedListGroup,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  type MetaChip,
  MetaChips,
  PageAction,
  PageHeader,
  patternStyles,
  Progress,
  SplitView,
  Tabs,
  TextField,
  useAdvancedMenuItem,
  useOpenParam,
  useSplitView,
} from '@/ui';
import { NextBirthdayHead, PersonRing } from '../components/PersonRing';
import { GiftCard, GiftEditor, type GiftTarget } from '../components/GiftEditor';
import { monthKey, YearStrip } from '../components/YearStrip';
import { PersonEditor, type PersonTarget } from '../components/PersonEditor';
import {
  ageOn,
  budgetLeft,
  congratsLinks,
  daysUntil,
  nextBirthday,
  metaLine,
  openGiftsWithPerson,
  sortByNext,
  sortGifts,
  totals,
  whenLabel,
} from '../logic';
import { inboxSchema, removeIdea, SCOPE as INBOX_SCOPE } from '../inbox';
import { giftRepo, personRepo } from '../repo';
import { useSettings } from '@/core/settings/settings';
import type { Gift, Person } from '../schema';
import styles from './people.module.css';
import { tPeople } from '@/strings.people';

/** From this many people on, the tiles are grouped by month (QA 7 M6; P1 package: by the stage's months). */
const GROUP_FROM = 8;
/** "Diese Woche": today and the six days after it (the tile offers "Gratulieren" then). */
const WEEK_DAYS = 7;

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Opens the first way to congratulate (WhatsApp, with the number when it is known). */
function congratulate(person: Person) {
  const [first] = congratsLinks(person, tPeople.wish(person.name), tPeople.wishSubject);
  if (first) void getPlatform().app.openUrl(first.url);
}

export default function PeoplePage() {
  const people = useLiveQuery(() => personRepo.active().toArray(), []);
  const gifts = useLiveQuery(() => giftRepo.active().toArray(), []);
  const [params, setParams] = useSearchParams();
  // L6: opened from the plan, the back control returns to that day's room (once).
  const { back: backToPlan, toPlan } = useBackToPlan();
  // A search hit links here with ?open=<id>: show that person (or the person a gift belongs to).
  useOpenParam(
    async (id) => (await personRepo.get(id)) ?? (await giftRepo.get(id)),
    (r) => ({ person: 'personId' in r ? r.personId : r.id }),
  );
  const selected = params.get('person');
  const person = people?.find((p) => p.id === selected);
  if (selected && people && !person) {
    // The person is gone (deleted on another device): back to the list.
    setParams({}, { replace: true });
  }
  // Master–detail (layout `split`): on a wide page the person lies in the panel beside the list; below that width
  // the person is a page of its own, as before.
  const wide = useSplitView();
  // The view outlives the way into a person's page and back (the head keeps its tabs there too).
  const [view, setView] = useState<PeopleView>('people');
  const [closed, setClosed] = useState(false);
  // A person picked from outside (a search hit, a link) is shown: on a wide page the panel opens on the list of people.
  const [seen, setSeen] = useState(person?.id);
  if (seen !== person?.id) {
    setSeen(person?.id);
    if (person && wide) {
      setClosed(false);
      setView('people');
    }
  }
  return person && !wide ? (
    <PersonDetail
      person={person}
      gifts={(gifts ?? []).filter((g) => g.personId === person.id)}
      {...(toPlan ? { backLabel: t.actions.backToPlan } : {})}
      onBack={() => {
        setParams({});
        backToPlan();
      }}
      onView={(v) => {
        setView(v);
        setParams({});
      }}
    />
  ) : (
    <PeopleList
      people={people}
      gifts={gifts}
      wide={wide}
      view={view}
      setView={setView}
      closed={closed}
      setClosed={setClosed}
      selectedId={wide ? (person?.id ?? null) : null}
      onOpen={(id) => setParams({ person: id }, { replace: wide })}
      onClosePanel={() => {
        setParams({}, { replace: true });
        backToPlan();
      }}
    />
  );
}

type PeopleView = 'people' | 'gifts';

/** The two views of the page; a person's own page (below the split width) shows them too and leads back. */
function PeopleTabs({ value, onChange }: { value: PeopleView; onChange: (v: PeopleView) => void }) {
  return (
    <Tabs
      label={tPeople.viewLabel}
      value={value}
      options={[
        { value: 'people' as const, label: tPeople.viewPeople },
        { value: 'gifts' as const, label: tPeople.viewGifts },
      ]}
      onChange={onChange}
    />
  );
}

// comfort-custom-row: people are tiles (ring, name, two chips; P3) and gifts are cards with a step track, not one-line rows.

/**
 * The ways to reach a person: with a birthday they carry the wish, without one they just open the app. Without a
 * birthday and a number, WhatsApp would open with nobody and nothing: it is left out.
 */
function reachLinks(person: Person) {
  const b = !!person.birthday;
  const links = congratsLinks(
    person,
    b ? tPeople.wish(person.name) : '',
    b ? tPeople.wishSubject : '',
  );
  const number = links.some((l) => l.id === 'tel');
  return b || number ? links : links.filter((l) => l.id !== 'whatsapp');
}

/** How the gifts of a person stand, in words for the tile's chip: „2 Ideen“, „1 gekauft“, „1 Idee · 1 gekauft“. */
function giftState(gifts: readonly Gift[]): string | undefined {
  let ideas = 0;
  let bought = 0;
  for (const g of gifts) {
    if (g.status === 'idea') ideas++;
    else if (g.status === 'bought') bought++;
  }
  if (ideas + bought === 0) return undefined;
  return tPeople.tile.giftState(ideas, bought);
}

function PeopleList({
  people,
  gifts,
  wide,
  selectedId,
  onOpen,
  view,
  setView,
  closed,
  setClosed,
  onClosePanel,
}: {
  people: Stored<Person>[] | undefined;
  gifts: Stored<Gift>[] | undefined;
  /** The page is wide enough for the detail panel. */
  wide: boolean;
  /** The person picked on a wide page (from the URL). */
  selectedId: string | null;
  onOpen: (id: string) => void;
  view: PeopleView;
  setView: (v: PeopleView) => void;
  closed: boolean;
  setClosed: (closed: boolean) => void;
  /** The panel was closed: the URL forgets the person (a narrower window must not jump to that person's page). */
  onClosePanel: () => void;
}) {
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<PersonTarget>(null);
  const [params, setParams] = useSearchParams();
  const closedGroups = useUiStore((s) => s.closedGroups);
  const toggleGroup = useUiStore((s) => s.toggleGroupOpen);

  const advancedItem = useAdvancedMenuItem('people');
  const day = today();

  const openTarget = target ?? (params.get('new') ? { draft: true as const } : null);
  const closeEditor = () => {
    setTarget(null);
    if (params.get('new')) setParams({}, { replace: true });
  };

  const byPerson = useMemo(() => {
    const map = new Map<string, Stored<Gift>[]>();
    for (const g of gifts ?? []) map.set(g.personId, [...(map.get(g.personId) ?? []), g]);
    return map;
  }, [gifts]);
  const soonest = useMemo(
    () => sortByNext(people ?? [], day).find((p) => p.birthday),
    [people, day],
  );
  const q = fold(query.trim());
  const shown = useMemo(
    () =>
      sortByNext(people ?? [], day).filter(
        (p) => !q || fold(`${p.name} ${p.note ?? ''} ${p.tags.join(' ')}`).includes(q),
      ),
    [people, q, day],
  );

  const isEmpty = !!people && people.length === 0;
  // The panel shows the picked person, else the first of the list (the next birthday).
  const detail =
    !wide || closed || view !== 'people'
      ? undefined
      : ((selectedId ? shown.find((p) => p.id === selectedId) : undefined) ?? shown[0]);
  const pick = (id: string) => {
    // From "Offene Geschenke" too: the person's panel belongs to the list of people.
    if (wide) setView('people');
    setClosed(false);
    onOpen(id);
  };

  // A month of the stage: its group opens (a search is cleared first, it could hide the month), then the list
  // scrolls to the month's first tile and that tile takes the focus.
  const showMonth = (key: string) => {
    setQuery('');
    const groupKey = `people:m-${key}`;
    if (closedGroups.includes(groupKey)) toggleGroup(groupKey);
    requestAnimationFrame(() => {
      const tile = document.querySelector<HTMLElement>(`main [data-month="${key}"] [data-row]`);
      if (!tile) return;
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // The months passed on the way take their real height only then (people.module.css, Z16): once the smooth
      // scroll ends, the tile is brought into view again if it slid out. Only that scroll (a later one is the reader's),
      // and only when there is one: a tile already in view does not move.
      const box = tile.getBoundingClientRect();
      if (!calm && (box.top < 0 || box.bottom > window.innerHeight)) {
        const done = new AbortController();
        document.addEventListener('scrollend', () => tile.scrollIntoView({ block: 'nearest' }), {
          capture: true,
          once: true,
          signal: done.signal,
        });
        setTimeout(() => done.abort(), 2000);
      }
      tile.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
      tile.focus({ preventScroll: true });
    });
  };

  const tiles = (list: readonly Stored<Person>[], label: string = tPeople.title) => (
    <ul
      className={styles.tiles}
      aria-label={label}
      // The height a month has before it was shown (people.module.css, Z16).
      style={{ '--tile-rows': Math.ceil(list.length / 2) } as CSSProperties}
    >
      {list.map((p) => (
        <PersonTile
          key={p.id}
          person={p}
          gifts={byPerson.get(p.id) ?? []}
          day={day}
          current={detail?.id === p.id}
          onOpen={() => pick(p.id)}
        />
      ))}
    </ul>
  );

  // A long list is grouped by the month of the next birthday (the stage's months); a handful of people is one grid.
  const groups = ((): GroupedListGroup[] | undefined => {
    if (shown.length < GROUP_FROM) return undefined;
    const out: GroupedListGroup[] = [];
    const year = day.slice(0, 4);
    let current: { key: string; list: Stored<Person>[] } | undefined;
    const none: Stored<Person>[] = [];
    const flush = () => {
      if (!current) return;
      const first = `${current.key}-01`;
      const month = formatDay(first, 'MMMM');
      const list = current.list;
      const label =
        current.key.slice(0, 4) === year ? month : `${month} ${current.key.slice(0, 4)}`;
      out.push({
        id: `m-${current.key}`,
        label,
        count: list.length,
        children: tiles(list, label),
      });
    };
    for (const p of shown) {
      if (!p.birthday) {
        none.push(p);
        continue;
      }
      const key = monthKey(p.birthday, day);
      if (current?.key !== key) {
        flush();
        current = { key, list: [] };
      }
      current.list.push(p);
    }
    flush();
    if (none.length > 0)
      out.push({
        id: 'none',
        label: tPeople.noBirthday,
        count: none.length,
        children: tiles(none, tPeople.noBirthday),
      });
    return out;
  })();

  return (
    <>
      <PageHeader
        title={tPeople.title}
        views={<PeopleTabs value={view} onChange={setView} />}
        besideContent={!isEmpty}
      >
        {/* While nobody is there the empty state owns the filled button of the view. */}
        <PageAction
          short={t.people.meta.quickAdd}
          variant={isEmpty ? 'secondary' : 'primary'}
          onClick={() => setTarget({ draft: true })}
        >
          <Icon name="plus" size={18} />
          {tPeople.add}
        </PageAction>
        <StartDataMenu moduleId="people" items={[advancedItem]} />
      </PageHeader>
      {soonest ? (
        <NextBirthdayHead name={soonest.name} birthday={soonest.birthday!} today={day} />
      ) : null}
      {view === 'gifts' && people && gifts ? (
        <GiftsByOccasion people={people} gifts={gifts} day={day} onPick={pick} />
      ) : null}
      {view === 'people' && people && people.length === 0 ? (
        <EmptyState
          title={tPeople.empty}
          testId="people-empty"
          motif={<SignatureMark id="avatarRing" size={64} />}
        >
          <Button variant="primary" onClick={() => setTarget({ draft: true })}>
            {tPeople.emptyAction}
          </Button>
        </EmptyState>
      ) : null}
      {view === 'people' && people && people.length > 0 ? (
        <>
          <YearStrip people={people} today={day} onPick={showMonth} />
          <div className={styles.search}>
            <TextField
              label={tPeople.search}
              labelHidden
              placeholder={tPeople.search}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              data-list-search
            />
          </div>
        </>
      ) : null}
      {view === 'people' && people && people.length > 0 && shown.length === 0 ? (
        // a search without a hit keeps the picture (it shows everyone's count, not the hits)
        <p>{tPeople.emptyFiltered}</p>
      ) : null}
      {/* No list without a tile: an empty list surface draws a bare strip under the empty state (phone). */}
      {view === 'people' && shown.length > 0 ? (
        <SplitView
          enabled={detail !== undefined}
          asideLabel={tPeople.detailLabel}
          aside={
            detail ? (
              <PersonPanel
                key={detail.id}
                person={detail}
                gifts={byPerson.get(detail.id) ?? []}
                onClose={() => {
                  setClosed(true);
                  onClosePanel();
                }}
              />
            ) : null
          }
        >
          {/* A long list is grouped by month, every month open (the stage leads there); a search shows every hit. */}
          {groups ? (
            <GroupedList
              listId="people"
              groups={groups}
              label={tPeople.title}
              forceOpen={q !== ''}
            />
          ) : (
            tiles(shown)
          )}
        </SplitView>
      ) : null}
      <PersonEditor target={openTarget} onClose={closeEditor} />
    </>
  );
}

/**
 * A person as a tile (CONCEPT ui-ideas-2026-12, Personen; P3): the ring with the monogram whose arc fills as the
 * birthday comes closer, the name, when in words („Heute · wird 29“), and two chips – the day and how the gifts stand.
 * The whole tile is the button that opens the person; "Gratulieren" sits above it only in the week of the birthday.
 */
function PersonTile({
  person: p,
  gifts,
  day,
  current,
  onOpen,
}: {
  person: Stored<Person>;
  gifts: readonly Gift[];
  day: string;
  current: boolean;
  onOpen: () => void;
}) {
  const b = p.birthday;
  const days = b ? daysUntil(b, day) : undefined;
  const next = b ? nextBirthday(b, day) : undefined;
  const age = b && next ? ageOn(b, next) : undefined;
  const state = giftState(gifts);
  const chips: MetaChip[] = [];
  if (next) chips.push({ icon: 'cake', label: formatDay(next, 'EEE, d. MMM') });
  if (state) chips.push({ icon: 'gift', label: state });
  return (
    <li
      className={styles.tile}
      data-month={b ? monthKey(b, day) : undefined}
      data-today={days === 0 ? 'true' : undefined}
    >
      <button
        type="button"
        className={styles.tileOpen}
        data-row
        aria-current={current ? 'true' : undefined}
        onClick={onOpen}
      >
        <PersonRing name={p.name} days={days} size={3} />
        <span className={styles.tileName}>{p.name}</span>
        {days !== undefined ? (
          <span className={styles.tileWhen}>
            <strong>{whenLabel(days)}</strong>
            {age !== undefined ? <span>{` · ${tPeople.turns(age)}`}</span> : null}
          </span>
        ) : (
          <span className={styles.tileWhen}>{tPeople.noBirthday}</span>
        )}
        {chips.length > 0 ? (
          <span className={styles.tileChips}>
            <MetaChips items={chips} />
          </span>
        ) : null}
      </button>
      {days !== undefined && days < WEEK_DAYS ? (
        <span className={styles.tileAction}>
          <IconButton label={tPeople.congratulate(p.name)} onClick={() => congratulate(p)}>
            <Icon name="message" size={18} />
          </IconButton>
        </span>
      ) : null}
    </li>
  );
}

/**
 * "Offene Geschenke" (CONCEPT ui-ideas-2026-12, Personen): the gifts not given yet, grouped by occasion; inside an
 * occasion a block per person with the budget as a bar and the gifts as cards. The person's head leads to the person.
 */
function GiftsByOccasion({
  people,
  gifts,
  day,
  onPick,
}: {
  people: readonly Stored<Person>[];
  gifts: readonly Stored<Gift>[];
  day: string;
  onPick: (id: string) => void;
}) {
  const [editing, setEditing] = useState<{ gift: Stored<Gift> } | null>(null);
  const pending = openGiftsWithPerson(gifts, people);
  if (pending.length === 0) return <p className={styles.giftsNone}>{tPeople.giftsNoneOpen}</p>;
  // Occasions in the order of their soonest gift (a gift without a day last), then by name; "Ohne Anlass" last.
  // One group per occasion whatever its case („Weihnachten“, „weihnachten“); its label is the first spelling seen.
  const byOccasion = new Map<string, typeof pending>();
  const labels = new Map<string, string>();
  for (const entry of pending) {
    const typed = entry.gift.occasion?.trim() ?? '';
    const key = typed.toLocaleLowerCase();
    if (!labels.has(key)) labels.set(key, typed);
    byOccasion.set(key, [...(byOccasion.get(key) ?? []), entry]);
  }
  const soonest = (list: typeof pending) =>
    list.reduce((min, e) => (e.gift.date && e.gift.date < min ? e.gift.date : min), '9999');
  const occasions = [...byOccasion.entries()].sort(
    ([a, la], [b, lb]) =>
      (a === '' ? 1 : 0) - (b === '' ? 1 : 0) ||
      soonest(la).localeCompare(soonest(lb)) ||
      compareText(a, b),
  );
  const groups: GroupedListGroup[] = occasions.map(([key, list]) => {
    const occasion = labels.get(key) ?? key;
    const persons: { person: Stored<Person>; gifts: Stored<Gift>[] }[] = [];
    for (const { gift, person } of list) {
      const block = persons.find((x) => x.person.id === person.id);
      if (block) block.gifts.push(gift);
      else persons.push({ person, gifts: [gift] });
    }
    return {
      // The fold state is kept by occasion; encoded, the id holds no space (it is an element id too).
      id: key ? `o-${encodeURIComponent(key)}` : 'o-none',
      label: occasion || tPeople.giftsNoOccasion,
      count: list.length,
      // Columns (newspaper): the occasions stand side by side on a wide page; the people are the group's items.
      children: persons.map(({ person: p, gifts: own }) => (
        <GiftPerson
          key={p.id}
          person={p}
          gifts={own}
          all={gifts.filter((g) => g.personId === p.id)}
          day={day}
          onPick={() => onPick(p.id)}
          onEdit={(g) => setEditing({ gift: g })}
        />
      )),
    };
  });
  return (
    <>
      <GroupedList listId="people-gifts" groups={groups} label={tPeople.viewGifts} columns />
      <GiftEditor
        target={editing?.gift ?? null}
        personId={editing?.gift.personId ?? ''}
        onClose={() => setEditing(null)}
      />
    </>
  );
}

/** One person in an occasion of "Offene Geschenke": head (ring, name, when), budget bar, the open gifts as cards. */
function GiftPerson({
  person: p,
  gifts,
  all,
  day,
  onPick,
  onEdit,
}: {
  person: Stored<Person>;
  /** The person's open gifts of this occasion. */
  gifts: Stored<Gift>[];
  /** Every gift of the person: what the budget counts. */
  all: readonly Gift[];
  day: string;
  onPick: () => void;
  onEdit: (g: Stored<Gift>) => void;
}) {
  const b = p.birthday;
  const days = b ? daysUntil(b, day) : undefined;
  return (
    <li className={styles.giftPerson}>
      <button type="button" className={styles.giftPersonHead} data-row onClick={onPick}>
        <PersonRing name={p.name} days={days} size={2.5} />
        <span className={styles.giftPersonText}>
          <span className={styles.tileName}>{p.name}</span>
          {b && days !== undefined ? (
            <span className={styles.giftPersonWhen}>
              {metaLine([formatDay(nextBirthday(b, day), 'EEE, d. MMM'), whenLabel(days)])}
            </span>
          ) : null}
        </span>
      </button>
      {p.giftBudgetCents !== undefined ? <BudgetBar person={p} gifts={all} /> : null}
      <ul className={styles.giftCards} aria-label={tPeople.giftsFor(p.name)}>
        {sortGifts(gifts).map((g) => (
          <GiftCard key={g.id} gift={g} onEdit={() => onEdit(g)} occasion={false} />
        ))}
      </ul>
    </li>
  );
}

/** The person's gift budget as a bar (what was bought or given against the budget) with the line in words. */
function BudgetBar({ person, gifts }: { person: Stored<Person>; gifts: readonly Gift[] }) {
  const budget = person.giftBudgetCents ?? 0;
  const spent = totals(gifts).spentCents;
  const left = budgetLeft(budget, gifts);
  const line = tPeople.budgetLine(formatMoney(budget), formatMoney(Math.abs(left)), left < 0);
  return (
    <div className={styles.budget} data-testid="gift-budget">
      <Progress
        value={spent}
        max={budget}
        label={tPeople.budgetBarLabel(person.name)}
        valueText={line}
        over={left < 0}
        minFill={0.02}
        outline
      />
      <span className={styles.budgetLine}>{line}</span>
    </div>
  );
}

/** The person in the panel of a wide page: the same content as the person's own page, in a `DetailPanel`. */
function PersonPanel({
  person,
  gifts,
  onClose,
}: {
  person: Stored<Person>;
  gifts: Stored<Gift>[];
  onClose: () => void;
}) {
  const [editing, setEditing] = useState<PersonTarget>(null);
  return (
    <>
      <DetailPanel
        testId="person-detail"
        eyebrow={t.people.meta.quickAdd}
        title={person.name}
        onClose={onClose}
        actions={
          <Button onClick={() => setEditing(person)} data-row-edit>
            {tPeople.edit}
          </Button>
        }
      >
        <PersonBody person={person} gifts={gifts} inPanel />
      </DetailPanel>
      <PersonEditor target={editing} onClose={() => setEditing(null)} onDeleted={onClose} />
    </>
  );
}

function PersonDetail({
  person,
  gifts,
  onBack,
  backLabel,
  onView,
}: {
  person: Stored<Person>;
  gifts: Stored<Gift>[];
  onBack: () => void;
  /** The back control's words when it leads to the plan (L6). */
  backLabel?: string;
  onView: (v: PeopleView) => void;
}) {
  const [editing, setEditing] = useState<PersonTarget>(null);
  const day = today();
  const b = person.birthday;
  return (
    <>
      {b ? <NextBirthdayHead name={person.name} birthday={b} today={day} /> : null}
      <PageHeader title={person.name} views={<PeopleTabs value="people" onChange={onView} />}>
        <Button onClick={onBack}>{backLabel ?? tPeople.back}</Button>
        <Button onClick={() => setEditing(person)}>
          <Icon name="edit" size={18} />
          {tPeople.edit}
        </Button>
      </PageHeader>
      <PersonBody person={person} gifts={gifts} />
      <PersonEditor target={editing} onClose={() => setEditing(null)} onDeleted={onBack} />
    </>
  );
}

/**
 * What a person holds, as a contact card (CONCEPT ui-ideas-2026-12, Personen): the large ring with when in words, the
 * ways to reach them as icon actions with a word, tags, note, the budget as a bar, gift ideas from the Merkliste, and
 * the gifts as cards with their track.
 */
function PersonBody({
  person,
  gifts,
  inPanel = false,
}: {
  person: Stored<Person>;
  gifts: Stored<Gift>[];
  /** In the panel of the wide page the head owns the one filled button: "Geschenk hinzufügen" is not filled. */
  inPanel?: boolean;
}) {
  const [inbox] = useSettings(INBOX_SCOPE, inboxSchema, { ideas: [] });
  const ideas = inbox?.ideas ?? [];
  // In the panel the person's name is the h2; the sections lie one level below it.
  const Heading = inPanel ? 'h3' : 'h2';
  const [gift, setGift] = useState<GiftTarget>(null);
  const day = today();
  const b = person.birthday;
  const days = b ? daysUntil(b, day) : undefined;
  const next = b ? nextBirthday(b, day) : undefined;
  const age = b && next ? ageOn(b, next) : undefined;
  const sum = totals(gifts);
  const links = reachLinks(person);
  const ideaActions = (idea: (typeof ideas)[number], index: number) => (
    <span className={patternStyles.hstackTight}>
      <Button
        size="sm"
        onClick={() =>
          void giftRepo
            .create({
              personId: person.id,
              title: idea.title,
              status: 'idea',
              ...(idea.url ? { url: idea.url } : {}),
              ...(idea.priceCents !== undefined ? { priceCents: idea.priceCents } : {}),
            })
            .then(() => removeIdea(index))
        }
      >
        {tPeople.inbox.take(person.name)}
      </Button>
      <Button size="sm" onClick={() => void removeIdea(index)}>
        {tPeople.inbox.dismiss}
      </Button>
    </span>
  );
  return (
    <>
      <div className={styles.card} data-today={days === 0 ? 'true' : undefined}>
        <PersonRing name={person.name} days={days} size={5} />
        <div className={styles.cardText}>
          <p className={styles.cardWhen}>
            {days !== undefined ? whenLabel(days) : tPeople.noBirthday}
          </p>
          {next ? (
            <p className={styles.cardDate}>
              {metaLine([
                formatDay(next, 'EEE, d. MMMM'),
                age !== undefined ? tPeople.turns(age) : undefined,
              ])}
            </p>
          ) : null}
          {person.tags.length > 0 ? (
            <p className={patternStyles.hstackTight}>
              {person.tags.map((tag) => (
                <Badge key={tag} tone="neutral">
                  {tag}
                </Badge>
              ))}
            </p>
          ) : null}
        </div>
      </div>
      {links.length > 0 ? (
        <ul className={styles.reach} aria-label={tPeople.reachLabel(person.name)}>
          {links.map((l) => (
            <li key={l.id}>
              <button
                type="button"
                className={styles.reachAction}
                onClick={() => void getPlatform().app.openUrl(l.url)}
              >
                <span className={styles.reachPlate} aria-hidden="true">
                  <Icon name={REACH_ICON[l.id]} size={22} />
                </span>
                <span>{tPeople.congratsVia[l.id]}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {person.note ? <p>{person.note}</p> : null}
      {person.giftBudgetCents !== undefined ? <BudgetBar person={person} gifts={gifts} /> : null}
      {ideas.length > 0 ? (
        <section aria-label={tPeople.inbox.title} data-testid="gift-inbox">
          <Heading>{tPeople.inbox.title}</Heading>
          <p>{tPeople.inbox.hint}</p>
          <ItemList label={tPeople.inbox.title}>
            {ideas.map((idea, index) => (
              <ItemRow
                key={`${idea.title}|${idea.url ?? ''}`}
                title={idea.title}
                meta={idea.url}
                {...(inPanel ? {} : { end: ideaActions(idea, index) })}
              >
                {inPanel ? <div className={styles.rowFoot}>{ideaActions(idea, index)}</div> : null}
              </ItemRow>
            ))}
          </ItemList>
        </section>
      ) : null}
      <div className={styles.giftsHead}>
        <Heading>{tPeople.giftsHeading}</Heading>
        <Button
          variant={inPanel ? 'secondary' : 'primary'}
          size="sm"
          onClick={() => setGift({ draft: true })}
        >
          <Icon name="plus" size={18} />
          {tPeople.addGift}
        </Button>
      </div>
      {gifts.length === 0 ? <p>{tPeople.giftsEmpty}</p> : null}
      {sum.bought + sum.given > 0 ? (
        <p className={styles.total} data-testid="gifts-total">
          {tPeople.gift.total(sum.bought + sum.given, formatMoney(sum.spentCents))}
        </p>
      ) : null}
      {gifts.length > 0 ? (
        <ul
          className={inPanel ? `${styles.giftCards} ${styles.giftCardsPanel}` : styles.giftCards}
          aria-label={tPeople.giftsHeading}
        >
          {sortGifts(gifts).map((g) => (
            <GiftCard key={g.id} gift={g} onEdit={() => setGift(g)} />
          ))}
        </ul>
      ) : null}
      <GiftEditor target={gift} personId={person.id} onClose={() => setGift(null)} />
    </>
  );
}

const REACH_ICON = { whatsapp: 'message', tel: 'phone', mail: 'mail' } as const;
