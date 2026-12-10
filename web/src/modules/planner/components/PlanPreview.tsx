import { dayName } from '@/core/plan/explain';
import type { MoveReason, PlanDiff, PlanResult } from '@/core/plan/types';
import { t } from '@/strings';
import { Button, GroupedList, ItemList, ItemRow, type GroupedListGroup } from '@/ui';
import styles from '../routes/planner.module.css';
import { tPlanner } from '@/strings.planner';

export interface PreviewData {
  /** What the sentence asks for, one calm line each („Do ist frei.“). */
  lines: string[];
  /** Where the reading came from when it was not the rules („Vom lokalen Modell gelesen – bitte prüfen.“). */
  note?: string;
  /** No counts beside the groups („Rest verteilen“ never counts what was left). */
  noCounts?: boolean;
  /** Item key → its deadline ('YYYY-MM-DD'): a move past it says so (C5, CHECK-1-3). */
  dues?: Readonly<Record<string, string>>;
  /** Keys of `dues` that are a ToDo's own date (QA 8 H2): said „nach dem Fälligkeitstag“, never „Frist“. */
  soft?: ReadonlySet<string>;
  diff: PlanDiff;
  /**
   * „Woche vorschlagen“ (package 6): the handed-over things the proposal finds no day for – `tooLong` when no day
   * holds it in one piece, which offers „In Teile aufteilen …“.
   */
  noDay?: readonly { key: string; title: string; tooLong: boolean }[];
}

/**
 * What a proposal finds no day for (package 6): every thing with a unit that stays without a day – a unit placed
 * after its deadline has a day and is not listed. `tooLong`: a whole thing no day holds in one piece, which offers
 * „In Teile aufteilen …“.
 */
export function noDayOf(
  result: Pick<PlanResult, 'unplaced' | 'assignments'>,
  titleOf: (key: string) => string,
): NonNullable<PreviewData['noDay']> {
  const placed = new Set(result.assignments.map((a) => a.id));
  const out = new Map<string, { key: string; title: string; tooLong: boolean }>();
  for (const u of result.unplaced) {
    if (u.date !== undefined || placed.has(u.id)) continue;
    const seen = out.get(u.itemKey);
    out.set(u.itemKey, {
      key: u.itemKey,
      title: titleOf(u.itemKey),
      tooLong: (seen?.tooLong ?? false) || (u.reason === 'too-long' && u.of === 1),
    });
  }
  return [...out.values()];
}

/** The deadline a move from `from` to `to` crosses, else `undefined` (unit id `<module>:<id>#<k>`). */
export function pastDue(
  unitId: string,
  from: string,
  to: string,
  dues: Readonly<Record<string, string>> | undefined,
): string | undefined {
  const due = dues?.[unitId.slice(0, unitId.lastIndexOf('#'))];
  return due && from <= due && to > due ? due : undefined;
}

/** The cause of a move in the preview: who took the room, the part it follows, or the day's time. */
function cause(
  m: { reason: MoveReason; by?: string[] },
  nameOf: (unitId: string) => string,
): string | undefined {
  const r = t.planner.reasons;
  switch (m.reason) {
    case 'bumped':
      return r.bumped(m.by?.length ? m.by.map(nameOf).join(', ') : r.others);
    case 'after-part':
      return r['after-part'](m.by?.[0] ? nameOf(m.by[0]) : r.others);
    case 'capacity':
      return r.capacity;
    case 'pulled':
      return tPlanner.preview.earlier;
    case 'carried':
      return tPlanner.preview.later;
    case 'pinned':
      return r.pinned;
    case 'done':
      return undefined;
  }
}

/**
 * The preview before any write (CONCEPT §6c): what the sentence asks for, then the diff – moved (with
 * the cause), new, waits – and „Übernehmen“ / „Verwerfen“. Nothing is stored until „Übernehmen“; the
 * toast after it carries the undo. Opened only by the user's own sentence or ⋯ action.
 */
