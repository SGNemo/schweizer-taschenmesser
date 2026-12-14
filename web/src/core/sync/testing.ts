/**
 * In-memory stand-in for the sync server, used by unit tests only (never imported by the app).
 * Implements the same rule as the real server: per field the greatest HLC wins; and the same limits
 * (`server/src/app.ts`): a push with one op outside them is refused as a whole, like HTTP 400/413.
 */
import { HLC_RE, MAX_HLC_DRIFT_MS } from '@/core/db/hlc';
import { isDeviceVersionRow } from '@/core/db/deviceRow';
import type { VaultInfo } from './adapters/selfHosted';
import { isEncrypted } from './crypto';
import { COLLECTION_RE, MAX_FIELD_LENGTH, MAX_ID_LENGTH, MAX_VALUE_LENGTH } from './limits';
import type { RemoteServer } from './service';
import {
  EncFormatRequired,
  SyncError,
  type DeviceInfo,
  type FieldOp,
  type PullPage,
  type SyncAdapter,
} from './types';

interface Entry extends FieldOp {
  seq: number;
}

/** The server's request bounds (`server/src/app.ts` `MAX_OPS_PER_PUSH`, `MAX_PULL_LIMIT`). */
export const SERVER_MAX_OPS_PER_PUSH = 5000;
export const SERVER_MAX_PULL_LIMIT = 5000;

/** Whether the op fits the server's JSON schema (`opSchema`); lengths as the schema counts them. */
const fitsSchema = (op: FieldOp): boolean =>
  COLLECTION_RE.test(op.collection) &&
  op.id.length >= 1 &&
  [...op.id].length <= MAX_ID_LENGTH &&
  op.field.length >= 1 &&
  [...op.field].length <= MAX_FIELD_LENGTH &&
  HLC_RE.test(op.hlc);

export class MemoryServer {
  epoch = 'epoch-1';
  private seq = 0;
  private readonly fields = new Map<string, Entry>();
  vault: VaultInfo | null = null;
  /** Protocol 2: per-device tokens, `info`, `status`. Off = behaves like a legacy server. */
  supportsDevices = false;
  private readonly devices = new Map<string, DeviceInfo & { token: string }>();
  private tokenCounter = 0;
  /** Called at the start of every push (tests use it to modify local data mid-flight). */
  onPush?: () => Promise<void> | void;
  online = true;
  token = 'right-token';
  requests = { push: 0, pull: 0 };
  /** Throws a network error on the n-th push / pull from now on (1-based, counted per call), once. */
  failPushAt?: number;
  failPullAt?: number;
  /** Largest number of ops seen in one push request. */
  maxPushOps = 0;
  /**
   * The server's value limit, counted as it does (characters of the value's JSON). Tests lower it to
   * stand for a server or proxy whose limit the client does not know.
   */
  maxValueChars = MAX_VALUE_LENGTH;
  /** The server's clock for its drift check (`hlc-drift`); unset = no check (tests with free stamps). */
  clock?: () => number;
  /** Pushes refused as a whole because of the limits above. */
  refusedPushes = 0;

  private key(op: FieldOp): string {
    return `${op.collection}\u0000${op.id}\u0000${op.field}`;
  }

  reset(vault: VaultInfo | null = null): void {
    this.fields.clear();
    this.vault = vault;
    this.seq = 0;
    this.epoch = `epoch-${Number(this.epoch.split('-')[1]) + 1}`;
  }

  /** What the server stores, for assertions. */
  dump(): FieldOp[] {
    return [...this.fields.values()].map(({ seq: _seq, ...op }) => op);
  }

