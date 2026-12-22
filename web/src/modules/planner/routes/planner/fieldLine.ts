/**
 * The line typed in the planner's field, in a store of its own: only what draws the line follows each letter
 * (`PlannerField`), never the board with all its rows. Page state – nothing is stored, it goes with the page.
 */
import { useState } from 'react';
import { createStore, type StoreApi, useStore } from 'zustand';

export interface FieldLine {
  text: string;
  /** K3 made this very line a plain ToDo: it is not read as a kind. */
  plainFor?: string | undefined;
}

export type FieldLineStore = StoreApi<FieldLine>;

export function useFieldLine() {
  const [line] = useState<FieldLineStore>(() => createStore<FieldLine>(() => ({ text: '' })));
  const [setters] = useState(() => ({
    setText: (text: string) => line.setState({ text }),
    /** An entry that was not stored comes back – unless something new was typed meanwhile. */
    giveBack: (text: string) => line.setState((cur) => ({ text: cur.text || text })),
    setPlainFor: (plainFor: string | undefined) => line.setState({ plainFor }),
  }));
  return { line, ...setters };
}

/** Whether something stands in the field; changes with the first and the last letter only. */
export const useHasText = (line: FieldLineStore) => useStore(line, (s) => s.text.trim() !== '');
