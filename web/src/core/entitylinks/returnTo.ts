import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

/**
 * The way back into the plan (planner day room 4, CONCEPT-LINKS L6; was `invoices/returnTo.ts`, planner hub M-1). The
 * fan's „Ganz öffnen“ appends `from=plan[&day=<YYYY-MM-DD>]` to a thing's route; the module page reads it once, removes
 * it from the URL and points its existing back control (a dialog's close, „Zur Liste“) at that day's room. Both
 * parameters are untrusted input like `?open`: `from` is only a key into this fixed list and `day` only a valid date, so
 * no link can send the person anywhere else. Any other value means „stay“. Nothing is written – no storage, no row.
 */
const RETURN_ROUTES = {
  plan: '/planner',
} as const;

export type ReturnFrom = keyof typeof RETURN_ROUTES;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (v: string | null | undefined): v is string =>
  !!v && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));

/**
 * The in-app route `from` names on the allow-list, else `undefined` (stay on the page). With a valid `day` the plan's
 * route is that day's room.
 */
export function returnRoute(
  from: string | null | undefined,
  day?: string | null,
): string | undefined {
  if (!from || !Object.hasOwn(RETURN_ROUTES, from)) return undefined;
  const base = RETURN_ROUTES[from as ReturnFrom];
  return from === 'plan' && validDay(day) ? `${base}?day=${day}` : base;
}

/**
 * `to` (an app route `/…`) with the way back to the plan: `from=plan`, and `day` when a room is shown. A route that is
 * not the app's own (`//…`, a scheme) is returned unchanged – it never gets the parameters.
 */
export function withReturn(to: string, day?: string | null): string {
  if (!/^\/(?![/\\])/.test(to)) return to;
  const hashAt = to.indexOf('#');
  const hash = hashAt >= 0 ? to.slice(hashAt) : '';
  const path = hashAt >= 0 ? to.slice(0, hashAt) : to;
  const [pathname, query = ''] = path.split('?', 2) as [string, string?];
  const q = new URLSearchParams(query);
  q.set('from', 'plan');
  if (validDay(day)) q.set('day', day);
  else q.delete('day');
  return `${pathname}?${q}${hash}`;
}

/**
 * A module page's read of the way back (L6). Read once when the page mounts; `from` (and its `day`) then leave the URL so
 * a reload or the browser's back does not hand it on – `day` alone is never touched (a page may own a `day` of its
 * own). Returns `take()`: the route back the first time the page closes what it opened from the plan, then `undefined`
 * (a later close stays on the page).
 */
export function usePlanReturn(): () => string | undefined {
  const [params, setParams] = useSearchParams();
  const [route] = useState(() => returnRoute(params.get('from'), params.get('day')));
  const taken = useRef(false);
  const asked = params.get('from') !== null;
  useEffect(() => {
    if (!asked) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (next.get('from') === 'plan') next.delete('day');
        next.delete('from');
        return next;
      },
      { replace: true },
    );
  }, [asked, setParams]);
  return () => {
    if (taken.current || !route) return undefined;
    taken.current = true;
    return route;
  };
}

/**
 * `back()` for a page's existing close or back control (L6): when the page was opened from the plan, the first close
 * returns to that day's room; otherwise nothing happens (the control does what it did).
 */
export function useBackToPlan(): () => void {
  const take = usePlanReturn();
  const navigate = useNavigate();
  return () => {
    const to = take();
    if (to) void navigate(to);
  };
}
