/**
 * Encrypted backup file: the plain JSON backup (`backup.ts`) sealed with a passphrase through the
 * existing crypto service (`encryptWithPassword`: Argon2id + AES-256-GCM). The plain format is
 * unchanged, so old backups stay importable.
 *
 * File layout (`format`/`version` identify it, `checksum` = SHA-256 of the ciphertext):
 *   { format, version, createdAt, checksum, blob: { format, v, kdf, data } }
 * The checksum detects a damaged or truncated file *before* a passphrase is needed; the AEAD tag
 * additionally proves that nobody modified the content.
 */
import { z } from 'zod';
import { now, toDateString } from '@/core/time/now';
import {
  CryptoError,
  decryptWithPassword,
  encryptWithPassword,
  type PasswordBlob,
} from '@/core/crypto';
import {
  MAX_BACKUP_CHARS,
  parseBackup,
  serializeBackup,
  type Backup,
  type ParseResult,
} from './backup';

export const ENCRYPTED_BACKUP_FORMAT = 'taschenmesser-backup-encrypted';
export const ENCRYPTED_BACKUP_VERSION = 1;
/** Names the payload inside the blob (bound as AAD, so a blob of another purpose cannot be opened). */
const PAYLOAD_FORMAT = 'taschenmesser-backup-payload';
export const MIN_BACKUP_PASSPHRASE_LENGTH = 8;

const fileSchema = z.object({
  format: z.literal(ENCRYPTED_BACKUP_FORMAT),
  version: z.number().int().min(1),
  createdAt: z.string(),
  checksum: z.string().regex(/^[0-9a-f]{64}$/),
  blob: z.object({
    format: z.string(),
    v: z.literal(1),
    kdf: z.object({
      alg: z.literal('argon2id'),
      m: z.number(),
      t: z.number(),
      p: z.number(),
      salt: z.string(),
    }),
    data: z.string().min(1),
  }),
});

export interface EncryptedBackupFile {
  format: typeof ENCRYPTED_BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /** Hex SHA-256 of `blob.data`. */
  checksum: string;
  blob: PasswordBlob;
}

export type EncryptedParseResult =
  | { ok: true; file: EncryptedBackupFile }
  | { ok: false; reason: 'not-json' | 'wrong-format' | 'newer-version' | 'invalid' };

export type ReadFailure =
  | Extract<ParseResult, { ok: false }>['reason']
  | 'passphrase-required'
  | 'wrong-passphrase'
  | 'checksum-mismatch';

export type ReadResult =
  | { ok: true; backup: Backup; encrypted: boolean; skippedRows: number }
  | { ok: false; reason: ReadFailure };

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Plain backups carry an optional `checksum` (hex SHA-256 of `JSON.stringify(tables)`). It detects
 * damage and accidental edits; without a key it cannot stop someone who recomputes it on purpose,
 * which is why the encrypted file stays the recommended one. Files without it (older versions)
 * stay importable and are reported as "unprotected".
 */
export type PlainChecksumStatus = 'ok' | 'mismatch' | 'missing';

/** Read by people who open the file in a text editor; the app ignores it when reading. */
export const PLAIN_BACKUP_ABOUT =
  'Nemo backup, readable JSON. appVersion, schemaVersion, moduleVersions: the app and data versions that wrote it. tables: one list per collection (<module>_<collection>); each entry has id, createdAt, updatedAt, deviceId, deletedAt (deleted entries stay for merging) and _f (a time stamp per field). checksum: SHA-256 of the compact JSON of tables. Format: https://github.com/SGNemo/schweizer-taschenmesser/blob/main/docs/user/backup.md';

/**
 * The plain backup as text, sealed with its checksum. `readable` (the download a person opens)
 * indents it and names the format; copies the app keeps for itself stay compact.
 */
export async function serializeSealedBackup(
  backup: Backup,
  opts: { readable?: boolean } = {},
): Promise<string> {
  const checksum = await sha256Hex(JSON.stringify(backup.tables));
  if (!opts.readable) return JSON.stringify({ ...backup, checksum });
  const { format, version, ...rest } = backup;
  const text = JSON.stringify(
    { format, version, about: PLAIN_BACKUP_ABOUT, ...rest, checksum },
    null,
    1,
  );
  // Indenting adds about a quarter; a file over the read limit falls back to the compact form.
  return text.length > MAX_BACKUP_CHARS
    ? JSON.stringify({ format, version, about: PLAIN_BACKUP_ABOUT, ...rest, checksum })
    : text;
}

