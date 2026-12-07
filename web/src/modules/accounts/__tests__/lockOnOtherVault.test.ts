// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createKeychain, serializeHeader } from '@/core/crypto';
import { db } from '@/core/db/db';
import { vaultRepo } from '../repo';
import { VAULT_RECORD_ID } from '../schema';
import startAccountsService from '../service';
import { getSession } from '../session';
import { createVault, lockVault, readHeader, resetAttempts } from '../vault';

const FAST = { m: 64, t: 1, p: 1 };
const settle = () => new Promise((r) => setTimeout(r, 150));
let stop: (() => void) | undefined;

async function clear() {
  lockVault();
  resetAttempts();
  await db.table('accounts_vault').clear();
  await db.table('accounts_entry').clear();
  await db.table('_outbox').clear();
}
beforeEach(clear);
afterEach(async () => {
  stop?.();
  stop = undefined;
  await clear();
});

describe('lock when the vault header changes under an open session', () => {
  it('stays unlocked for its own vault', async () => {
    stop = startAccountsService();
    await createVault('Master-Passwort-Nr-1', FAST);
    const h = await readHeader();
    if (h.state !== 'ready') throw new Error('no vault');
    await vaultRepo.upsert(VAULT_RECORD_ID, { header: serializeHeader(h.header) });
    await settle();
    expect(getSession().status).toBe('unlocked');
  });

  it('locks when the header is gone (reset on another device)', async () => {
    stop = startAccountsService();
    await createVault('Master-Passwort-Nr-1', FAST);
    await vaultRepo.remove(VAULT_RECORD_ID);
    await vi.waitFor(() => expect(getSession().status).toBe('locked'));
  });

  it('locks when the header has another vaultId (new vault from another device)', async () => {
    stop = startAccountsService();
    await createVault('Master-Passwort-Nr-1', FAST);
    const { header } = await createKeychain('Anderes-Passwort-Nr-2', FAST);
    await vaultRepo.upsert(VAULT_RECORD_ID, { header: serializeHeader(header) });
    await vi.waitFor(() => expect(getSession().status).toBe('locked'));
  });
});
