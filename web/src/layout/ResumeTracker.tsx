import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { markAway, recordContext } from '@/core/focus/context';
import { now } from '@/core/time/now';
import { logError } from '@/core/diagnostics/logError';

/** Headless: remembers the current place for "Woran war ich?" and marks when the app is left. */
export function ResumeTracker() {
  const { pathname, search } = useLocation();

  useEffect(() => {
    // The page title is rendered a moment after the route changes.
    const id = setTimeout(
      () =>
        void recordContext(
          pathname + search,
          // The first shown one: the overview stays mounted, hidden, while a module is open (AppShell).
          Array.from(document.querySelectorAll('main h1')).find(
            (h) => h.getClientRects().length > 0,
          )?.textContent ?? '',
        ).catch(logError('resume')),
      400,
    );
    return () => clearTimeout(id);
  }, [pathname, search]);

  useEffect(() => {
    const leave = () => {
      if (document.visibilityState === 'hidden') void markAway(now()).catch(logError('resume'));
    };
    const gone = () => void markAway(now()).catch(logError('resume'));
    document.addEventListener('visibilitychange', leave);
    window.addEventListener('pagehide', gone);
    return () => {
      document.removeEventListener('visibilitychange', leave);
      window.removeEventListener('pagehide', gone);
    };
  }, []);

  return null;
}
