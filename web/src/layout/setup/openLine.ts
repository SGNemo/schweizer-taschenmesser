import { openNames } from '@/core/setup/checklist';
import { t } from '@/strings';

/**
 * „Noch offen: A, B, C und n weitere“: the steps after the first-run questions are named, never counted against a
 * total – the questions' „Frage x von 5“ stays the only measure (QA round 8, E2). Text read at call time.
 */
export function openLine(open: readonly { title: string }[]): string {
  const { names, more } = openNames(open);
  const list = names.join(', ');
  return more > 0 ? t.setup.openNowMore(list, more) : t.setup.openNow(list);
}
