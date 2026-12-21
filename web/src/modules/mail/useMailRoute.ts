import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useUiStore } from '@/stores/ui';
import { tMail } from '@/strings.mail';
import { kindFilterOf } from './kinds';
import { safeThreadId } from './planMail';
import { threadRepo } from './repo';

/** The page's address: folder, search, open thread and filters, plus the one writer that changes them. */
export function useMailRoute() {
  const [params, setParams] = useSearchParams();
  const labelId = params.get('label') ?? 'INBOX';
  const query = params.get('q') ?? '';
  const threadId = params.get('thread');
  const personalOnly = params.get('personal') === '1';
  const kind = kindFilterOf(params.get('kind'));
  // „Wartet auf mich“: the folder entry, or `?view=waiting` (the planner's jump). The address word is read once
  // and removed (it is untrusted input; only this one value means anything), nothing is written.
  const [queueOpen, setQueueOpen] = useState(false);
  const viewParam = params.get('view');
  if (viewParam === 'waiting' && !queueOpen) setQueueOpen(true);
  useEffect(() => {
    if (viewParam === null) return;
    const p = new URLSearchParams(params);
    p.delete('view');
    if (viewParam === 'waiting') p.delete('q');
    setParams(p, { replace: true });
  }, [viewParam, params, setParams]);

  function update(next: Record<string, string | null>) {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v === null || v === '') p.delete(k);
      else p.set(k, v);
    }
    setParams(p);
  }

  return {
    params,
    setParams,
    labelId,
    query,
    threadId,
    personalOnly,
    kind,
    queueOpen,
    setQueueOpen,
    update,
  };
}

/**
 * `?open=<threadId>` (a link back from a ToDo or the planner) is untrusted: a plain id, and only a
 * thread this account has in its cache, is opened; anything else is dropped without a request.
 */
export function useOpenLink(
  params: URLSearchParams,
  setParams: ReturnType<typeof useSearchParams>[1],
  openAccountKey: string | undefined,
) {
  const openParam = params.get('open');
  // The setter changes with every parameter change; the lookup must not restart for that.
  const setParamsRef = useRef(setParams);
  useEffect(() => {
    setParamsRef.current = setParams;
  });
  useEffect(() => {
    if (openParam === null || !openAccountKey) return;
    const id = safeThreadId(openParam);
    // A newer link or account wins: the answer of an older lookup is dropped (no second toast, no
    // overwrite of parameters set in the meantime).
    let alive = true;
    void (async () => {
      const known = id ? await threadRepo.get(`${openAccountKey}|${id}`) : undefined;
      if (!alive) return;
      // Not on this device (another device's entry, an old cache): say so instead of a silent inbox.
      // A malformed value is dropped without a word: it names no mail.
      if (!known && id) useUiStore.getState().toast(tMail.plan.notHere);
      setParamsRef.current(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (p.get('open') !== openParam) return p;
          p.delete('open');
          if (known) p.set('thread', id!);
          return p;
        },
        { replace: true },
      );
    })();
    return () => {
      alive = false;
    };
  }, [openParam, openAccountKey]);
}
