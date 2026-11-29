/**
 * What the bank import remembers on this device (`_meta`, not synced): the column assignment the
 * user made for a CSV layout nobody knows, keyed by the header signature, so the next export of the
 * same bank is read without a question.
 */
import {
  bankHeaderSignature,
  inspectBankCsv,
  type BankColumnMapping,
  type BankFormat,
} from '@/core/io/bank';
import { getMeta, setMeta } from '@/core/db/metaKv';

export const BANK_MAPPINGS_KEY = 'finance.bankMappings';

export type StoredMapping = BankColumnMapping & { delimiter?: ';' | ',' | '\t' };

const MAX_MAPPINGS = 30;

export { bankHeaderSignature };

function valid(m: unknown): m is StoredMapping {
  return (
    typeof m === 'object' &&
    m !== null &&
    typeof (m as StoredMapping).date === 'string' &&
    typeof (m as StoredMapping).amount === 'string'
  );
}

export async function loadBankMapping(signature: string): Promise<StoredMapping | undefined> {
  const all = await getMeta<Record<string, unknown>>(BANK_MAPPINGS_KEY);
  const m = all?.[signature];
  return valid(m) ? m : undefined;
}

export async function saveBankMapping(signature: string, mapping: StoredMapping): Promise<void> {
  const all = (await getMeta<Record<string, StoredMapping>>(BANK_MAPPINGS_KEY)) ?? {};
  // Object keys keep insertion order: re-saving moves the layout to the end, the oldest fall off.
  delete all[signature];
  const next = { ...all, [signature]: mapping };
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_MAPPINGS))) delete next[k];
  await setMeta(BANK_MAPPINGS_KEY, next);
}

export async function forgetBankMappings(): Promise<void> {
  await setMeta(BANK_MAPPINGS_KEY, {});
}

/* ---- The account per bank layout (CONCEPT-INTAKE §1), written only on "Übernehmen" ---- */

export const BANK_ACCOUNTS_KEY = 'finance.bankAccounts';
const MAX_ACCOUNTS = 30;

/**
 * The key a file's account is remembered by: a CSV's header signature; for OFX, CAMT and QIF a SHA-256 of the
 * file's own account id (never the id itself), else the format's name.
 */
export async function accountKeyOf(
  text: string,
  format: BankFormat,
  fileAccount: string | undefined,
): Promise<string> {
  if (format === 'csv') {
    const inspection = inspectBankCsv(text);
    return `csv:${inspection?.signature ?? 'unknown'}`;
  }
  if (!fileAccount) return format;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(fileAccount));
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return `${format}:${hex.slice(0, 32)}`;
}

export async function loadBankAccount(key: string): Promise<string | undefined> {
  const all = await getMeta<Record<string, string>>(BANK_ACCOUNTS_KEY);
  const id = all?.[key];
  return typeof id === 'string' ? id : undefined;
}

export async function saveBankAccount(key: string, accountId: string): Promise<void> {
  const all = (await getMeta<Record<string, string>>(BANK_ACCOUNTS_KEY)) ?? {};
  delete all[key];
  const next = { ...all, [key]: accountId };
  const keys = Object.keys(next);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_ACCOUNTS))) delete next[k];
  await setMeta(BANK_ACCOUNTS_KEY, next);
}
