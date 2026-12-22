/**
 * PlannerBoard, stage: An entry of the field (`add`) and the head: the topic count, the week link, the evening, the topic chooser and the row menu.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useEffect, useEffectEvent, useState } from 'react';
import { getLang } from '@/core/i18n/lang';
import { isRestSentence } from '@/core/plan/instructions';
import { useNow } from '@/core/focus/useNow';
import { addDaysStr, isoWeekday } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, type RowMenuItem } from '@/ui';
import { addFromField, addKindFromField } from '../../actions';
import { readKeepSentence } from '../../keepSentence';
import type { BoardRow } from '../../board';
import type { FieldKind } from '../../fieldKind';
import { useRowMenu } from '../../components/rowMenu';
import { memberOf } from '../../components/topicView';
import { setTopic, setTopicFilter, topicsOf, topicThing } from '../../topic';
import { TOPIC_ID } from '../../schema';
import { refKey, type EntityRef } from '@/core/entitylinks/types';
import { plannerHead } from '../../head';
import { eveningLine } from '../../rest';
import { dayEndOf } from '../../settings';
import { readSentence, type Said } from '../../localStage';
import { instructionItems, planLines } from '../../say';
import { popsToDay, roomSearch, type LevelState } from '../../room';
import { tPlanner } from '@/strings.planner';
import { SPAN } from './constants';
import type { BoardPreview } from './useBoardPreview';

export function useBoardEntry(c: BoardPreview) {
  const {
    abilities,
    addRef,
    board,
    data,
    declinedRef,
    dismissedWeek,
    fallBackToRules,
    fieldTopic,
    focus,
    giveBack,
    grid,
    lead,
    line,
    location,
    mode,
    navigate,
    now,
    params,
    phone,
    pickedDay,
    previewRest,
    reading,
    readingRef,
    reportFor,
    room,
    setAddError,
    setAsk,
    setCapturing,
    setChoice,
    setDayChosen,
    setDayPicking,
    setKeeping,
    setLead,
    setParams,
    setPending,
    setPlainFor,
    setReading,
    setSayLine,
    setText,
    setWhy,
    showPreview,
    thenStored,
    titles,
    todayDay,
    topics,
    why,
  } = c;

  // „Noch offen“ (planner rethink): the rows of days that have passed. Nothing moved them; from here the person
  // puts them on a day again („Verschieben …“ first in the row's ⋯). Things that are „fest“ come first.
  const tab = params.get('tab') === 'open' ? 'open' : 'plan';

  // The day the sheet shows: `?day=` or a tile → the pick stored today on this device → the first day that holds
  // things → today. Once shown it stays (a day does not change under the hand when its last thing is ticked).
  const days = board?.days;
  /** The days from today the page speaks of (head, empty texts): one week. */
  const week = days?.slice(0, SPAN);
  /** The days in view: the band's week, or the grid's four weeks (passed days included). */
  const bandDays = data?.view ?? week;
  // The room shows its date (a room left open over midnight: its day, read as a view). The overview shows `&at=` –
  // a passed day of the band's week with its rows as built – else today when it is in view, else the view's first day.
  const inView = (date: string) => !!bandDays?.some((d) => d.date === date);
  const shownDay =
    !days || thenStored === undefined
      ? undefined
      : room
        ? (days.find((d) => d.date === room) ?? data?.view?.find((d) => d.date === room))
        : (days.find((d) => d.date === pickedDay) ??
          (pickedDay && pickedDay < now
            ? bandDays?.find((d) => d.date === pickedDay)
            : undefined) ??
          days.find((d) => d.date === (inView(now) ? now : bandDays?.[0]?.date)) ??
          days[0]);

  // A row a drag or „Auswählen“ can move: a thing of a source that is not a fixed block or left out.
  const canMove = (r: BoardRow) => !!r.entry && !r.fixed && r.item?.excluded !== true;
  const shownDate = shownDay?.date;

  /**
   * The room of a day (`Tag öffnen`, a picked tile, a row of the overview). Two levels at most: an overview opened from
   * this very day's room goes back to it; otherwise a new entry, so „back“ returns to the week.
   */
  const openDay = (date: string, item?: string) => {
    if (popsToDay(location.state, date, item)) return void navigate(-1);
    // Only an entry opened from the overview carries its level; from a room (a toast's „Anzeigen“) a plain push.
    void navigate(
      `/planner${roomSearch(date, item)}`,
      room
        ? {}
        : {
            state: {
              plannerUp: 'overview',
              day: date,
              ...(grid ? { span4: true as const } : {}),
            } satisfies LevelState,
          },
    );
  };

  /** Enters the field's line; `kind` = the sure kind shown under it (none: K3 made it a plain ToDo, or it has none). */
  async function add(kind: FieldKind | undefined) {
    const value = line.getState().text.trim();
    if (!value || reading) return;
    setAddError(false);
    setPending(undefined);
    setAsk(undefined);
    setSayLine(undefined);
    // „heute nur A, B und C“ (P4): opens „Nur das hier …“ on the shown day with those things ticked – nothing moves
    // before he picks where the rest goes. A name that fits no or several things: the field reads it as before.
    if (getLang() === 'de' && tab === 'plan' && shownDay) {
      const keep = readKeepSentence(value, shownDay.rows.filter(canMove));
      // „heute nur …“ belongs to today: on another day's sheet the field reads it as before.
      if (keep && (!keep.today || shownDay.date === (data?.today ?? today()))) {
        setDayChosen(new Set(keep.unitIds));
        setKeeping(true);
        setDayPicking(shownDay.date);
        setText('');
        // The ticks are on the day: the sheet gives the page back.
        setCapturing(false);
        setSayLine(tPlanner.keep.fromSentence);
        return;
      }
    }
    // A sure kind (package 3): the line under the field says what Enter stores. The planner's own readings were
    // checked by `fieldKind` already; the local model never runs for a line with a kind.
    if (kind) {
      setText('');
      setPlainFor(undefined);
      const ok = await addKindFromField(
        kind,
        titles,
        tab === 'open' ? undefined : shownDate,
        lead,
        fieldTopic,
        (date) => openDay(date),
        reportFor(value),
      );
      // Only a task with steps took the chip; any other kind left it standing.
      if (ok && kind.kind === 'steps') setLead(undefined);
      if (!ok) {
        giveBack(value);
        setAddError(true);
      }
      addRef.current?.querySelector('input')?.focus({ preventScroll: true });
      return;
    }
    // Instructions first – German only, like the quick-capture parser; elsewhere the ⋯ actions do the same.
    if (getLang() === 'de') {
      // While the board loads the sentence still reads its days; things are matched once it is there.
      // Stage 0 first; the local model only for what the rules could not read (desktop with a model, AI on).
      const skipModel = declinedRef.current === value;
      declinedRef.current = undefined;
      const abort = new AbortController();
      readingRef.current = abort;
      // Only an Escape while the model was really asked counts as a stop (never a word about a model elsewhere).
      let asked = false;
      let said: Said;
      try {
        setReading(true);
        said = await readSentence(
          value,
          {
            today: data?.today ?? today(),
            items: board ? instructionItems(board) : [],
            lines: board ? planLines(board) : [],
          },
          {
            signal: abort.signal,
            model: !skipModel,
            onModel: () => {
              asked = true;
              setSayLine(tPlanner.say.reading);
            },
          },
        );
      } finally {
        setReading(false);
        setSayLine(undefined);
        if (readingRef.current === abort) readingRef.current = undefined;
      }
      // The user pressed Escape (or the page went) while the model read: nothing happens, the sentence
      // stays, the rules' line says what is next. (`said` is then the rules' reading, never ops/ask: those
      // return before any wait.)
      if (abort.signal.aborted && asked) {
        if (addRef.current) {
          fallBackToRules(value, said.stage === 1 ? said.rules : said, true);
          addRef.current.querySelector('input')?.focus({ preventScroll: true });
        }
        return;
      }
      if (said.kind === 'ops') {
        // „Rest verteilen“ typed: the same preview (or calm line) as the evening link.
        if (said.stage !== 1 && isRestSentence(value)) {
          await previewRest(said.ops, true);
          return;
        }
        // The sentence stays in the field until „Übernehmen“: „Verwerfen“ keeps what was typed.
        await showPreview(
          said.ops,
          true,
          said.stage === 1 ? { sentence: value, rules: said.rules } : undefined,
        );
        return;
      }
      if (said.kind === 'ask') {
        setAsk({ options: said.options, ops: said.ops });
        return;
      }
      if (said.kind === 'explain') {
        setSayLine(tPlanner.say.explain);
        return;
      }
      if (said.kind === 'missing') {
        setSayLine(tPlanner.say.missing(said.query));
        return;
      }
      if (said.kind === 'fixed') {
        setSayLine(tPlanner.say.fixed(said.title));
        return;
      }
    }
    setText('');
    // On „Noch offen“ no day is on the sheet: the new thing lies on today (the toast names the day).
    const ok = await addFromField(
      value,
      titles,
      tab === 'open' ? undefined : shownDate,
      undefined,
      lead,
      fieldTopic,
      reportFor(value),
    );
    // K3 held for this entry only: the next one is read afresh; the chip was used.
    if (ok) {
      setPlainFor(undefined);
      setLead(undefined);
    }
    // Nothing happened (the planner was switched off meanwhile): the text comes back.
    if (!ok) {
      giveBack(value);
      setAddError(true);
    }
    // The next entry follows right away; no scroll jump while the board below re-renders.
    addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }

  // The head reports the next day that asks for something (CONCEPT-DESIGN §5): `head.ts`. With no thing on any
  // day there is no figure; the unseen placeholder keeps the head's height (U01).
  // T4's count: the things of the shown topic that lie in the plan (rows of any day, waiting, open, late) and its
  // appointments – each thing once, however many days or occurrences it has.
  const topicKeys =
    board && topics.members
      ? new Set([
          ...board.days.flatMap((d) => [
            ...d.rows.map((r) => r.itemKey),
            ...d.blockers.flatMap((b) => (b.ref ? [refKey(b.ref)] : [])),
          ]),
          ...board.waiting.map((w) => w.itemKey),
          ...board.open.map((r) => r.itemKey),
          ...board.late.map((r) => r.itemKey),
          ...board.lateFolded.map((r) => r.itemKey),
        ])
      : undefined;
  const topicOf = topics.members ? memberOf(topics.members) : undefined;
  const topicCount =
    topicKeys && topicOf ? new Set([...topicKeys].flatMap((k) => topicOf(k) ?? [])).size : 0;
  // T4's „Alles zeigen“: in the head on the desktop, on its own line under it on the phone (hand-off 11, 44 px).
  const showAll = (
    <Button
      variant="ghost"
      onClick={() => {
        // The button goes with the head: on a desktop with a keyboard the focus moves on to the field,
        // elsewhere to the page (no keyboard sliding in), never to nowhere.
        void setTopicFilter(null);
        const keyboard = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;
        const to =
          keyboard && !phone
            ? addRef.current?.querySelector('input')
            : document.getElementById('main');
        to?.focus({ preventScroll: true });
      }}
    >
      {tPlanner.topic.showAll}
    </Button>
  );
  const head = board
    ? plannerHead(board.days.slice(0, SPAN), {
        short: phone,
        late: [...board.late, ...board.lateFolded],
      })
    : undefined;

  // „Woche prüfen · 2 Schritte“: Mondays only, only with the switch on, until it is clicked away for this week.
  const monday = data ? addDaysStr(data.today, 1 - isoWeekday(data.today)) : undefined;
  const showWeekLink =
    focus.weekCheck &&
    data !== undefined &&
    isoWeekday(data.today) === 1 &&
    dismissedWeek !== undefined &&
    dismissedWeek !== monday;

  // The day's end near (`focus.eveningWrapUp`, 30 min before the „Tagesende“): since package 5 it offers „Tag
  // abschließen?“ in today's room (the hint), no sentence in the head. Never a count. The clock is read once a minute.
  const clock = useNow(60_000, focus.eveningWrapUp);
  const evening = eveningLine(
    focus.eveningWrapUp,
    clock,
    data ? dayEndOf(data.settings) : undefined,
    todayDay,
  );

  /** The three biggest things of the shown week (all their sessions together). */
  const biggest = (() => {
    if (!board) return [];
    const sum = new Map<string, { title: string; minutes: number }>();
    const shownWeek = (data?.view ?? board.days)
      .filter((d) => d.date >= (data?.today ?? now))
      .slice(0, SPAN);
    for (const r of [...shownWeek.flatMap((d) => d.rows), ...board.waiting]) {
      const cur = sum.get(r.itemKey) ?? { title: r.title, minutes: 0 };
      cur.minutes += r.minutes;
      sum.set(r.itemKey, cur);
    }
    return [...sum.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 3);
  })();

  const titleOf = (unitId: string) => {
    const key = unitId.slice(0, unitId.lastIndexOf('#'));
    return titles[key] ?? key;
  };
  const nameOf = (unitId: string) => {
    const k = Number(unitId.slice(unitId.lastIndexOf('#') + 1));
    const row = board?.days.flatMap((d) => d.rows).find((r) => r.unitId === unitId);
    return row && row.of > 1
      ? `${titleOf(unitId)} · ${t.planner.row.part(k + 1, row.of)}`
      : titleOf(unitId);
  };

  // Topics (package 11): „Thema …“ opens the chooser for these things; T12 gives the last used topic at once.
  const [chooser, setChooser] = useState<
    | { mode: 'give'; things: EntityRef[]; current?: string; onDone?: () => void }
    | { mode: 'filter' }
  >();
  const giveTopic = async (things: EntityRef[], onDone?: () => void) => {
    // One thing: its topic is marked; several: none is.
    const current =
      things.length === 1 ? (await topicsOf(things)).get(refKey(things[0]!)) : undefined;
    setChooser({
      mode: 'give',
      things,
      ...(current ? { current } : {}),
      ...(onDone ? { onDone } : {}),
    });
  };
  const topicRefOf = topicThing;
  const topicItems = (ref: EntityRef | undefined): RowMenuItem[] =>
    ref
      ? [
          ...(topics.last
            ? [
                {
                  id: 'topicLast',
                  label: tPlanner.topic.last(topics.last.title),
                  onSelect: () => void setTopic([ref], { id: topics.last!.id }),
                },
              ]
            : []),
          { id: 'topic', label: tPlanner.topic.menu, onSelect: () => void giveTopic([ref]) },
        ]
      : [];
  const rowMenu = useRowMenu({
    today: data?.today,
    titles,
    abilities,
    why,
    setWhy,
    setChoice,
    topic: (e) => topicItems(topicRefOf(e)),
  });
  // A link to a topic (`/planner?topic=…`, its `linkTarget`): the planner shows that topic; the parameter goes.
  const dropParams = useEffectEvent((next: URLSearchParams) =>
    setParams(next, { replace: true, state: location.state }),
  );
  useEffect(() => {
    const id = params.get('topic');
    if (!id || mode.kind === 'redirect') return;
    if (TOPIC_ID.test(id)) void setTopicFilter(id);
    const next = new URLSearchParams(params);
    next.delete('topic');
    dropParams(next);
  }, [params, mode.kind]);

  return {
    ...c,
    add,
    bandDays,
    biggest,
    canMove,
    chooser,
    days,
    evening,
    giveTopic,
    head,
    monday,
    nameOf,
    openDay,
    rowMenu,
    setChooser,
    showAll,
    showWeekLink,
    shownDate,
    shownDay,
    tab,
    topicCount,
    topicItems,
    topicRefOf,
    week,
  };
}

export type BoardEntry = ReturnType<typeof useBoardEntry>;
