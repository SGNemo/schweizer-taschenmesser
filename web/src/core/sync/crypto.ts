/**
 * Optional end-to-end encryption of synced field values: AES-256-GCM per value with a key derived
 * from the passphrase by Argon2id (64 MiB, t = 3, p = 1; see `vaultKey.ts` and `core/crypto/kdf.ts`).
 * Collection, record id, field name and HLC stay readable for the server (it needs them to apply
 * "greatest HLC wins"); the values do not. `deriveKey` below is the legacy PBKDF2 derivation, kept
 * only to recognise and refuse old vaults.
 *
 * Two op formats (docs/decisions/core-sync.md "enc:v2"):
 *  - `enc:v1:` – AAD `collection/id/field`. A server could serve an old ciphertext of a field with a
 *    fresh, higher HLC and so roll the field back on every device.
 *  - `enc:v2:` – AAD also binds the HLC (JSON array, unambiguous): a ciphertext only decrypts under
 *    the stamp it was written with, so an old value can never win against a newer one.
 * A remote of format 2 (vault `v: 3`) accepts v2 ops only; one of format 1 accepts both and is
 * written in v1, so older app versions on it keep reading everything.
 */
import { isDeviceVersionRow } from '@/core/db/deviceRow';
import type { FieldOp } from './types';
import { SyncError } from './types';

export const PBKDF2_ITERATIONS = 600_000;
const PREFIX = 'enc:v1:';
const PREFIX_V2 = 'enc:v2:';
const AAD_V2_TAG = 'nemo-sync-v2';

/** Op format of a remote: 1 writes `enc:v1:` and reads both, 2 writes and reads `enc:v2:` only. */
export type EncFormat = 1 | 2;
const CHECK_PLAINTEXT = 'taschenmesser-vault-v1';
const CHECK_AAD = 'vault-check';

const enc = new TextEncoder();
const dec = new TextDecoder();

export function toBase64(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** base64url (as used for VAPID keys) → bytes. */
export function fromBase64Url(b64url: string): Uint8Array<ArrayBuffer> {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/');
  return fromBase64(padded + '='.repeat((4 - (padded.length % 4)) % 4));
}

export function newSalt(): string {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}

/** Non-extractable AES-GCM key derived from the passphrase. */
export async function deriveKey(
  passphrase: string,
  saltBase64: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: fromBase64(saltBase64), iterations },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Ciphertext of either format (`enc:v1:` or `enc:v2:`). */
export const isEncrypted = (value: unknown): value is string =>
  typeof value === 'string' && (value.startsWith(PREFIX) || value.startsWith(PREFIX_V2));

const isV2 = (value: string): boolean => value.startsWith(PREFIX_V2);

/** v1: binds the ciphertext to its location so values cannot be swapped between fields or records. */
const aadOf = (op: Pick<FieldOp, 'collection' | 'id' | 'field'>): string =>
  `${op.collection}/${op.id}/${op.field}`;

/** v2: location and stamp, as a JSON array (ids and fields may contain `/`). */
export const aadV2Of = (op: Pick<FieldOp, 'collection' | 'id' | 'field' | 'hlc'>): string =>
  JSON.stringify([AAD_V2_TAG, op.collection, op.id, op.field, op.hlc]);

export async function encryptValue(
  key: CryptoKey,
  aad: string,
  value: unknown,
  format: EncFormat = 1,
): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: enc.encode(aad) },
    key,
    enc.encode(JSON.stringify(value ?? null)),
  );
  return `${format === 2 ? PREFIX_V2 : PREFIX}${toBase64(iv)}:${toBase64(new Uint8Array(data))}`;
}

/** Decrypts either format; the caller gives the AAD that belongs to the ciphertext's format. */
export async function decryptValue(key: CryptoKey, aad: string, cipher: string): Promise<unknown> {
  if (!isEncrypted(cipher)) throw new SyncError('decrypt', 'malformed ciphertext');
  const [ivB64, dataB64, extra] = cipher.slice(PREFIX.length).split(':');
  if (!ivB64 || !dataB64 || extra !== undefined)
    throw new SyncError('decrypt', 'malformed ciphertext');
  try {
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(ivB64), additionalData: enc.encode(aad) },
      key,
      fromBase64(dataB64),
    );
    return JSON.parse(dec.decode(plain)) as unknown;
  } catch {
    throw new SyncError('decrypt', 'wrong key or corrupted data');
  }
}

/** Stored on the server so another device can verify the passphrase without any user data. */
export const makeVaultCheck = (key: CryptoKey): Promise<string> =>
  encryptValue(key, CHECK_AAD, CHECK_PLAINTEXT);

export async function verifyVaultCheck(key: CryptoKey, check: string): Promise<boolean> {
  if (!isEncrypted(check)) return false;
  try {
    return (await decryptValue(key, CHECK_AAD, check)) === CHECK_PLAINTEXT;
  } catch {
    return false;
  }
}

export async function encryptOps(
  key: CryptoKey,
  ops: FieldOp[],
  format: EncFormat = 1,
): Promise<FieldOp[]> {
  return Promise.all(
    ops.map(async (op) => ({
      ...op,
      value: await encryptValue(key, format === 2 ? aadV2Of(op) : aadOf(op), op.value, format),
    })),
  );
}

export interface DecryptedOps {
  ops: FieldOp[];
  /** Ops that were not encrypted, not of an accepted format or failed to decrypt; never applied. */
  rejected: number;
  /**
   * Ciphertext was in the batch (whether or not it decrypted), in format 2 also `enc:v1:`: an honest
   * format-2 remote holds none, so a page of only v1 there means a stale key or a foreign store.
   */
  sawCipher: boolean;
  /** At least one `enc:v2:` op decrypted: only a key holder can have written it. */
  sawV2: boolean;
}

/**
 * Decrypts pulled ops. Anything that is not valid ciphertext for its location (and, in v2, its stamp)
 * is dropped. Format 2 drops every `enc:v1:` op: a v1 ciphertext is not bound to its HLC, so a server
 * could re-stamp an old one; accepting v1 there would undo what v2 protects.
 */
export async function decryptOps(
  key: CryptoKey,
  ops: FieldOp[],
  format: EncFormat = 1,
): Promise<DecryptedOps> {
  let rejected = 0;
  let sawCipher = false;
  let sawV2 = false;
  const out: FieldOp[] = [];
  for (const op of ops) {
    if (!isEncrypted(op.value)) {
      // Dropped all the same; a device version row left plain from before the vault is not reported.
      if (!isDeviceVersionRow(op.collection, op.id)) rejected++;
      continue;
    }
    sawCipher = true;
    if (format === 2 && !isV2(op.value)) {
      rejected++;
      continue;
    }
    const v2 = isV2(op.value);
    try {
      out.push({ ...op, value: await decryptValue(key, v2 ? aadV2Of(op) : aadOf(op), op.value) });
      if (v2) sawV2 = true;
    } catch {
      rejected++;
    }
  }
  return { ops: out, rejected, sawCipher, sawV2 };
}
