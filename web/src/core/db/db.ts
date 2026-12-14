import Dexie from 'dexie';
import { allManifests } from '@/core/modules/registry';
import { buildStores } from './schema';
import snapshot from './schema.snapshot.json';

export const DB_NAME = 'taschenmesser';

/** Read here, not from `core/update/buildInfo`: tests mock that module, and every test loads this one. */
const DEV_BUILD = import.meta.env.VITE_RELEASE_CHANNEL === 'dev';

// Dev-Preview: Dexie keeps long async stacks, so a failed transaction (e.g. "committed too early") names the
// code that started it in „Details kopieren“ on the error screen. Stable builds keep Dexie's fast default.
if (DEV_BUILD) Dexie.debug = true;

export class TaschenmesserDB extends Dexie {
  constructor(name: string = DB_NAME) {
    super(name);
    // The version comes from the committed snapshot; a unit test guards that the snapshot
    // matches the stores derived from the manifests (fix with `npm run db:bump`).
    this.version(snapshot.version).stores(buildStores(allManifests));
  }
}

/**
 * Dev-Preview: a failed transaction names the code that opened it. Dexie's own stack of e.g. "Transaction committed
 * too early" only shows its internals, so the opener's stack goes onto the error as `txStack` (shown by „Details
 * kopieren“ on the error screen). Exported for its test; stable builds never patch anything.
 */
export function traceTransactions(proto: { transaction: (...args: never[]) => unknown }): void {
  const original = proto.transaction as (this: unknown, ...args: unknown[]) => PromiseLike<unknown>;
  (proto as { transaction: unknown }).transaction = function (this: unknown, ...args: unknown[]) {
    const opened = new Error('transaction opened here').stack;
    const result = original.apply(this, args) as Promise<unknown>;
    return result.catch((e: unknown) => {
      if (e && typeof e === 'object' && !('txStack' in e))
        try {
          Object.defineProperty(e, 'txStack', { value: opened, configurable: true });
        } catch {
          // a frozen error keeps its own stack only
        }
      throw e;
    });
  };
}
if (DEV_BUILD) traceTransactions(TaschenmesserDB.prototype);

/** App-wide database instance. Feature modules must go through createRepo(). */
export const db = new TaschenmesserDB();
