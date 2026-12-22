/**
 * PlannerBoard, stage: „Noch ohne Tag“ with its proposals and selection, the open line, the preview, the answer and the field.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { dayName, explainWait } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, SelectionBar, GroupedList, ItemList } from '@/ui';
import { bringBack } from '../../actions';
import { dueByToday } from '../../board';
import { WaitRow } from '../../components/ThingRow';
import { PileOffer } from '../../components/PileOffer';
import { LeadChip, TopicLeadChip } from '../../components/LeadChip';
import { looksLikePlan } from '../../pastePlan';
import { openLineText } from '../../openLine';
import { PlanPreview } from '../../components/PlanPreview';
import { overloadText } from '../../overload';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { useProposals } from './useProposals';
import { waitChip } from './waitChip';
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
    sheetLog,
    showPreview,
    shownDay,
    thenStored,
    titles,
    topicChip,
    waitPick,
    waiting,
    weekOf,
    why,
  } = c;

  // „Danach“ is folded on the phone and open on the desktop until the user says otherwise (device-local).
  const thenOpen = thenStored ?? !phone;

  // Things laid on a day the board does not show yet have a day – they get their own small group, not „Noch ohne Tag“.
  const noDay = waiting.filter((w) => w.reason !== 'later');
  const laidLater = waiting.filter((w) => w.reason === 'later');
  const proposedDay = useProposals(data, waiting);
  /** A thing „Woche vorschlagen“ can give a day: listed by a source, not left out, not laid on a later day. */
  const proposable = (w: (typeof waiting)[number]) =>
    !!w.entry && w.reason !== 'excluded' && w.reason !== 'later';
  // „Auswählen“ in „Noch ohne Tag“ (QA 7 P18): several things onto one day in one move, one undo – as in „Noch offen“.
  // Only things a source lists can be chosen (a row without an entry has nothing to move).
  const waitChosen = noDay.filter((w) => !!w.entry && waitPick.chosen.has(w.unitId));
  const waitEntries = [...new Map(waitChosen.map((w) => [w.itemKey, w.entry!] as const)).values()];
  const waitSelectBar = waitPick.on ? (
    waitChosen.length > 0 ? (
      <SelectionBar count={waitEntries.length} onCancel={waitPick.end}>
        <Button
          onClick={() =>
            setChoice({ kind: 'moveMany', entries: waitEntries, onDone: waitPick.end })
          }
        >
          {tPlanner.open.moveSelected}
        </Button>
      </SelectionBar>
    ) : (
      <p className={styles.openActions}>
        <Button variant="ghost" onClick={waitPick.end}>
          {t.actions.cancel}
        </Button>
      </p>
    )
  ) : null;
  const waitSelect =
    !waitPick.on && noDay.filter((w) => !!w.entry).length > 1 ? (
      <button
        type="button"
        className={styles.textLink}
        data-testid="wait-select"
        aria-label={t.planner.wait.selectName}
        onClick={() => {
          openRow.close();
          waitPick.start();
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
            chip={waitChip(w, proposedDay(w), data?.today, titles)}
            draggable={mover(w, menu)}
            {...(selectable && waitPick.on
              ? w.entry
                ? {
                    select: {
                      selected: waitPick.chosen.has(w.unitId),
                      onChange: (on: boolean) => waitPick.toggle(w.unitId, on),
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
