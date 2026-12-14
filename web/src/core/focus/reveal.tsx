import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useHideValues } from './hideValues';

/**
 * "Werte ausblenden", one reveal per view: a page (the module frame) or a card of the overview is one `RevealScope`.
 * One tap on any placeholder inside it shows every amount of that scope until the view is left or "Wieder ausblenden"
 * is pressed (no timer: one more stimulus). Outside a scope each placeholder reveals only itself.
 */
interface Reveal {
  /** id of the control that revealed the scope (it alone offers "Wieder ausblenden"); `undefined` = hidden. */
  by: string | undefined;
  set: (by: string | undefined) => void;
}

const RevealContext = createContext<Reveal | null>(null);

/** `resetKey`: the scope hides again when it changes (the path of a page). */
export function RevealScope({ resetKey, children }: { resetKey?: string; children: ReactNode }) {
  const [state, setState] = useState<{ key?: string; by?: string }>({ key: resetKey });
  // Derived reset while rendering (not an effect): a new view never paints one frame with the old reveal.
  const current = state.key === resetKey ? state : { key: resetKey, by: undefined };
  if (current !== state) setState(current);
  const set = useCallback((by: string | undefined) => setState({ key: resetKey, by }), [resetKey]);
  const value = useMemo(() => ({ by: current.by, set }), [current.by, set]);
  return <RevealContext.Provider value={value}>{children}</RevealContext.Provider>;
}

/**
 * The reveal of the nearest scope (or of this control alone): `revealed`, `reveal()`, `rehide()` and `owner` (this
 * control revealed it, so it shows "Wieder ausblenden").
 */
export function useReveal() {
  const scope = useContext(RevealContext);
  const id = useId();
  const [own, setOwn] = useState(false);
  const revealed = scope ? scope.by !== undefined : own;
  // The control that revealed the scope alone offers "Wieder ausblenden": when it goes (another tab, a closed sheet),
  // the view it was part of is left, so the scope hides again; never a reveal without a way back.
  const latest = useRef(scope);
  useEffect(() => {
    latest.current = scope;
  });
  useEffect(
    () => () => {
      if (latest.current?.by === id) latest.current.set(undefined);
    },
    [id],
  );
  return {
    revealed,
    owner: scope ? scope.by === id : own,
    reveal: () => (scope ? scope.set(id) : setOwn(true)),
    rehide: () => (scope ? scope.set(undefined) : setOwn(false)),
  };
}

/**
 * `true` while amounts must not be shown here: the setting is on (or still loading) and the scope is not revealed.
 * Every amount of the money pages, cards, charts and calendar rows reads this (`ui/Amount`, `useAmountMask`,
 * `ui/charts`).
 */
export function useValuesMasked(): boolean {
  const hide = useHideValues();
  const scope = useContext(RevealContext);
  return hide && !(scope && scope.by !== undefined);
}
