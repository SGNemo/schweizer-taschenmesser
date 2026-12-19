import type { MailAccountRef } from '@/core/mail/types';
import { tMail } from '@/strings.mail';
import type { ComposeState } from '../composeState';
import { ComposeDialog } from './ComposeDialog';
import { PendingSendBar } from './PendingSendBar';

export interface ComposeOpen {
  state: ComposeState;
  title: string;
  account: MailAccountRef;
}

/** The pending-send bar and the compose window while one is open. */
export function MailWriteUi({
  compose,
  setCompose,
}: {
  compose: ComposeOpen | undefined;
  setCompose: (next: ComposeOpen | undefined) => void;
}) {
  return (
    <>
      <PendingSendBar
        onReopen={(state, acc) =>
          setCompose({ state, title: tMail.write.compose.titleNew, account: acc })
        }
      />
      {compose ? (
        <ComposeDialog
          account={compose.account}
          initial={compose.state}
          title={compose.title}
          onClose={() => setCompose(undefined)}
        />
      ) : null}
    </>
  );
}
