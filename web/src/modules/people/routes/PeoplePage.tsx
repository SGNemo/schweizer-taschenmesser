import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { SignatureMark } from '@/ui/identity';
import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { formatDay, today } from '@/core/time/dates';
import { changeWithUndo } from '@/core/undo/withToast';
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
  PageAction,
  PageHeader,
  patternStyles,
  SplitView,
  Tabs,
  TextField,
  useAdvancedMenuItem,
  useOpenParam,
  useSplitView,
} from '@/ui';
import { NextBirthdayHead, PersonRing } from '../components/PersonRing';
import { GiftEditor, type GiftTarget } from '../components/GiftEditor';
import { PersonEditor, type PersonTarget } from '../components/PersonEditor';
import {
  ageOn,
  budgetLeft,
  congratsLinks,
  daysUntil,
  nextBirthday,
  openGiftsWithPerson,
  sortByNext,
  sortGifts,
  totals,
  metaLine,
  whenLabel,
} from '../logic';
import { inboxSchema, removeIdea, SCOPE as INBOX_SCOPE } from '../inbox';
import { giftRepo, personRepo } from '../repo';
import { useSettings } from '@/core/settings/settings';
import type { Gift, Person } from '../schema';
import styles from './people.module.css';
import { tPeople } from '@/strings.people';

/** From this many people on, the list is grouped (QA 7 M6). */
const GROUP_FROM = 8;
/** "Diese Woche": today and the six days after it. */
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

/** One tap: "Verschenkt", undoable. */
function markGiven(id: string) {
  void changeWithUndo(() => giftRepo.update(id, { status: 'given' }), tPeople.giftGiven);
}

/** Right side of a gift row: status badge, the one-tap "Verschenkt" and the link. */
function GiftBadge({ gift: g }: { gift: Stored<Gift> }) {
  return (
    <Badge tone={g.status === 'idea' ? 'accent' : 'neutral'}>
      {tPeople.gift.statuses[g.status]}
    </Badge>
  );
}

function GiftEnd({ gift }: { gift: Stored<Gift> }) {
  return (
    <span className={patternStyles.hstackTight}>
      <GiftBadge gift={gift} />
      <GiftActions gift={gift} />
    </span>
  );
}