export function PlanPreview({
  data,
  nameOf,
  busy,
  onApply,
  onDiscard,
  discardLabel,
  onSplit,
  onLater,
}: {
  data: PreviewData;
  nameOf: (unitId: string) => string;
  busy?: boolean;
  onApply: () => void;
  onDiscard: () => void;
  /** „Zurück“ where the preview is a step of a sheet („Tage einteilen“); „Verwerfen“ otherwise. */
  discardLabel?: string;
  /** „In Teile aufteilen …“ of a thing too long for any day: the proposal again with that thing in parts. */
  onSplit?: (key: string) => void;
  /** QA 7 P11: an empty proposal points at the weeks after the plan's days (the four-week view). */
  onLater?: () => void;
}) {
  const p = tPlanner.preview;
  const pastDueText = (unitId: string, due: string) =>
    data.soft?.has(unitId.slice(0, unitId.lastIndexOf('#')))
      ? p.pastDueSoft(dayName(due))
      : p.pastDue(dayName(due));
  const moved = data.diff.moved;
  const added = data.diff.added;
  const waits = data.diff.removed.filter((r) => r.reason !== 'done');
  // QA 7 P11: nothing moves, nothing is added, only things stay without a day – no „Übernehmen“ for nothing.
  // Only where the caller offers the later weeks (the week proposal), and only for want of room (a thing too long for
  // any day keeps „In Teile aufteilen …“).
  const empty =
    !!onLater &&
    moved.length === 0 &&
    added.length === 0 &&
    waits.length === 0 &&
    !!data.noDay?.some((n) => !n.tooLong);
  const groups: GroupedListGroup[] = [
    ...(moved.length
      ? [
          {
            id: 'moved',
            label: p.moved,
            count: moved.length,
            countHidden: data.noCounts === true,
            children: (
              <ItemList>
                {moved.map((m) => {
                  // A move past the deadline names it instead of the day's time: nothing moves silently.
                  const due = pastDue(m.id, m.from, m.to, data.dues);
                  return (
                    <ItemRow
                      key={m.id}
                      title={nameOf(m.id)}
                      titleFull
                      meta={(due ? pastDueText(m.id, due) : cause(m, nameOf)) || undefined}
                      // Direction A: the move as a chip at the row's end („Mo → Fr“).
                      end={
                        <span className={styles.chipMove}>
                          {p.move(dayName(m.from), dayName(m.to))}
                        </span>
                      }
                    />
                  );
                })}
              </ItemList>
            ),
          },
        ]
      : []),
    ...(added.length
      ? [
          {
            id: 'added',
            label: p.added,
            count: added.length,
            countHidden: data.noCounts === true,
            children: (
              <ItemList>
                {added.map((a) => {
                  // QA 8 H2: a thing laid after its deadline says so – the one calm line, no colour.
                  const due = data.dues?.[a.id.slice(0, a.id.lastIndexOf('#'))];
                  return (
                    <ItemRow
                      key={a.id}
                      title={nameOf(a.id)}
                      titleFull
                      meta={due && a.to > due ? pastDueText(a.id, due) : undefined}
                      end={<span className={styles.chipMove}>{dayName(a.to)}</span>}
                    />
                  );
                })}
              </ItemList>
            ),
          },
        ]
      : []),
    ...(waits.length
      ? [
          {
            id: 'waits',
            label: p.waits,
            count: waits.length,
            countHidden: data.noCounts === true,
            children: (
              <ItemList>
                {waits.map((w) => (
                  <ItemRow
                    key={w.id}
                    title={nameOf(w.id)}
                    titleFull
                    meta={[p.from(dayName(w.from)), cause(w, nameOf)].filter(Boolean).join(' · ')}
                  />
                ))}
              </ItemList>
            ),
          },
        ]
      : []),
    ...(data.noDay?.length
      ? [
          {
            id: 'noDay',
            label: p.noDay,
            count: data.noDay.length,
            countHidden: data.noCounts === true,
            children: (
              <ItemList>
                {data.noDay.map((n) => (
                  <ItemRow
                    key={n.key}
                    title={n.title}
                    titleFull
                    meta={n.tooLong ? p.tooLong : undefined}
                    actions={
                      n.tooLong && onSplit ? (
                        <Button
                          variant="ghost"
                          aria-label={p.splitName(n.title)}
                          onClick={() => onSplit(n.key)}
                          disabled={busy}
                          data-testid="preview-split"
                        >
                          {p.split}
                        </Button>
                      ) : undefined
                    }
                    controls="always"
                  />
                ))}
              </ItemList>
            ),
          },
        ]
      : []),
  ];
  return (
    <section className={styles.preview} aria-label={p.label} data-testid="plan-preview">
      {data.note ? <p className={styles.previewNote}>{data.note}</p> : null}
      {data.lines.map((line) => (
        <p key={line} className={styles.previewLine}>
          {line}
        </p>
      ))}
      {groups.length > 0 ? (
        <GroupedList listId="planner-preview" groups={groups} />
      ) : (
        <p className={styles.capacity}>{p.nothing}</p>
      )}
      {empty ? <p className={styles.previewLine}>{p.full}</p> : null}
      {empty ? (
        <div className={styles.previewActions}>
          <Button variant="secondary" onClick={onLater} disabled={busy} data-autofocus>
            {p.laterWeeks}
          </Button>
          <Button variant="ghost" onClick={onDiscard} disabled={busy}>
            {p.close}
          </Button>
        </div>
      ) : (
        <div className={styles.previewActions}>
          <Button variant="primary" onClick={onApply} disabled={busy} data-autofocus>
            {p.apply}
          </Button>
          <Button variant="ghost" onClick={onDiscard} disabled={busy}>
            {discardLabel ?? p.discard}
          </Button>
        </div>
      )}
    </section>
  );
}
