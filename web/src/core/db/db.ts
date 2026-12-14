import Dexie from 'dexie';
import { allManifests } from '@/core/modules/registry';
import { BUILD_CHANNEL } from '@/core/update/buildInfo';
import { buildStores } from './schema';
import snapshot from './schema.snapshot.json';

export const DB_NAME = 'taschenmesser';

// Dev-Preview: Dexie keeps long async stacks, so a failed transaction (e.g. "committed too early") names the
// code that started it in „Details kopieren“ on the error screen. Stable builds keep Dexie's fast default.
if (BUILD_CHANNEL === 'dev') Dexie.debug = true;

export class TaschenmesserDB extends Dexie {
  constructor(name: string = DB_NAME) {
    super(name);
    // The version comes from the committed snapshot; a unit test guards that the snapshot
    // matches the stores derived from the manifests (fix with `npm run db:bump`).
    this.version(snapshot.version).stores(buildStores(allManifests));
  }
}

/** App-wide database instance. Feature modules must go through createRepo(). */
export const db = new TaschenmesserDB();
