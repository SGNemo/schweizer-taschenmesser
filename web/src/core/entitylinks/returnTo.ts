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
// A real calendar day: `2026-02-31` rolls over in `Date`, so the round trip must give the same string.
const validDay = (v: string | null | undefined): v is string =>
  !!v &&
  ISO.test(v) &&
  !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
  new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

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
  // Not the app's own route, or the planner's own (a pile row): nothing to return from.
  if (!/^\/(?![/\\])/.test(to) || /^\/planner(?:[/?#]|$)/.test(to)) return to;
  const hashAt = to.indexOf('#');
  const hash = hashAt >= 0 ? to.slice(hashAt) : '';
  const path = hashAt >= 0 ? to.slice(0, hashAt) : to;
  const at = path.indexOf('?');
  const pathname = at >= 0 ? path.slice(0, at) : path;
  const query = at >= 0 ? path.slice(at + 1) : '';
  const q = new URLSearchParams(query);
  q.set('from', 'plan');
  if (validDay(day)) q.set('day', day);
  else q.delete('day');
  return `${pathname}?${q}${hash}`;
}

/**
 * A module page's read of the way back (L6). Read once when the page mounts, and armed only when the page was opened
 * with a thing (`open`): „Ganz öffnen“ of a plan row without one (`/fitness`) opens the page, nothing to return from.
 * `from` (and its `day`) then leave the URL so a reload or the browser's back does not hand it on – `day` alone is never
 * touched (a page may own a `day` of its own). `take()` hands the route to the first close, then it is spent;
 * `pending` says it is still there (a back control names the plan while it is).
 */
export function usePlanReturn(): { pending: boolean; take: () => string | undefined } {
  const [params, setParams] = useSearchParams();
  const [route] = useState(() =>
    params.get('open') ? returnRoute(params.get('from'), params.get('day')) : undefined,
  );
  const [taken, setTaken] = useState(false);
  // Spent at once, also for two calls in one tick; the state only redraws a label.
  const spent = useRef(false);
  const asked = params.get('from') !== null;
  // After the page consumed `open` (or had none): `useOpenParam` removes `open` from an older copy of the URL and so
  // brings `from` back once – cleaning before that would be undone. The page is still mounted then, so this never
  // runs after it left.
  const opening = params.get('open') !== null;
  useEffect(() => {
    if (!asked || opening) return;
    setParams(
      (p) => {
        const next = new URLSearchParams(p);
        if (next.get('from') === 'plan') next.delete('day');
        next.delete('from');
        return next;
      },
      { replace: true },
    );
  }, [asked, opening, setParams]);
  return {
    pending: !!route && !taken,
    take: () => {
      if (spent.current || !route) return undefined;
      spent.current = true;
      setTaken(true);
      return route;
    },
  };
}

/**
 * The way back for a page's existing close or back control (L6): `back()` returns to that day's room the first time
 * the page closes what the plan opened; otherwise nothing happens. A push, not a replace: the closing dialog owns the top
 * history entry (`core/shell/backStack`) and steps back from it once closed – a replace would be undone by that step
 * (the back stack skips the marker left behind). `toPlan` is true while it would – a back control then says „Zurück zum Plan“.
 */
export function useBackToPlan(): { back: () => void; toPlan: boolean } {
  const { pending, take } = usePlanReturn();
  const navigate = useNavigate();
  return {
    toPlan: pending,
    back: () => {
      const to = take();
      if (to) void navigate(to);
    },
  };
}