  /** The full server API (health, vault, reset) with token check, as the service expects it. */
  remote(token = 'right-token'): RemoteServer {
    const base = this.adapter();
    const guard = () => {
      if (!this.online) throw new SyncError('network');
      if (token === this.token) return 'admin';
      const device = [...this.devices.values()].find((d) => d.token === token);
      if (!device) throw new SyncError('unauthorized');
      if (device.revokedAt !== null) throw new SyncError('revoked');
      device.lastSeenAt = Date.now();
      return device.id;
    };
    const devices = this.supportsDevices;
    return {
      kind: 'memory',
      push: async (ops) => (guard(), base.push(ops)),
      pull: async (since, limit) => (guard(), base.pull(since, limit)),
      health: async () => {
        if (!this.online) throw new SyncError('network');
      },
      getVault: async () => {
        guard();
        return { epoch: this.epoch, vault: this.vault };
      },
      putVault: async (vault) => {
        guard();
        // Like the real server: first writer wins, and only an empty server (device version rows aside)
        // takes a vault (409).
        const plain = [...this.fields.values()].some(
          (f) => !isDeviceVersionRow(f.collection, f.id),
        );
        if (this.vault || plain) return false;
        this.vault = vault;
        return true;
      },
      reset: async (vault?: VaultInfo) => {
        if (guard() !== 'admin') throw new SyncError('unauthorized');
        this.reset(vault ?? null);
      },
      ...(devices
        ? {
            info: async () => {
              const who = guard();
              return {
                protocol: 2,
                features: [
                  'devices',
                  'stats',
                  'vault-v2',
                  'device-restore',
                  'enc-v2',
                  'reset-vault',
                ],
                role: who === 'admin' ? ('admin' as const) : ('device' as const),
                deviceId: who === 'admin' ? null : who,
              };
            },
            registerDevice: async (d: { id: string; name: string }) => {
              if (guard() !== 'admin') return 'forbidden' as const;
              if (this.devices.has(d.id)) return 'exists' as const;
              const issued = `device-token-${++this.tokenCounter}-xxxxxxxxxxxxxxxx`;
              this.devices.set(d.id, {
                id: d.id,
                name: d.name,
                createdAt: Date.now(),
                lastSeenAt: null,
                lastPushAt: null,
                lastPullAt: null,
                revokedAt: null,
                current: false,
                token: issued,
              });
              return { token: issued };
            },
            rotateDevice: async (id: string) => {
              guard();
              const d = this.devices.get(id);
              if (!d || d.revokedAt !== null) return undefined;
              d.token = `device-token-${++this.tokenCounter}-xxxxxxxxxxxxxxxx`;
              return { token: d.token };
            },
            listDevices: async () => {
              const who = guard();
              return [...this.devices.values()].map(({ token: _t, ...d }) => ({
                ...d,
                current: d.id === who,
              }));
            },
            revokeDevice: async (id: string) => {
              guard();
              const d = this.devices.get(id);
              if (!d) return false;
              d.revokedAt ??= Date.now();
              return true;
            },
            restoreDevice: async (id: string) => {
              if (guard() !== 'admin') return 'forbidden' as const;
              const d = this.devices.get(id);
              if (!d) return false;
              d.revokedAt = null;
              return true;
            },
            status: async () => ({
              epoch: this.epoch,
              fields: this.fields.size,
              records: new Set([...this.fields.values()].map((f) => `${f.collection}${f.id}`)).size,
              bytes: JSON.stringify([...this.fields.values()]).length,
              devices: [...this.devices.values()].filter((d) => d.revokedAt === null).length,
            }),
          }
        : {}),
    };
  }

  /**
   * The server's push handler without transport: checks in its order (schema 400, value 413,
   * `missing-enc`, `hlc-drift`), then the LWW upsert. `accepted`/`cursor` as the server answers.
   */
  pushOps(ops: FieldOp[]): { epoch: string; accepted: number; cursor: number } {
    const refuse = (code: 'refused' | 'no-key' | 'clock', message: string): never => {
      this.refusedPushes++;
      throw new SyncError(code, message);
    };
    if (ops.length > SERVER_MAX_OPS_PER_PUSH) refuse('refused', 'too-many-ops');
    if (!ops.every(fitsSchema)) refuse('refused', 'HTTP 400');
    if (ops.some((op) => JSON.stringify(op.value ?? null).length > this.maxValueChars))
      refuse('refused', 'value-too-large');
    // Like the real server: with a vault it holds ciphertext only (400 `missing-enc`).
    if (this.vault && !ops.every((op) => isEncrypted(op.value))) refuse('no-key', 'missing-enc');
    // Like the real server: a vault of `v: 3` takes `enc:v2:` values only (409 `enc-v2-required`).
    if (this.vault?.v === 3 && !ops.every((op) => String(op.value).startsWith('enc:v2:'))) {
      this.refusedPushes++;
      throw new EncFormatRequired();
    }
    const latest = this.clock ? this.clock() + MAX_HLC_DRIFT_MS : Infinity;
    if (ops.some((op) => Number(op.hlc.slice(0, 13)) > latest)) refuse('clock', 'hlc-drift');
    let accepted = 0;
    for (const op of ops) {
      const cur = this.fields.get(this.key(op));
      if (!cur || op.hlc > cur.hlc) {
        this.fields.set(this.key(op), { ...op, seq: ++this.seq });
        accepted++;
      }
    }
    return { epoch: this.epoch, accepted, cursor: this.seq };
  }

  adapter(): SyncAdapter {
    return {
      kind: 'memory',
      push: async (ops) => {
        if (!this.online) throw new SyncError('network');
        this.requests.push++;
        this.maxPushOps = Math.max(this.maxPushOps, ops.length);
        if (this.failPushAt === this.requests.push) {
          this.failPushAt = undefined;
          throw new SyncError('network');
        }
        await this.onPush?.();
        return { epoch: this.pushOps(ops).epoch };
      },
      pull: async (since, limit): Promise<PullPage> => {
        if (!this.online) throw new SyncError('network');
        this.requests.pull++;
        if (this.failPullAt === this.requests.pull) {
          this.failPullAt = undefined;
          throw new SyncError('network');
        }
        // 400 like the server's query schema
        if (limit > SERVER_MAX_PULL_LIMIT) throw new SyncError('refused', 'limit-too-large');
        const rows = [...this.fields.values()]
          .filter((e) => e.seq > since)
          .sort((a, b) => a.seq - b.seq);
        const page = rows.slice(0, limit);
        return {
          epoch: this.epoch,
          ops: page.map(({ seq: _seq, ...op }) => op),
          cursor: page.length ? page[page.length - 1]!.seq : since,
          more: rows.length > limit,
        };
      },
    };
  }
}
