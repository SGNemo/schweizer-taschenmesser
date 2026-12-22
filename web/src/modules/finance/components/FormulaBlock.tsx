/**
 * "So entsteht die Zahl" on the finance page (hand-off 06): the sheet's content as a folded block. Folded by default,
 * one tap opens it; the open state is kept per device (`_meta` `finance.formulaOpen`). The head is a heading with a
 * disclosure button (`aria-expanded`); Enter/Space toggle and the focus stays on the button.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useId, type ReactNode } from 'react';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { Card, Icon, SectionTitle } from '@/ui';
import { FormulaBody, type FormulaProps } from './FormulaSheet';
import styles from './pageBlocks.module.css';

export const FORMULA_OPEN_KEY = 'finance.formulaOpen';

/** A card whose heading folds its content (also "Ausblick"). `open` and `onToggle` belong to the caller. */
export function FoldCard({
  title,
  open,
  onToggle,
  testId,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  testId?: string;
  children: ReactNode;
}) {
  const body = useId();
  return (
    <Card className={styles.fold} data-testid={testId}>
      <SectionTitle>
        <button
          type="button"
          className={styles.foldHead}
          aria-expanded={open}
          aria-controls={body}
          onClick={onToggle}
          data-testid={testId ? `${testId}-toggle` : undefined}
        >
          <Icon name={open ? 'chevronDown' : 'chevronRight'} size={16} />
          {title}
        </button>
      </SectionTitle>
      <div id={body} className={styles.foldBody} hidden={!open}>
        {open ? children : null}
      </div>
    </Card>
  );
}

export function FormulaBlock({ title, ...props }: FormulaProps & { title: string }) {
  const open = useLiveQuery(() => getMeta<boolean>(FORMULA_OPEN_KEY), []) === true;
  return (
    <FoldCard
      title={title}
      open={open}
      onToggle={() => void setMeta(FORMULA_OPEN_KEY, !open)}
      testId="formula-block"
    >
      <FormulaBody {...props} />
    </FoldCard>
  );
}
