import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MemoryServer } from './testing';
import { SyncError, type FieldOp } from './types';

/**
 * `contract/sync-paging-cases.json` against the web app's stand-in server (`MemoryServer`): the engine
 * tests run on it, so it must page, refuse and reset like the real stores (`server/test/paging.test.ts`,
 * `crates/lan-sync/tests/contract.rs`). All levels: store, handler and server.
 */

type Expect = Record<string, unknown>;
type Step =
  | { push: FieldOp[]; expect: Expect }
  | { pushGenerated: number; expect: Expect }
  | { pull: { since: number; limit: number }; expect: Expect }
  | { reset: true; expect: Expect }
  | { vault: true; expect: Expect };

interface Case {
  name: string;
  level: 'store' | 'handler' | 'server';
  steps: Step[];
}

// Vitest runs with the web project as cwd; the fixtures live next to both projects.
const { cases } = JSON.parse(
  readFileSync(resolve(process.cwd(), '../contract/sync-paging-cases.json'), 'utf8'),
) as { cases: Case[] };

const generated = (n: number): FieldOp[] =>
  Array.from({ length: n }, (_, i) => ({
    collection: 'todos_task',
    id: `g${i}`,
    field: 'title',
    hlc: `0000000001000-${String(i).padStart(4, '0')}-aaaa0001`,
    value: i,
  }));

/** Abstract contract errors → the client error code the transports map them to. */
const errors: Record<string, SyncError['code']> = {
  'hlc-drift': 'clock',
  'missing-enc': 'no-key',
  'too-many-ops': 'refused',
  'limit-too-large': 'refused',
};

async function failure(run: () => Promise<unknown>): Promise<SyncError['code'] | undefined> {
  try {
    await run();
    return undefined;
  } catch (e) {
    if (e instanceof SyncError) return e.code;
    throw e;
  }
}

describe('sync paging contract (MemoryServer)', () => {
  it('has cases of every level', () => {
    for (const level of ['store', 'handler', 'server'])
      expect(cases.some((c) => c.level === level)).toBe(true);
  });

  for (const c of cases) {
    it(`${c.level}: ${c.name}`, async () => {
      const server = new MemoryServer();
      // the server's clock for its drift check (the fixtures' stamps lie in 1970)
      server.clock = () => 1_800_000_000_000;
      const remote = server.remote();
      let epoch = server.epoch;
      const checkEpoch = (want: unknown, seen: string) => {
        if (want === 'same') expect(seen).toBe(epoch);
        if (want === 'changed') expect(seen).not.toBe(epoch);
        epoch = seen;
      };

      for (const step of c.steps) {
        const want = step.expect;
        if ('push' in step || 'pushGenerated' in step) {
          const ops = 'push' in step ? step.push : generated(step.pushGenerated);
          if (typeof want.error === 'string') {
            expect(await failure(() => remote.push(ops))).toBe(errors[want.error]);
          } else {
            const res = server.pushOps(ops);
            expect(res.accepted).toBe(want.accepted);
            expect(res.cursor).toBe(want.cursor);
            checkEpoch(want.epoch, res.epoch);
          }
        } else if ('pull' in step) {
          const { since, limit } = step.pull;
          if (typeof want.error === 'string') {
            expect(await failure(() => remote.pull(since, limit))).toBe(errors[want.error]);
          } else {
            const page = await remote.pull(since, limit);
            if (want.ops) expect(page.ops).toEqual(want.ops);
            if (want.count !== undefined) expect(page.ops).toHaveLength(want.count as number);
            expect(page.cursor).toBe(want.cursor);
            expect(page.more).toBe(want.more);
          }
        } else if ('vault' in step) {
          const created = await remote.putVault({
            salt: 'c2FsdHNhbHRzYWx0',
            check: 'enc:v1:abcdefgh:ijklmnop',
          });
          // the server answers 409 `not-empty` (or a vault exists already): the adapter's `false`
          expect(created).toBe(want.error !== 'not-empty');
        } else {
          server.reset();
          checkEpoch(want.epoch, server.epoch);
        }
      }
    });
  }
});
