/**
 * The checks before a bank file is read (CONCEPT-INTAKE §1): a known extension and at most 5 MB, decided on the
 * name and the size alone – nothing of the file is read. After reading: at most 2 000 rows. A file over a limit is
 * refused with its own sentence, never truncated.
 */
export const BANK_EXTENSIONS = ['.csv', '.xml', '.ofx', '.qif'] as const;
export const BANK_ACCEPT = BANK_EXTENSIONS.join(',');
export const MAX_BANK_BYTES = 5 * 1024 * 1024;
export const MAX_BANK_ROWS = 2000;

export type BankFileCheck = 'ok' | 'unknown' | 'tooLarge';

export function checkBankFile(file: { name: string; size: number }): BankFileCheck {
  const name = file.name.toLowerCase();
  if (!BANK_EXTENSIONS.some((ext) => name.endsWith(ext))) return 'unknown';
  if (file.size > MAX_BANK_BYTES) return 'tooLarge';
  return 'ok';
}

/** After reading: `tooMany` when the file holds more booking rows than the limit (also rows it could not read). */
export const checkBankRows = (rows: number): 'ok' | 'tooMany' =>
  rows > MAX_BANK_ROWS ? 'tooMany' : 'ok';
