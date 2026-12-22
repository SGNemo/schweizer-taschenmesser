/**
 * PlannerBoard, stage: „Noch ohne Tag“ with its proposals and selection, the open line, the preview, the answer and the field.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useEffect, useState } from 'react';
import { dayName, explainWait } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, SelectionBar, GroupedList, ItemList } from '@/ui';
import { layHere, bringBack } from '../../actions';
import { dueByToday } from '../../board';
import { WaitRow } from '../../components/ThingRow';
import { PileOffer } from '../../components/PileOffer';
import { LeadChip, TopicLeadChip } from '../../components/LeadChip';
import { looksLikePlan } from '../../pastePlan';
import { openLineText } from '../../openLine';
import { PlanPreview } from '../../components/PlanPreview';
import { overloadText } from '../../overload';
import { proposeUser } from '../../services';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { PlannerField } from './PlannerField';
import type { BoardNav } from './useBoardNav';

export function useBoardWaiting(c: BoardNav) {
  const {
    add,
    addError,
    addRef,
    answerRef,
    apply,
    ask,
    board,
    busy,
    data,
    declinedRef,
    discard,
    expandOf,
    focus,
    kindOf,
    laterList,
    line,
    lead,
    location,
    mover,
    nameOf,
    nothingPlanned,
    now,
    openRow,
    openRows,
    overflow,
    pending,
    phone,
    previewRef,
    previewUp,
    reading,
    room,
    rowMenu,
    sayLine,
    setAddError,
    setCapturing,
    setChoice,
    setLead,
    setParams,
    setPasting,
    setPlainFor,
    setText,
    setTopicChipOff,
    setView,
    setWaitSelected,
    setWaitSelecting,
    sheetLog,
    showPreview,
    shownDay,
    thenStored,
    titles,
    topicChip,
    waitSelected,
    waitSelecting,
    waiting,
    weekOf,
    why,
  } = c;

  // „Danach“ is folded on the phone and open on the desktop until the user says otherwise (device-local).
  const thenOpen = thenStored ?? !phone;

  // Things laid on a day the board does not show yet have a day – they get their own small group, not „Noch ohne Tag“.
  const noDay = waiting.filter((w) => w.reason !== 'later');
  const laidLater = waiting.filter((w) => w.reason === 'later');
  // „Vorschlag: Do · Frist Fr“ (CONCEPT §2): things without a day that carry a deadline get a day proposed by one dry
  // run over all of them – computed here, never stored; two chips never claim the same room.
  // A ToDo date still ahead gets its own chip („In ToDos“): such a thing takes no room in the proposal either.
  const todoAhead = (w: (typeof waiting)[number]) =>
    !!w.todoDate && data !== undefined && w.todoDate >= data.today;
  const chipKeys = waiting
    .filter(
      (w) =>
        w.reason !== 'later' && w.reason !== 'excluded' && w.hardDue && w.entry && !todoAhead(w),
    )
    .map((w) => w.itemKey)
    .sort();
  // „Neues automatisch vorschlagen“ (package 6): things without a deadline and without a ToDo date get a chip too,
  // proposed after every deadline thing (a deadline chip's day never changes by the switch).
  const laterKeys = data?.settings.suggestNew
    ? waiting
        .filter(
          (w) =>
            w.reason !== 'later' &&
            w.reason !== 'excluded' &&
            !w.hardDue &&
            !w.todoDate &&
            w.entry &&
            w.of === 1,
        )
        .map((w) => w.itemKey)
        .sort()
    : [];
  const chipSig = data
    ? JSON.stringify([
        data.today,
        chipKeys,
        laterKeys,
        waiting.map((w) => [
          w.itemKey,
          w.hardDue,
          w.minutes,
          w.item?.priority ?? w.entry?.priority,
          w.entry?.earliest,
          w.item?.part,
        ]),
        data.settings,
        board?.days.map((d) => [d.date, d.usable, d.rows.map((r) => [r.unitId, r.minutes])]),
      ])
    : '';
  const [proposals, setProposals] = useState<{ sig: string; days: Record<string, string> }>();
  useEffect(() => {
    if (!chipSig || chipKeys.length + laterKeys.length === 0) return;
    let live = true;
    void proposeUser(chipKeys, laterKeys)
      .catch(() => ({}))
      .then((days) => {
        if (live) setProposals({ sig: chipSig, days });
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chipSig` holds the keys and the days they depend on
  }, [chipSig]);
  const chipOf = (w: (typeof waiting)[number]) => {
    const e = w.entry;
    if (!e) return undefined;
    // Only a proposal for the plan as it is now (a stale one could lay the thing on a day that filled up since).
    // A date the person set in ToDos comes first: its chip, never a proposal over it.
    const proposed =
      (w.hardDue ? !todoAhead(w) : laterKeys.includes(w.itemKey)) && proposals?.sig === chipSig
        ? proposals.days[w.itemKey]
        : undefined;
    if (proposed)
      return (
        <span className={styles.hintRow} data-testid="proposal-chip">
          <span>
            {w.hardDue
              ? tPlanner.chips.proposalDue(dayName(proposed), dayName(w.hardDue))
              : tPlanner.chips.proposal(dayName(proposed))}
          </span>
          <button
            type="button"
            className={styles.textLink}
            aria-label={tPlanner.chips.takeName(w.title, dayName(proposed))}
            onClick={() => void layHere(e, proposed, titles)}
          >
            {tPlanner.chips.take}
          </button>
        </span>
      );
    if (w.todoDate) {
      const when = `${dayName(w.todoDate)} ${formatDay(w.todoDate, 'd.')}`;
      const ahead = data !== undefined && w.todoDate >= data.today;
      return (
        <span className={styles.hintRow} data-testid="todo-chip">
          <span>{tPlanner.chips.inTodos(when)}</span>
          {ahead ? (
            <button
              type="button"
              className={styles.textLink}
              aria-label={tPlanner.chips.placeName(w.title, when)}
              onClick={() => void layHere(e, w.todoDate!, titles)}
            >
              {tPlanner.chips.place}
            </button>
          ) : null}
        </span>
      );
    }
    return undefined;
  };
  /** A thing „Woche vorschlagen“ can give a day: listed by a source, not left out, not laid on a later day. */
  const proposable = (w: (typeof waiting)[number]) =>
    !!w.entry && w.reason !== 'excluded' && w.reason !== 'later';
  // „Auswählen“ in „Noch ohne Tag“ (QA 7 P18): several things onto one day in one move, one undo – as in „Noch offen“.
  // Only things a source lists can be chosen (a row without an entry has nothing to move).
  const waitChosen = noDay.filter((w) => !!w.entry && waitSelected.has(w.unitId));
  const waitEntries = [...new Map(waitChosen.map((w) => [w.itemKey, w.entry!] as const)).values()];
  const endWaitSelection = () => {
    setWaitSelecting(false);
    setWaitSelected(new Set());
  };
  const waitSelectBar = waitSelecting ? (
    waitChosen.length > 0 ? (
      <SelectionBar count={waitEntries.length} onCancel={endWaitSelection}>
        <Button
          onClick={() =>
            setChoice({ kind: 'moveMany', entries: waitEntries, onDone: endWaitSelection })
          }
        >
          {tPlanner.open.moveSelected}
        </Button>
      </SelectionBar>
    ) : (
      <p className={styles.openActions}>
        <Button variant="ghost" onClick={endWaitSelection}>
          {t.actions.cancel}
        </Button>
      </p>
    )
  ) : null;
  const waitSelect =
    !waitSelecting && noDay.filter((w) => !!w.entry).length > 1 ? (
      <button
        type="button"
        className={styles.textLink}
        data-testid="wait-select"
        aria-label={t.planner.wait.selectName}
        onClick={() => {
          openRow.close();
          setWaitSelecting(true);
        }}
      >
        {tPlanner.open.select}
      </button>
    ) : null;
  const waitRows = (list: typeof waiting, selectable = false) => (
    <ItemList>
      {list.map((w) => {
        const reason =
          w.reason === 'excluded'
            ? t.planner.row.excludedState
            : w.reason === 'later'
              ? t.planner.wait.later(`${dayName(w.date!)} ${formatDay(w.date!, 'd.M.')}`)
              : explainWait({ reason: w.reason, bumpedBy: w.bumpedBy }, nameOf);
        const menu = rowMenu(w, undefined, reason);
        return (
          <WaitRow
            key={w.unitId}
            row={w}
            reason={reason}
            why={why === w.unitId}
            menu={menu}
            chip={chipOf(w)}
            draggable={mover(w, menu)}
            {...(selectable && waitSelecting
              ? w.entry
                ? {
                    select: {
                      selected: waitSelected.has(w.unitId),
                      onChange: (on: boolean) =>
                        setWaitSelected((cur) => {
                          const next = new Set(cur);
                          if (on) next.add(w.unitId);
                          else next.delete(w.unitId);
                          return next;
                        }),
                    },
                  }
                : {}
              : { expand: expandOf(w.unitId, w.entry) })}
          />
        );
      })}
    </ItemList>
  );
  // „Von Mo, Di ist noch etwas offen.“ – one calm line on top of today's sheet (inside its card, direction A), never a
  // count (CONCEPT §3).
  const openLineNode =
    shownDay?.isToday && openRows.length > 0 && focus.openLine ? (
      <p className={styles.openLine} data-testid="open-line">
        <span>{openLineText(openRows)}</span>
        <button
          type="button"
          className={styles.textLink}
          onClick={() =>
            setParams(
              (p) => {
                const q = new URLSearchParams(p);
                q.set('tab', 'open');
                return q;
              },
              { replace: true, state: location.state },
            )
          }
        >
          {tPlanner.open.show}
        </button>
      </p>
    ) : null;
  const suggestWeek = (
    <button
      type="button"
      className={styles.textLink}
      data-testid="suggest-week"
      aria-label={t.planner.wait.suggestName}
      onClick={() => void showPreview([{ op: 'replan', reshuffle: false }])}
    >
      {tPlanner.suggest.look}
    </button>
  );
  const laterRows = laterList ?? [];
  const dueToday = data ? dueByToday(noDay, data.today) : 0;
  // The room shows „Noch ohne Tag“ only (QA 7 P15); the groups of later things stay the overview's.
  const waitingBlock = (room ? noDay.length > 0 : waiting.length > 0 || laterRows.length > 0) ? (
    <div className={styles.waiting}>
      {/* „Woche vorschlagen“ (package 6): reachable with the group folded – a dumped pile is two taps from its days
            (the link, then „Übernehmen“ in the preview); nothing moves before that. On the phone the link stands
            inside the open group (the page keeps its height, planner-hub M-3). */}
      {!phone && noDay.some(proposable) ? (
        <p className={styles.waitSuggest}>{suggestWeek}</p>
      ) : null}
      <GroupedList
        listId="planner"
        groups={[
          ...(noDay.length
            ? [
                {
                  // Folded by default (Q4 a); a new id, so an old „closed“ choice is not read as „open“.
                  id: 'wait',
                  defaultClosed: true,
                  label: t.planner.wait.title,
                  count: noDay.length,
                  // „Nichts davon muss heute sein“ only while nothing in it is due today or earlier (QA 8 H2).
                  detail: dueToday > 0 ? t.planner.wait.due(dueToday) : t.planner.wait.calm,
                  // The overload figure once the group is open: neutral text, no tone (CONCEPT §7); on the phone
                  // „Woche vorschlagen“ beside it (the phone's page keeps its height).
                  ...(overflow > 0 || (phone && noDay.some(proposable)) || waitSelect
                    ? {
                        action: (
                          <span className={styles.waitActions}>
                            {overflow > 0 ? (
                              <p className={styles.reason} data-testid="planner-overload">
                                {overloadText(overflow)}
                              </p>
                            ) : null}
                            {phone && noDay.some(proposable) ? suggestWeek : null}
                            {waitSelect}
                          </span>
                        ),
                      }
                    : {}),
                  children: (
                    <>
                      {/* P5 (package 2): one quiet offer under the group's head, money before mail. */}
                      {data?.pileOffer ? (
                        <PileOffer
                          key={data.pileOffer.area}
                          area={data.pileOffer.area}
                          n={data.pileOffer.n}
                        />
                      ) : null}
                      {waitSelectBar}
                      {waitRows(noDay, true)}
                    </>
                  ),
                },
              ]
            : []),
          ...(laidLater.length && !room
            ? [
                {
                  id: 'later',
                  defaultClosed: true,
                  label: t.planner.wait.laterTitle,
                  count: laidLater.length,
                  children: waitRows(laidLater),
                },
              ]
            : []),
          // „Nächste Wochen“ (use case „Tag kippt“): kept for later, not crossed out; back only by his tap.
          ...(laterRows.length && !room
            ? [
                {
                  id: 'nextWeeks',
                  defaultClosed: true,
                  label: tPlanner.keep.laterGroup,
                  count: laterRows.length,
                  detail: tPlanner.keep.laterHint,
                  children: (
                    <ul className={styles.laterList} data-testid="planner-later">
                      {laterRows.map((e) => (
                        <li key={`${e.moduleId}:${e.id}`}>
                          <span>{e.title}</span>
                          <button
                            type="button"
                            className={styles.textLink}
                            aria-label={tPlanner.keep.backName(e.title)}
                            onClick={() => void bringBack(e, titles)}
                          >
                            {tPlanner.keep.back}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  ) : null;

  const previewNode = pending ? (
    <PlanPreview
      data={pending.data}
      nameOf={nameOf}
      busy={busy}
      onApply={() => void apply()}
      onDiscard={discard}
      // QA 7 P11: the four weeks after the plan's days, where there is room again.
      {...(data
        ? {
            onLater: () => {
              discard();
              setView({
                span4: true,
                week: weekOf(addDaysStr(now, Number(data.settings.horizonDays))),
              });
            },
          }
        : {})}
      onSplit={(key) =>
        void showPreview([...pending.ops, { op: 'split', key }], pending.fromField, pending.local)
      }
      // A proposal is looked at, then taken or left („Lassen“); a sentence's preview is discarded.
      {...(pending.fromField ? {} : { discardLabel: tPlanner.suggest.leave })}
    />
  ) : null;
  const previewAbove = previewUp ? <div ref={previewRef}>{previewNode}</div> : null;

  // What the planner understood, or asks back: right under the field it answers (on the phone, where the page has
  // no field, at the top of the column).
  const answer = (
    <div ref={answerRef}>
      {sayLine ? (
        <p className={styles.say} role="status" data-testid="plan-say">
          {sayLine}
        </p>
      ) : null}
      {ask ? (
        <div className={styles.say} role="group" aria-label={tPlanner.say.askLabel}>
          <span>{tPlanner.say.ask(ask.options[0]!.title, ask.options[1]!.title)}</span>
          {ask.options.map((o) => (
            <Button key={o.key} size="sm" onClick={() => void showPreview(ask.ops(o.key), true)}>
              {o.title}
            </Button>
          ))}
        </div>
      ) : null}
      {pending && !previewUp ? previewNode : null}
    </div>
  );

  // The one field: first in the column on the desktop, in the plus's sheet on the phone (QA 7 P6).
  const capture = (inDialog: boolean) => (
    <PlannerField
      line={line}
      kindOf={kindOf}
      onChange={(value) => {
        setText(value);
        setAddError(false);
      }}
      onSubmit={(e, kind) => {
        e.preventDefault();
        void add(kind);
      }}
      reading={reading}
      onAsTask={(text) => {
        // K3: this entry is a plain ToDo; the line is gone for it.
        setPlainFor(text);
        // A plain ToDo: the local model never reads it as an instruction either.
        declinedRef.current = text.trim();
        void add(undefined);
      }}
      quietSubmit={!!pending}
      {...(lead || topicChip
        ? {
            lead: {
              // A2 first, then T11 (hand-off 00 „One slot, an order“).
              chip: (struckFor?: string) => (
                <>
                  {lead ? (
                    <LeadChip
                      lead={lead}
                      today={data?.today ?? today()}
                      onChange={setLead}
                      onRemove={() => {
                        setLead(undefined);
                        addRef.current?.querySelector('input')?.focus({ preventScroll: true });
                      }}
                      {...(struckFor ? { struckFor } : {})}
                    />
                  ) : null}
                  {topicChip ? (
                    <TopicLeadChip
                      title={topicChip.title}
                      onRemove={() => {
                        setTopicChipOff(topicChip.id);
                        addRef.current?.querySelector('input')?.focus({ preventScroll: true });
                      }}
                      {...(struckFor ? { struckFor } : {})}
                    />
                  ) : null}
                </>
              ),
              // Backspace in the empty field: the last chip goes.
              onRemove: () => (topicChip ? setTopicChipOff(topicChip.id) : setLead(undefined)),
            },
          }
        : {})}
      error={addError}
      focusOnOpen={inDialog}
      // In the sheet the dialog's title says the label.
      labelHidden={inDialog}
      // The examples help the first entries; once the week holds things they step back (package 4: the band's row
      // keeps the page's stimulus budget). In the sheet they make room for the lines entered there.
      examples={inDialog ? sheetLog.length === 0 : nothingPlanned}
      formRef={addRef}
      onPastePlan={(pasted) => {
        if (!looksLikePlan(pasted)) return false;
        if (inDialog) setCapturing(false);
        setPasting(pasted);
        return true;
      }}
    />
  );

  return { ...c, answer, capture, openLineNode, previewAbove, thenOpen, waitingBlock };
}

export type BoardWaiting = ReturnType<typeof useBoardWaiting>;
