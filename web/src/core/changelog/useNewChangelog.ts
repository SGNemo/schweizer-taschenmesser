import { useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import tokenData from 'virtual:changelog-token';
import { tokenFor } from './token';
import { SEEN_EVENT, isUnread, loadHint, loadSeen } from './seen';

/**
 * True while there are changes of this build the user has not opened yet (and the quiet "new" mark is
 * on). Reads only the tiny embedded token data (never the full changelog, which loads only when the patch notes
 * are opened) and device-local `_meta`; any failure means "nothing new".
 */
export function useNewChangelog(): boolean {
  const [fresh, setFresh] = useState(false);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      try {
        const [version, seen, hint] = await Promise.all([
          getPlatform().app.version(),
          loadSeen(),
          loadHint(),
        ]);
        if (alive) setFresh(hint && isUnread(seen, tokenFor(tokenData, version)));
      } catch {
        if (alive) setFresh(false);
      }
    };
    void check();
    window.addEventListener(SEEN_EVENT, check);
    return () => {
      alive = false;
      window.removeEventListener(SEEN_EVENT, check);
    };
  }, []);
  return fresh;
}