export async function plainChecksumStatus(text: string): Promise<PlainChecksumStatus> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return 'missing';
  }
  if (typeof json !== 'object' || json === null) return 'missing';
  const { checksum, tables } = json as { checksum?: unknown; tables?: unknown };
  if (checksum === undefined) return 'missing';
  if (typeof checksum !== 'string') return 'mismatch';
  return (await sha256Hex(JSON.stringify(tables))) === checksum ? 'ok' : 'mismatch';
}

export async function encryptBackup(
  backup: Backup,
  passphrase: string,
  kdf: { m?: number; t?: number; p?: number } = {},
  createdAt: Date = new Date(now()),
): Promise<EncryptedBackupFile> {
  const blob = await encryptWithPassword(PAYLOAD_FORMAT, passphrase, serializeBackup(backup), kdf);
  return {
    format: ENCRYPTED_BACKUP_FORMAT,
    version: ENCRYPTED_BACKUP_VERSION,
    createdAt: createdAt.toISOString(),
    checksum: await sha256Hex(blob.data),
    blob,
  };
}

export const serializeEncryptedBackup = (file: EncryptedBackupFile): string => JSON.stringify(file);

export function encryptedBackupFileName(date: Date = new Date(now())): string {
  return `nemo-backup-${toDateString(date)}.enc.json`;
}

/** Cheap sniffing so the UI knows whether to ask for a passphrase. */
export function isEncryptedBackupText(text: string): boolean {
  try {
    return (JSON.parse(text) as { format?: unknown }).format === ENCRYPTED_BACKUP_FORMAT;
  } catch {
    return false;
  }
}

export function parseEncryptedBackup(text: string): EncryptedParseResult {
  if (text.length > MAX_BACKUP_CHARS * 2) return { ok: false, reason: 'invalid' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (
    typeof json !== 'object' ||
    json === null ||
    (json as { format?: unknown }).format !== ENCRYPTED_BACKUP_FORMAT
  ) {
    return { ok: false, reason: 'wrong-format' };
  }
  const version = (json as { version?: unknown }).version;
  if (typeof version === 'number' && version > ENCRYPTED_BACKUP_VERSION)
    return { ok: false, reason: 'newer-version' };
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'invalid' };
  return { ok: true, file: parsed.data as EncryptedBackupFile };
}

export async function checksumMatches(file: EncryptedBackupFile): Promise<boolean> {
  return (await sha256Hex(file.blob.data)) === file.checksum;
}

/** Checksum, then decryption, then the same validation as a plain backup. */
export async function decryptBackup(
  file: EncryptedBackupFile,
  passphrase: string,
): Promise<ReadResult> {
  if (!(await checksumMatches(file))) return { ok: false, reason: 'checksum-mismatch' };
  let plain: string;
  try {
    plain = await decryptWithPassword(PAYLOAD_FORMAT, passphrase, file.blob);
  } catch (e) {
    // Wrong passphrase and a manipulated file are indistinguishable by design (AEAD).
    if (e instanceof CryptoError && e.code === 'wrong-key')
      return { ok: false, reason: 'wrong-passphrase' };
    return { ok: false, reason: 'invalid' };
  }
  const parsed = parseBackup(plain);
  return parsed.ok
    ? { ok: true, backup: parsed.backup, encrypted: true, skippedRows: parsed.skippedRows }
    : parsed;
}

/** Reads either kind of backup text. Plain backups need no passphrase. */
export async function readBackupText(text: string, passphrase?: string): Promise<ReadResult> {
  if (!isEncryptedBackupText(text)) {
    const parsed = parseBackup(text);
    if (parsed.ok && (await plainChecksumStatus(text)) === 'mismatch')
      return { ok: false, reason: 'checksum-mismatch' };
    return parsed.ok
      ? { ok: true, backup: parsed.backup, encrypted: false, skippedRows: parsed.skippedRows }
      : parsed;
  }
  const file = parseEncryptedBackup(text);
  if (!file.ok) return file;
  if (!passphrase) {
    return (await checksumMatches(file.file))
      ? { ok: false, reason: 'passphrase-required' }
      : { ok: false, reason: 'checksum-mismatch' };
  }
  return decryptBackup(file.file, passphrase);
}

/** Short fingerprint of a file for display (first 12 hex chars of its SHA-256). */
export async function fingerprint(text: string): Promise<string> {
  return (await sha256Hex(text)).slice(0, 12);
}
