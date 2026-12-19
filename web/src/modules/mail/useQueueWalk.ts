import { useState } from 'react';
import { useUiStore } from '@/stores/ui';
import { tMail } from '@/strings.mail';
import type { CachedThreadView } from './cache';

/** Walking through the queue one mail at a time (the step bar above the open mail). */
export function useQueueWalk(
  waiting: CachedThreadView[],
  inQueue: boolean,
  threadId: string | null,
  update: (next: Record<string, string | null>) => void,
) {
  const [walking, setWalking] = useState(false);
  if (walking && !inQueue) setWalking(false);
  const walkIndex = walking && threadId ? waiting.findIndex((th) => th.id === threadId) : -1;
  /** The next mail of the walk after the open one (the list is read before a mark changes it). */
  const walkOn = (from: number, marked: boolean) => {
    const next = waiting[from + 1];
    if (next) return update({ thread: next.id });
    setWalking(false);
    update({ thread: null });
    // After a mark its undo notice stays (one notice at a time); the end of the walk speaks for itself then.
    if (!marked) useUiStore.getState().toast(tMail.queue.walkEnd);
  };
  return { setWalking, walkIndex, walkOn };
}
