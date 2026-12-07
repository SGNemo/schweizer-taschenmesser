/**
 * The chat's proposal for the plan (`contributions.chatContext.proposal`): the existing „Plan einfügen“ preview with the
 * chat answer as its text, the confirm button „In den Planer übernehmen“. Nothing is written before that button; it is
 * one undoable action (`applyPaste`), „fest“ things keep today's rules (a move or new length of one is unticked, none
 * goes to later).
 * Mounted by the chat through `core/modules/chatContext` – outside the planner page, so it reads the titles and the
 * days' goals itself.
 */
import { useEffect, useState } from 'react';
import { getMeta } from '@/core/db/metaKv';
import type { ChatProposalProps } from '@/core/modules/types';
import { today } from '@/core/time/now';
import { tPlanner } from '@/strings.planner';
import { dayRepo } from '../repo';
import { LAST_RUN_KEY, type LastRun } from '../run';
import { withoutMarks } from '../chatContext';
import { PasteDialog } from './PasteDialog';

/** The context's own marks („· fest“, „· fällig 9.12.“) a chat may copy back: not part of a title. */
export { withoutMarks };

export default function ChatPasteDialog({ text, onClose }: ChatProposalProps) {
  const [ready, setReady] = useState<{
    titles: Record<string, string>;
    goals: Record<string, string>;
  }>();
  useEffect(() => {
    let live = true;
    const day = today();
    void Promise.all([getMeta<LastRun>(LAST_RUN_KEY), dayRepo.active().toArray()]).then(
      ([last, days]) => {
        if (!live) return;
        setReady({
          titles: { ...last?.titles },
          goals: Object.fromEntries(
            days.flatMap((d) => (d.note && d.date >= day ? [[d.date, d.note]] : [])),
          ),
        });
      },
      () => live && setReady({ titles: {}, goals: {} }),
    );
    return () => {
      live = false;
    };
  }, []);
  if (!ready) return null;
  return (
    <PasteDialog
      initial={withoutMarks(text)}
      goals={ready.goals}
      titles={ready.titles}
      applyLabel={tPlanner.chatAi.apply}
      title={tPlanner.chatAi.reviewTitle}
      fieldLabelHidden
      note={tPlanner.chatAi.lockedStay}
      onClose={(applied) => onClose(applied === true)}
    />
  );
}
