import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { EmptyState } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import styles from './mail.module.css';

/** The wide page's reading pane while no mail is open. */
export function PickPane({ shortcuts }: { shortcuts: boolean }) {
  return (
    <div className={styles.pickPane} data-testid="mail-pick">
      <EmptyState title={t.mail.page.pickThread} motif={<SignatureMark id="stamp" size={64} />}>
        {shortcuts ? <p>{tMail.finds.pickKeys}</p> : null}
      </EmptyState>
    </div>
  );
}
