import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { Button, EmptyState } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import type { KindFilter } from '../kinds';
import type { WaitingRule } from '../queue';

/** An empty list says why in words (queue, search, filter, folder), with the way back when a filter hides all. */
export function ListEmpty({
  inQueue,
  waitingRule,
  query,
  filteredOut,
  kind,
  onClearFilter,
}: {
  inQueue: boolean;
  waitingRule: WaitingRule;
  query: string;
  /** The filter hides every mail loaded so far. */
  filteredOut: boolean;
  kind: KindFilter | undefined;
  onClearFilter: () => void;
}) {
  return (
    <EmptyState
      title={
        inQueue
          ? waitingRule === 'off'
            ? tMail.queue.off
            : tMail.queue.empty
          : query
            ? t.mail.page.emptySearch
            : filteredOut
              ? kind === 'invoice'
                ? tMail.kind.emptyInvoice
                : kind === 'newsletter'
                  ? tMail.kind.emptyNewsletter
                  : tMail.plan.emptyPersonal
              : t.mail.page.empty
      }
      testId="mail-empty"
      motif={<SignatureMark id="stamp" size={64} />}
    >
      {filteredOut ? (
        <Button onClick={onClearFilter}>
          {kind ? tMail.kind.clear : tMail.plan.clearPersonal}
        </Button>
      ) : null}
    </EmptyState>
  );
}
