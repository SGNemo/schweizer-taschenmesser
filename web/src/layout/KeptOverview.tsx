import { Activity, useContext, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { UNSAFE_LocationContext, UNSAFE_RouteContext } from 'react-router';
import { pinSharedQueries } from '@/core/modules/sharedQuery';
import { OverviewShownContext } from '@/home/shown';
import { useKeptScroll } from './useKeptScroll';

/**
 * The overview, kept mounted once it has been shown and hidden while a module is open (`AppShell.tsx`): the way back
 * finds its cards, their DOM and state, instead of building the whole page up again (docs/perf/FEEL-2026-12.md).
 *
 * Hidden is React's `<Activity mode="hidden">`: the DOM stays (`display: none`), effects are cleaned up (live queries,
 * observers, listeners and timers stop) and run again when it is shown. Three things on top:
 * - Hiding takes two commits before one paint: first the page heading stops being one (`OverviewShownContext`, rendered
 *   at once while the subtree is still visible), then the subtree is hidden. A hidden subtree only renders later, at
 *   idle priority, so in one commit the heading would stay an `h1` beside the module's for a while.
 * - The router's location and route are held while hidden, and the hidden subtree is one unchanged element.
 * - The scroll position is the overview's own (`useKeptScroll`).
 * - Its shared queries are pinned while hidden (`pinSharedQueries`): they do not end after the two-minute linger, so
 *   the way back is as quick after an hour in a module as after a look into one.
 */
export function KeptOverview({ shown, children }: { shown: boolean; children: ReactNode }) {
  const [hidden, setHidden] = useState(!shown);
  // Second commit of a hide, before the paint (a state update in a layout effect renders synchronously).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- the second commit is the point (see above)
  useLayoutEffect(() => setHidden(!shown), [shown]);
  // Pinned in the first commit of a hide, while the overview still holds its queries (the second commit releases them).
  useLayoutEffect(() => (shown ? undefined : pinSharedQueries()), [shown]);
  useKeptScroll(shown);
  // The router's location and route of the last render while shown, held while hidden. Every navigation in a module
  // gives the router contexts new values, and each `Link` and `useNavigate` of the hidden overview would render again
  // (about 1100 components per module switch). Hidden, nothing there can be clicked; shown again, it gets the current
  // values in the same render. Read here, outside `<Activity>`, so the hidden subtree does not render either.
  const location = useContext(UNSAFE_LocationContext);
  const route = useContext(UNSAFE_RouteContext);
  const [held, setHeld] = useState({ location, route });
  if (shown && (held.location !== location || held.route !== route)) setHeld({ location, route });
  const routerLocation = shown ? location : held.location;
  const routerRoute = shown ? route : held.route;
  const mode = shown || !hidden ? 'visible' : 'hidden';
  // The same element while nothing above changes: between two module pages React skips the hidden subtree outright
  // (a new element would schedule an idle-priority render and commit of it on every switch).
  return useMemo(
    () => (
      <Activity mode={mode}>
        <OverviewShownContext.Provider value={shown}>
          <UNSAFE_LocationContext.Provider value={routerLocation}>
            <UNSAFE_RouteContext.Provider value={routerRoute}>
              {children}
            </UNSAFE_RouteContext.Provider>
          </UNSAFE_LocationContext.Provider>
        </OverviewShownContext.Provider>
      </Activity>
    ),
    [mode, shown, routerLocation, routerRoute, children],
  );
}
