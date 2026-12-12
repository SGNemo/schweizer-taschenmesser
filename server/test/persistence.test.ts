import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { openStore } from '../src/store.js';
import { hlc, op } from './helpers.js';

describe('store persistence', () => {
  it('upgrades a push_subscription table from before the per-token cap', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tm-sync-'));
    try {
      const path = join(dir, 'sync.db');
      const old = new Database(path);
      old.exec(
        'CREATE TABLE push_subscription (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL) WITHOUT ROWID',
      );
      old
        .prepare('INSERT INTO push_subscription VALUES (?, ?, ?)')
        .run('https://push.example.test/old', 'P'.repeat(20), 'A'.repeat(10));
      old.close();

      const store = openStore(path);
      expect(store.getSubscription('https://push.example.test/old')).toBeDefined();
      const sub = {
        endpoint: 'https://push.example.test/new',
        p256dh: 'P'.repeat(20),
        auth: 'A'.repeat(10),
      };
      // Rows without an owner do not count against anybody's allowance.
      store.upsertSubscription(sub, { id: 'admin', at: 1, keep: 1 });
      expect(store.getSubscription(sub.endpoint)).toBeDefined();
      expect(store.getSubscription('https://push.example.test/old')).toBeDefined();
      store.close();
      openStore(path).close(); // a second start finds the columns in place
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps data, epoch, vault and the sequence across restarts', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tm-sync-'));
    try {
      const path = join(dir, 'sync.db');
      const first = openStore(path);
      const epoch = first.epoch();
      first.setVault({ salt: 'c2FsdHNhbHRz', check: 'checkcheck' });
      first.push([op('title', hlc(1000), 'x'), op('done', hlc(1000), true)]);
      first.close();

      const second = openStore(path);
      expect(second.epoch()).toBe(epoch);
      expect(second.vault()).toEqual({ salt: 'c2FsdHNhbHRz', check: 'checkcheck' });
      expect(second.pull(0, 10).ops).toHaveLength(2);
      // The next accepted op continues the sequence instead of reusing numbers.
      expect(second.push([op('title', hlc(2000), 'y')]).cursor).toBe(3);
      second.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
