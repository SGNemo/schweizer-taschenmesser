import { useNavigate } from 'react-router';
import type { ModuleHue, WidgetSetupStep } from '@/core/modules/types';
import { t } from '@/strings';
import { Button, HuePlate, type IconName } from '@/ui';
import styles from './SetupRow.module.css';

export interface SetupRowItem {
  key: string;
  title: string;
  hue: ModuleHue;
  icon: IconName;
  step: WidgetSetupStep;
}

/**
 * „Noch einzurichten“ (QA round 7 H1): the cards that would show nothing yet, as one row at the end of „Ausführlich“ –
 * each its module plate, its name and its one next step (a button of full touch height). No card, no empty state.
 */
export function SetupRow({ items }: { items: readonly SetupRowItem[] }) {
  const navigate = useNavigate();
  if (items.length === 0) return null;
  return (
    <section className={styles.row} aria-labelledby="home-setup-row" data-testid="home-setup-row">
      <h2 id="home-setup-row" className={styles.title}>
        {t.home.setupRow.title}
      </h2>
      <p className={styles.hint}>{t.home.setupRow.hint}</p>
      <ul className={styles.list}>
        {items.map((i) => (
          <li key={i.key} className={styles.item} data-testid={`home-setup-${i.key}`}>
            <HuePlate hue={i.hue} icon={i.icon} size="sm" />
            <span className={styles.name}>{i.title}</span>
            <Button
              variant="secondary"
              aria-label={`${i.title}: ${i.step.action}`}
              onClick={() => void navigate(i.step.to)}
            >
              {i.step.action}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
