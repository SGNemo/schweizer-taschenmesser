import { tMail } from '@/strings.mail';
import { Button } from '@/ui';
import styles from './mail.module.css';

/** „Beantwortet? · Erledigt“: a question, never a claim; the one verb ticks the ToDo off (with undo). */
export function AnsweredLine({ title, onDone }: { title: string; onDone: () => void }) {
  return (
    <p className={styles.invoiceLine} data-testid="mail-answered">
      <span className={styles.invoiceText}>{tMail.answered.question}</span>
      <Button size="sm" variant="ghost" aria-label={tMail.answered.doneFor(title)} onClick={onDone}>
        {tMail.answered.done}
      </Button>
    </p>
  );
}
