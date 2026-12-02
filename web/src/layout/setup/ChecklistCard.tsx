import { useId, useState } from 'react';
import { showChecklist, useChecklist } from '@/core/setup/checklist';
import { useAppHasEntries } from '@/core/setup/hooks';
import { useSetupHost } from '@/core/setup/host';
import { MIGRATE_STEP_ID, setManualDone } from '@/core/setup/migrate';
import { setChecklistHidden } from '@/core/setup/state';
import { t } from '@/strings';
import { Badge, Button, Card, Icon, patternStyles, useCardActionVariant } from '@/ui';
import styles from './ChecklistCard.module.css';

const MAX_SHOWN = 5;

/**
 * What is still open of the setup, as one slim line on the overview (QA round 7, Ü3: the card of up to 400 px pushed
 * „Jetzt wichtig“ off the first screen): the progress, „Einrichtung fortsetzen“, the open steps behind one disclosure,
 * „Ausblenden“. Hidden once everything is done, and once the app holds entries – unless the move from another app
 * („Umzug“, which brings entries by design) is still open.
 */
export function ChecklistCard() {
  // Phone: the plus owns the one filled accent (decision #856).
  const resumeVariant = useCardActionVariant();
  const checklist = useChecklist();
  const hasEntries = useAppHasEntries();
  const open = useSetupHost((s) => s.openWizard);
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  if (!checklist || !showChecklist(checklist.state, checklist.list) || hasEntries === undefined)
    return null;
  const { list } = checklist;
  if (hasEntries && !list.open.some((i) => i.id === MIGRATE_STEP_ID)) return null;
  // Same number of rows as always; the "Umzug" row takes the last place when it would be folded away.
  const head = list.open.slice(0, MAX_SHOWN);
  const move = list.open.find((i) => i.id === MIGRATE_STEP_ID);
  const shown = move && !head.includes(move) ? [...head.slice(0, MAX_SHOWN - 1), move] : head;
  return (
    <div data-testid="setup-checklist" className={styles.host}>
      <Card>
        <div className={styles.line}>
          <h2 className={styles.title}>{t.setup.title}</h2>
          <p className={styles.progress}>{t.setup.checklistProgress(list.done, list.total)}</p>
          <div className={styles.actions}>
            <Button variant={resumeVariant} onClick={() => open()}>
              {t.setup.resume}
            </Button>
            <Button
              variant="ghost"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => setExpanded((e) => !e)}
            >
              <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={18} />
              {expanded ? t.setup.hideSteps : t.setup.showSteps}
            </Button>
            <Button variant="ghost" onClick={() => void setChecklistHidden(true)}>
              {t.setup.hideChecklist}
            </Button>
          </div>
        </div>
        <div id={listId} hidden={!expanded} className={styles.steps}>
          <progress
            value={list.done}
            max={list.total}
            aria-label={t.setup.progressLabel}
            style={{ width: '100%' }}
          />
          <ul
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'grid',
              gap: 'var(--space-1)',
            }}
          >
            {shown.map((item) => (
              <li key={item.id}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 'var(--space-2)',
                    minHeight: 44,
                  }}
                >
                  <span>
                    {item.title} {item.isNew ? <Badge tone="accent">{t.setup.isNew}</Badge> : null}
                    {item.progress === 'skipped' ? <Badge>{t.setup.statusSkipped}</Badge> : null}
                  </span>
                  <Button
                    aria-label={`${item.title}: ${t.setup.openStep}`}
                    onClick={() => open(item.id)}
                  >
                    {t.setup.openStep}
                  </Button>
                </div>
                {item.sub ? (
                  <ul
                    aria-label={t.setup.steps.migrate.subLabel}
                    className={patternStyles.muted}
                    style={{ listStyle: 'none', margin: 0, padding: '0 0 0 var(--space-4)' }}
                  >
                    {item.sub.map((sub) => (
                      <li
                        key={sub.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 'var(--space-2)',
                        }}
                      >
                        <span>
                          {sub.done ? '✓ ' : ''}
                          {sub.done
                            ? t.setup.steps.migrate.items[sub.id]
                            : t.setup.steps.migrate.goals[sub.id]}
                        </span>
                        {sub.manual ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => void setManualDone(sub.id, !sub.done)}
                          >
                            {sub.done ? t.setup.steps.migrate.untick : t.setup.steps.migrate.tick}
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
          {list.open.length > shown.length ? (
            <p className={patternStyles.muted}>
              {t.setup.moreOpen(list.open.length - shown.length)}
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}
