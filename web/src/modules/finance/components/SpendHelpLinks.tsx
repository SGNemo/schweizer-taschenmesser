/**
 * The rows after "„Geht das?“ auf der Karte" in finance's block "Hilfen vor dem Ausgeben" (CONCEPT §8, COPY §10): each
 * switch lives in its own module's settings; here a link row leads there. Only for a module that is on.
 */
import { Link } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { settingsPath } from '@/core/settings/registry/paths';
import { t } from '@/strings';
import { SettingRow } from '@/ui';
import styles from './SpendHelpLinks.module.css';

export default function SpendHelpLinks() {
  const states = useModuleStates();
  if (states?.bookmarks !== true) return null;
  const s = t.finance.settings;
  const row = (key: string, label: string, hint: string) => (
    <SettingRow id={`module-finance--help-${key}`} label={label} description={hint}>
      <Link
        to={settingsPath('module', 'module-bookmarks', key)}
        className={styles.link}
        aria-label={`${label}: ${s.inBookmarks}`}
      >
        {s.inBookmarks}
      </Link>
    </SettingRow>
  );
  return (
    <>
      {row('letGoLine', s.kept, s.keptHint)}
      {row('thinkReminder', s.thinkReminder, s.thinkReminderHint)}
    </>
  );
}
