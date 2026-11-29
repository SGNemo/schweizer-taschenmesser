/**
 * The rows after "„Geht das?“ auf der Karte" in finance's block "Hilfen vor dem Ausgeben" (CONCEPT §8, COPY §10): each
 * switch lives in its own module's settings (Merkliste: the line and the reminder; Budgets: the proposal and the rest,
 * package 3); here a link row leads there. Only for a module that is on.
 */
import { Link } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { settingsPath } from '@/core/settings/registry/paths';
import { t } from '@/strings';
import { SettingRow } from '@/ui';
import styles from './SpendHelpLinks.module.css';

export default function SpendHelpLinks() {
  const states = useModuleStates();
  const s = t.finance.settings;
  const income = t.finance.free.defaultIncome;
  const row = (moduleId: string, key: string, label: string, hint: string, where: string) => (
    <SettingRow key={key} id={`module-finance--help-${key}`} label={label} description={hint}>
      <Link
        to={settingsPath('module', `module-${moduleId}`, key)}
        className={styles.link}
        aria-label={`${label}: ${where}`}
      >
        {where}
      </Link>
    </SettingRow>
  );
  return (
    <>
      {states?.bookmarks === true
        ? [
            row('bookmarks', 'letGoLine', s.kept, s.keptHint, s.inBookmarks),
            row('bookmarks', 'thinkReminder', s.thinkReminder, s.thinkReminderHint, s.inBookmarks),
          ]
        : null}
      {states?.budgets === true
        ? [
            row(
              'budgets',
              'proposeOnIncome',
              t.budgets.saving.settings.propose(income),
              t.budgets.saving.settings.proposeHint(income),
              s.inBudgets,
            ),
            row(
              'budgets',
              'proposeRest',
              t.budgets.saving.settings.rest,
              t.budgets.saving.settings.restHint,
              s.inBudgets,
            ),
          ]
        : null}
    </>
  );
}
