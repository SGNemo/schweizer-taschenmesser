/**
 * Finance's own rows on its settings page (`ModuleSettings.extra`, one slot per module): the link rows of "Hilfen vor
 * dem Ausgeben" and, on the desktop, "Ordner für Bank-Exporte" (package 4b).
 */
import SpendHelpLinks from './SpendHelpLinks';
import BankFolderRow from './BankFolderRow';

export default function FinanceSettingsExtra() {
  return (
    <>
      <SpendHelpLinks />
      <BankFolderRow />
    </>
  );
}
