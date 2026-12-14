import { useCallback, useEffect, useRef, useState } from 'react';
import { ConnectorError } from '@/core/connectors/types';
import { mailThreads } from '@/core/mail/service';
import type { MailAccountRef, MailErrorCode } from '@/core/mail/types';
import type { MailThreadSummary } from '@/core/mail/types';
import { DEMO_ACCOUNT, lastFromMe, loadThreads, saveThreads, type CachedThreadView } from './cache';

export interface MailboxState {
  threads: CachedThreadView[];
  loading: boolean;
  error?: MailErrorCode;
  /** The list shown is the saved state because the network call failed. */
  fromCache: boolean;
  hasMore: boolean;
  loadMore: () => void;
  reload: () => void;
  /** Bumped by `reload` (the search on this device runs again with it). */
  tick: number;
}

const codeOf = (e: unknown): MailErrorCode =>
  e instanceof ConnectorError &&
  (e.code === 'expired' || e.code === 'denied' || e.code === 'rate-limited')
    ? e.code
    : 'network';

interface Loaded {
  /** Which request this state answers; anything else is stale and shows as "loading". */
  req: string;
  threads: CachedThreadView[];
  loading: boolean;
  error?: MailErrorCode;
  fromCache: boolean;
  next?: string;
}

/** A fetched header as the list shows it: the „last message is mine“ flag is read here (the list path) only. */
const view = (t: MailThreadSummary): CachedThreadView => ({
  ...t,
  demo: false,
  ...(lastFromMe(t) ? { lastFromMe: true as const } : {}),
});

const fresh = (req: string): Loaded => ({ req, threads: [], loading: true, fromCache: false });

/**
 * Threads of one account for a label or a search. The saved headers show first (a label view, no search),
 * then the service answers and replaces them. Searches are never saved.
 */
export function useMailbox(
  account: MailAccountRef | undefined,
  labelId: string,
  query: string,
): MailboxState {
  const [tick, setTick] = useState(0);
  const key = account?.key;
  const q = query.trim();
  const req = `${key}|${labelId}|${q}|${tick}`;
  const [state, setState] = useState<Loaded>(() => fresh(req));
  const current = state.req === req ? state : fresh(req);
  // The account list re-emits new objects for the same account (a token refresh, a settings write):
  // the list hangs on the key, so pages loaded with „mehr laden“ stay.
  const accountRef = useRef(account);
  useEffect(() => {
    accountRef.current = account;
  });

  useEffect(() => {
    const account = accountRef.current;
    if (!account) return;
    let alive = true;
    const set = (patch: Partial<Loaded>) =>
      alive && setState((old) => ({ ...(old.req === req ? old : fresh(req)), ...patch }));
    void (async () => {
      const cached = q ? [] : await loadThreads(account.key, { labelId, limit: 200 });
      set({ threads: cached });
      if (account.key === DEMO_ACCOUNT) return set({ loading: false });
      try {
        const page = await mailThreads(account, {
          query: q || undefined,
          labelIds: !q && labelId ? [labelId] : undefined,
        });
        if (!q) await saveThreads(account.key, page.threads, { list: true });
        set({
          threads: page.threads.map(view),
          next: page.nextPageToken,
          loading: false,
          error: undefined,
          fromCache: false,
        });
      } catch (e) {
        set({ error: codeOf(e), fromCache: cached.length > 0, loading: false });
      }
    })();
    return () => {
      alive = false;
    };
  }, [key, labelId, q, req]);

  const loadMore = useCallback(() => {
    if (!account || !current.next) return;
    const pageToken = current.next;
    setState((old) => ({ ...old, loading: true }));
    void mailThreads(account, {
      query: q || undefined,
      labelIds: !q && labelId ? [labelId] : undefined,
      pageToken,
    })
      .then(async (page) => {
        if (!q) await saveThreads(account.key, page.threads, { list: true });
        setState((old) =>
          old.req !== req
            ? old
            : {
                ...old,
                threads: [...old.threads, ...page.threads.map(view)],
                next: page.nextPageToken,
                loading: false,
              },
        );
      })
      .catch((e: unknown) =>
        setState((old) => (old.req !== req ? old : { ...old, error: codeOf(e), loading: false })),
      );
  }, [account, labelId, q, req, current.next]);

  return {
    threads: current.threads,
    loading: current.loading,
    error: current.error,
    fromCache: current.fromCache,
    hasMore: current.next !== undefined,
    loadMore,
    reload: () => setTick((n) => n + 1),
    tick,
  };
}
