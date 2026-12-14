/**
 * Passphrase → key for the sync vault (protocol 2): Argon2id through the crypto service, the same
 * KDF as the password vault and the encrypted backups. The server stores only the salt, the
 * parameters and an encrypted check value; there is no PBKDF2 fallback.
 */
import { DEFAULT_KDF, deriveKey, newKdfParams, type KdfParams } from '@/core/crypto/kdf';
import type { VaultInfo } from './adapters/selfHosted';
import type { EncFormat } from './crypto';

export { DEFAULT_KDF };

/** Fresh parameters and salt for a new vault. */
export function newVaultParams(overrides: { m?: number; t?: number; p?: number } = {}): KdfParams {
  return newKdfParams(overrides);
}

/** Format 2 → vault `v: 3`: the server then holds `enc:v2:` ops only. */
export const toVaultInfo = (
  params: KdfParams,
  check: string,
  format: EncFormat = 1,
): VaultInfo => ({
  salt: params.salt,
  check,
  v: format === 2 ? 3 : 2,
  kdf: { alg: 'argon2id', m: params.m, t: params.t, p: params.p },
});

/** `undefined` for a legacy (PBKDF2) vault: it cannot be joined. */
export function vaultParams(vault: VaultInfo): KdfParams | undefined {
  if ((vault.v !== 2 && vault.v !== 3) || !vault.kdf) return undefined;
  return { ...vault.kdf, salt: vault.salt };
}

/** Op format of a vault's server (`crypto.ts`). */
export const vaultFormat = (vault: VaultInfo): EncFormat => (vault.v === 3 ? 2 : 1);

/** Server feature: it accepts `enc:v2:` values and vaults of `v: 3`. */
export const ENC_V2_FEATURE = 'enc-v2';

/** Server feature: `POST /v1/reset` may carry the vault the new data set starts with (one step). */
export const RESET_VAULT_FEATURE = 'reset-vault';

export const deriveVaultKey = (passphrase: string, params: KdfParams): Promise<CryptoKey> =>
  deriveKey(passphrase, params);
