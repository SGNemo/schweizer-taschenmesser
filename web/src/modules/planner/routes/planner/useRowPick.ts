/** The selections of the planner page („Auswählen“, „Nur das hier …“): which rows are ticked. Page state only. */
import { useState } from 'react';

const ticked = (cur: ReadonlySet<string>, id: string, on: boolean) => {
  const next = new Set(cur);
  if (on) next.add(id);
  else next.delete(id);
  return next;
};
const NONE: ReadonlySet<string> = new Set();

/** „Auswählen“ in a list: on or off, and the unit ids chosen. */
export function useRowPick() {
  const [on, setOn] = useState(false);
  const [chosen, setChosen] = useState(NONE);
  return {
    on,
    chosen,
    start: () => setOn(true),
    end: () => {
      setOn(false);
      setChosen(NONE);
    },
    toggle: (id: string, to: boolean) => setChosen((cur) => ticked(cur, id, to)),
    /** A group's „Alle“. */
    add: (ids: readonly string[]) => setChosen((cur) => new Set([...cur, ...ids])),
  };
}

/**
 * The selection on a day sheet: „Auswählen“ (the ticked rows move) or, with `keeping`, „Nur das hier …“ (they stay and
 * the rest moves). `onChange` runs with every start and end.
 */
export function useDayPick(onChange: () => void) {
  const [{ date, keeping, chosen }, setPick] = useState<{
    date?: string;
    keeping: boolean;
    chosen: ReadonlySet<string>;
  }>({ keeping: false, chosen: NONE });
  return {
    /** The day it stands on; `undefined` while nothing is being chosen. */
    date,
    keeping,
    chosen,
    start: (on: string, keep = false, ids: Iterable<string> = []) => {
      setPick({ date: on, keeping: keep, chosen: new Set(ids) });
      onChange();
    },
    end: () => {
      setPick({ keeping: false, chosen: NONE });
      onChange();
    },
    toggle: (id: string, to: boolean) =>
      setPick((cur) => ({ ...cur, chosen: ticked(cur.chosen, id, to) })),
    choose: (ids: Iterable<string>) => setPick((cur) => ({ ...cur, chosen: new Set(ids) })),
  };
}