/** What can be done with a gift from its row. In the narrow panel these lie under the row's text, not beside it. */
function GiftActions({ gift: g }: { gift: Stored<Gift> }) {
  if (g.status === 'given' && !g.url) return null;
  return (
    <span className={patternStyles.hstackTight}>
      {g.status !== 'given' ? (
        <Button
          size="sm"
          aria-label={tPeople.giftGivenAria(g.title)}
          onClick={() => markGiven(g.id)}
        >
          {tPeople.giftGivenAction}
        </Button>
      ) : null}
      {g.url ? (
        <IconButton
          label={`${tPeople.gift.openLink}: ${g.title}`}
          onClick={() => void getPlatform().app.openUrl(g.url!)}
        >
          <Icon name="external" size={16} />
        </IconButton>
      ) : null}
    </span>
  );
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

  const advancedItem = useAdvancedMenuItem('people');
  const day = today();

  const openTarget = target ?? (params.get('new') ? { draft: true as const } : null);
  const closeEditor = () => {
    setTarget(null);
    if (params.get('new')) setParams({}, { replace: true });
  };

  const open = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of gifts ?? [])
      if (g.status !== 'given') map.set(g.personId, (map.get(g.personId) ?? 0) + 1);
    return map;
  }, [gifts]);
  const pending = useMemo(() => openGiftsWithPerson(gifts ?? [], people ?? []), [gifts, people]);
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

  const renderRow = (p: Stored<Person>) => {
    const b = p.birthday;
    const next = b ? nextBirthday(b, day) : undefined;
    const age = b && next ? ageOn(b, next) : undefined;
    const gifting = open.get(p.id) ?? 0;
    return (
      <ItemRow
        key={p.id}
        title={p.name}
        lead={<PersonRing name={p.name} days={b ? daysUntil(b, day) : undefined} size={2.25} />}
        // U47: the line breaks between phrases only ("in 75 / Tagen" read as two facts).
        meta={metaLine([
          next ? formatDay(next, 'EEE, d. MMMM') : undefined,
          age !== undefined ? tPeople.turns(age) : undefined,
          b ? whenLabel(daysUntil(b, day)) : undefined,
          gifting ? tPeople.giftsOpen(gifting) : undefined,
        ])}
        current={detail?.id === p.id}
        onOpen={() => pick(p.id)}
        end={
          b ? (
            <IconButton label={tPeople.congratulate(p.name)} onClick={() => congratulate(p)}>
              <Icon name="external" size={18} />
            </IconButton>
          ) : undefined
        }
      />
    );
  };

  // Only a long list is grouped: a handful of people reads fine as one list.
  const groups = ((): GroupedListGroup[] | undefined => {
    if (shown.length < GROUP_FROM) return undefined;
    const near = shown.filter((p) => p.birthday && daysUntil(p.birthday, day) < WEEK_DAYS);
    if (near.length === 0) return undefined;
    const rest = shown.filter((p) => !near.includes(p));
    const out: GroupedListGroup[] = [
      {
        id: 'week',
        label: t.groups.week,
        count: near.length,
        children: <ItemList>{near.map(renderRow)}</ItemList>,
      },
    ];
    if (rest.length > 0)
      out.push({
        id: 'later',
        label: t.groups.later,
        count: rest.length,
        defaultClosed: true,
        children: <ItemList>{rest.map(renderRow)}</ItemList>,
      });
    return out;
  })();

  return (
    <>
      <PageHeader
        title={tPeople.title}
        views={<PeopleTabs value={view} onChange={setView} />}
        besideContent={!isEmpty && view === 'people'}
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
      {view === 'gifts' ? (
        <div>
          {pending.length === 0 ? (
            <p className={styles.firstRow}>{tPeople.giftsNoneOpen}</p>
          ) : (
            <ItemList label={tPeople.viewGifts}>
              {pending.map(({ gift: g, person: p }) => (
                <ItemRow
                  key={g.id}
                  title={g.title}
                  meta={[
                    p.name,
                    g.occasion,
                    g.date ? formatDay(g.date, 'dd.MM.yyyy') : undefined,
                    g.priceCents !== undefined ? formatMoney(g.priceCents) : undefined,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onOpen={() => pick(p.id)}
                  onSwipeRight={() => markGiven(g.id)}
                  swipeRightLabel={tPeople.giftGivenAction}
                  end={<GiftEnd gift={g} />}
                />
              ))}
            </ItemList>
          )}
        </div>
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
        // The first row of the page: on the phone the page's "⋯" menu lies at its right edge (`besideContent`).
        <div className={styles.firstRow}>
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
      ) : null}
      {view === 'people' && people && people.length > 0 && shown.length === 0 ? (
        // a search without a hit keeps the picture (it shows everyone's count, not the hits)
        <p>{tPeople.emptyFiltered}</p>
      ) : null}
      {/* No list without a row: an empty list surface draws a bare strip under the empty state (phone). */}
      {view === 'people' && shown.length > 0 ? (
        <SplitView
          enabled={detail !== undefined}
          asideLabel={tPeople.detailLabel}
          aside={
            detail ? (
              <PersonPanel
                key={detail.id}
                person={detail}
                gifts={(gifts ?? []).filter((g) => g.personId === detail.id)}
                onClose={() => {
                  setClosed(true);
                  onClosePanel();
                }}
              />
            ) : null
          }
        >
          {/* QA 7 M6: with a long list the near birthdays stand apart; the rest folds. A search shows every hit. */}
          {groups ? (
            <GroupedList
              listId="people"
              groups={groups}
              label={tPeople.title}
              forceOpen={q !== ''}
            />
          ) : (
            <ItemList label={tPeople.title}>{shown.map(renderRow)}</ItemList>
          )}
        </SplitView>
      ) : null}
      <PersonEditor target={openTarget} onClose={closeEditor} />
    </>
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

/** What a person holds: the birthday line, ways to congratulate, tags, note, budget, gift ideas and gifts. */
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
  const next = b ? nextBirthday(b, day) : undefined;
  const age = b && next ? ageOn(b, next) : undefined;
  const sum = totals(gifts);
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
      <p>
        {[
          next ? formatDay(next, 'EEE, d. MMMM') : tPeople.noBirthday,
          age !== undefined ? tPeople.turns(age) : undefined,
          b ? whenLabel(daysUntil(b, day)) : undefined,
        ]
          .filter(Boolean)
          .join(' · ')}{' '}
      </p>
      {b ? (
        <p className={patternStyles.hstackTight}>
          {congratsLinks(person, tPeople.wish(person.name), tPeople.wishSubject).map((l) => (
            <Button key={l.id} onClick={() => void getPlatform().app.openUrl(l.url)}>
              {tPeople.congratsVia[l.id]}
            </Button>
          ))}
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
      {person.note ? <p>{person.note}</p> : null}
      {person.giftBudgetCents !== undefined ? (
        <p data-testid="gift-budget">
          {tPeople.budgetLine(
            formatMoney(person.giftBudgetCents),
            formatMoney(Math.abs(budgetLeft(person.giftBudgetCents, gifts))),
            budgetLeft(person.giftBudgetCents, gifts) < 0,
          )}
        </p>
      ) : null}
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
      <Heading>{tPeople.giftsHeading}</Heading>
      <Button variant={inPanel ? 'secondary' : 'primary'} onClick={() => setGift({ draft: true })}>
        <Icon name="plus" size={18} />
        {tPeople.addGift}
      </Button>
      {gifts.length === 0 ? <p>{tPeople.giftsEmpty}</p> : null}
      {sum.bought + sum.given > 0 ? (
        <p data-testid="gifts-total">
          {tPeople.gift.total(sum.bought + sum.given, formatMoney(sum.spentCents))}
        </p>
      ) : null}
      <ItemList label={tPeople.giftsHeading}>
        {sortGifts(gifts).map((g) => (
          <ItemRow
            key={g.id}
            title={g.title}
            meta={[
              g.occasion,
              g.date ? formatDay(g.date, 'dd.MM.yyyy') : undefined,
              g.priceCents !== undefined ? formatMoney(g.priceCents) : undefined,
            ]
              .filter(Boolean)
              .join(' · ')}
            onOpen={() => setGift(g)}
            end={inPanel ? <GiftBadge gift={g} /> : <GiftEnd gift={g} />}
            onSwipeRight={g.status !== 'given' ? () => markGiven(g.id) : undefined}
            swipeRightLabel={tPeople.giftGivenAction}
          >
            {inPanel ? (
              <div className={styles.rowFoot}>
                <GiftActions gift={g} />
              </div>
            ) : null}
          </ItemRow>
        ))}
      </ItemList>
      <GiftEditor target={gift} personId={person.id} onClose={() => setGift(null)} />
    </>
  );
}
