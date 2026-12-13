import { describe, expect, it } from 'vitest';
import {
  decryptOps,
  decryptValue,
  deriveKey,
  encryptOps,
  encryptValue,
  fromBase64,
  isEncrypted,
  makeVaultCheck,
  newSalt,
  toBase64,
  verifyVaultCheck,
} from './crypto';
import type { FieldOp } from './types';

const later = '1700000000999-0000-aaaa0001';

// Few iterations keep the tests fast; production uses 600 000 (PBKDF2_ITERATIONS).
const ITER = 1000;
const salt = newSalt();
const key = () => deriveKey('correct horse battery staple', salt, ITER);

const op = (over: Partial<FieldOp> = {}): FieldOp => ({
  collection: 'todos_task',
  id: 'r1',
  field: 'title',
  hlc: '1700000000000-0000-aaaa0001',
  value: 'Steuererklärung 🧾',
  ...over,
});

describe('encoding helpers', () => {
  it('round-trips bytes through base64 and creates distinct salts', () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
    expect(newSalt()).not.toBe(newSalt());
    expect(fromBase64(newSalt())).toHaveLength(16);
  });
});

describe('value encryption', () => {
  it('round-trips any JSON value including null, unicode and objects', async () => {
    const k = await key();
    for (const v of [null, 0, false, '', 'Übung 🎉', [1, { a: 2 }], { nested: { x: null } }]) {
      const c = await encryptValue(k, 'a/b/c', v);
      expect(isEncrypted(c)).toBe(true);
      expect(await decryptValue(k, 'a/b/c', c)).toEqual(v);
    }
  });

  it('uses a fresh IV every time and never leaks the plaintext', async () => {
    const k = await key();
    const a = await encryptValue(k, 'x', 'secret-title');
    const b = await encryptValue(k, 'x', 'secret-title');
    expect(a).not.toBe(b);
    expect(a).not.toContain('secret-title');
    expect(atob(a.split(':')[3]!)).not.toContain('secret');
  });

  it('fails with a wrong passphrase, a different salt, a different location or tampered data', async () => {
    const k = await key();
    const c = await encryptValue(k, 'loc/1/f', 'value');
    await expect(
      decryptValue(await deriveKey('wrong passphrase', salt, ITER), 'loc/1/f', c),
    ).rejects.toMatchObject({ code: 'decrypt' });
    await expect(
      decryptValue(await deriveKey('correct horse battery staple', newSalt(), ITER), 'loc/1/f', c),
    ).rejects.toThrow();
    await expect(decryptValue(k, 'loc/2/f', c)).rejects.toThrow(); // moved to another record
    const parts = c.split(':');
    parts[3] = toBase64(fromBase64(parts[3]!).map((b, i) => (i === 0 ? b ^ 1 : b)));
    await expect(decryptValue(k, 'loc/1/f', parts.join(':'))).rejects.toThrow();
    await expect(decryptValue(k, 'loc/1/f', 'enc:v1:onlyone')).rejects.toThrow();
  });

  it('derives the same key for the same passphrase and salt on another device', async () => {
    const c = await encryptValue(await key(), 'a', 'hello');
    expect(await decryptValue(await key(), 'a', c)).toBe('hello');
  });
});

describe('vault check', () => {
  it('verifies the right passphrase and rejects wrong ones and garbage', async () => {
    const check = await makeVaultCheck(await key());
    expect(await verifyVaultCheck(await key(), check)).toBe(true);
    expect(await verifyVaultCheck(await deriveKey('nope nope nope', salt, ITER), check)).toBe(
      false,
    );
    expect(await verifyVaultCheck(await key(), 'plain text')).toBe(false);
    expect(await verifyVaultCheck(await key(), 'enc:v1:xx:yy')).toBe(false);
  });
});

