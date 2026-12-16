/**
 * Android: the buttons of an answerable reminder („Erledigt“, „+15 Min“ on a planner time) open the app; the
 * share-intent plugin keeps each tap until the page takes it. Taken at start and whenever the app comes back to
 * the foreground, then answered like the same buttons in the app (`answer.ts`).
 */
import type { NoticeAnswer, ShareService } from '@/core/platform/types';
import { answerDone, answerLater } from './answer';

export async function applyNoticeAnswers(answers: readonly NoticeAnswer[]): Promise<void> {
  // Two taps on one reminder (two devices' shades, a double tap) answer it once.
  const seen = new Set<string>();
  for (const a of answers) {
    if (seen.has(a.key)) continue;
    seen.add(a.key);
    const n = { key: a.key, ownAnswer: true as const };
    if (a.answer === 'done') await answerDone(n);
    else await answerLater({ ...n, title: '' }, '15min');
  }
}

/** Starts watching; returns the stop function. No-op where the platform has no reminder buttons. */
export function watchNoticeAnswers(share: ShareService): () => void {
  const take = share.takeAnswers?.bind(share);
  if (!take) return () => undefined;
  let alive = true;
  const check = () => {
    void take()
      .then((answers) => (alive && answers.length > 0 ? applyNoticeAnswers(answers) : undefined))
      .catch((e: unknown) => console.error('[notifications] notice answer failed', e));
  };
  const onVisible = () => {
    if (document.visibilityState === 'visible') check();
  };
  check();
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    alive = false;
    document.removeEventListener('visibilitychange', onVisible);
  };
}