describe('op encryption', () => {
  it('encrypts only values; collection, id, field and hlc stay readable', async () => {
    const [enc] = await encryptOps(await key(), [op()]);
    expect(enc).toMatchObject({
      collection: 'todos_task',
      id: 'r1',
      field: 'title',
      hlc: op().hlc,
    });
    expect(isEncrypted(enc!.value)).toBe(true);
    expect((await decryptOps(await key(), [enc!])).ops).toEqual([op()]);
  });

  it('drops plaintext, foreign and swapped ops instead of applying them', async () => {
    const k = await key();
    const good = (await encryptOps(k, [op({ id: 'r1' })]))[0]!;
    const swapped = { ...good, id: 'r2' }; // ciphertext of r1 presented as r2
    const plain = op({ id: 'r3' });
    const other = (
      await encryptOps(await deriveKey('other passphrase', salt, ITER), [op({ id: 'r4' })])
    )[0]!;
    const result = await decryptOps(k, [good, swapped, plain, other]);
    expect(result.ops.map((o) => o.id)).toEqual(['r1']);
    expect(result.rejected).toBe(3);
  });

  it('drops a plain device version row without reporting it; other plain settings still count', async () => {
    const k = await key();
    const deviceRow = op({
      collection: '_settings',
      id: 'device.abc',
      field: 'modules',
      value: {},
    });
    const otherSetting = op({
      collection: '_settings',
      id: 'theme',
      field: 'value',
      value: 'dark',
    });
    const result = await decryptOps(k, [deviceRow, otherSetting]);
    expect(result.ops).toEqual([]);
    expect(result.rejected).toBe(1);
  });
});

describe('enc:v2 (value bound to its HLC)', () => {
  it('writes enc:v2 and reads it back under its own stamp', async () => {
    const k = await key();
    const [enc] = await encryptOps(k, [op()], 2);
    expect(String(enc!.value).startsWith('enc:v2:')).toBe(true);
    expect(isEncrypted(enc!.value)).toBe(true);
    const result = await decryptOps(k, [enc!], 2);
    expect(result).toMatchObject({ ops: [op()], rejected: 0, sawCipher: true, sawV2: true });
  });

  it('refuses an old ciphertext re-stamped with a newer HLC (rollback)', async () => {
    const k = await key();
    const [enc] = await encryptOps(k, [op()], 2);
    const restamped = { ...enc!, hlc: later };
    for (const format of [1, 2] as const) {
      const result = await decryptOps(k, [restamped], format);
      expect(result.ops).toEqual([]);
      expect(result.rejected).toBe(1);
      expect(result.sawV2).toBe(false);
    }
  });

  it('refuses a v2 ciphertext moved to another record or field', async () => {
    const k = await key();
    const [enc] = await encryptOps(k, [op()], 2);
    const result = await decryptOps(
      k,
      [
        { ...enc!, id: 'r2' },
        { ...enc!, field: 'note' },
      ],
      2,
    );
    expect(result.ops).toEqual([]);
    expect(result.rejected).toBe(2);
  });

  it('is unambiguous where ids or fields contain a slash', async () => {
    const k = await key();
    const [enc] = await encryptOps(k, [op({ id: 'a/b', field: 'c' })], 2);
    expect((await decryptOps(k, [{ ...enc!, id: 'a', field: 'b/c' }], 2)).ops).toEqual([]);
  });

  it('format 1 reads both formats; format 2 drops every v1 op', async () => {
    const k = await key();
    const [v1] = await encryptOps(k, [op({ id: 'r1' })], 1);
    const [v2] = await encryptOps(k, [op({ id: 'r2' })], 2);
    const one = await decryptOps(k, [v1!, v2!], 1);
    expect(one.ops.map((o) => o.id)).toEqual(['r1', 'r2']);
    expect(one.sawV2).toBe(true);
    const two = await decryptOps(k, [v1!, v2!], 2);
    expect(two.ops.map((o) => o.id)).toEqual(['r2']);
    expect(two.rejected).toBe(1);
    // Only v1 in a format-2 page: still ciphertext, so the engine raises `decrypt` (stale key).
    expect(await decryptOps(k, [v1!], 2)).toMatchObject({ ops: [], rejected: 1, sawCipher: true });
  });

  it('refuses a v1 ciphertext relabelled as v2 and malformed v2 strings', async () => {
    const k = await key();
    const [v1] = await encryptOps(k, [op()], 1);
    const relabelled = { ...v1!, value: String(v1!.value).replace('enc:v1:', 'enc:v2:') };
    expect((await decryptOps(k, [relabelled], 2)).ops).toEqual([]);
    await expect(decryptValue(k, 'x', 'enc:v2:onlyone')).rejects.toThrow();
    await expect(decryptValue(k, 'x', 'enc:v2:a:b:c')).rejects.toThrow();
  });
});
