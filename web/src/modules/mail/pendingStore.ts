/**
 * The mails in the send window, kept on this device until they are out: closing the app during the window sends
 * nothing, and the text must not be gone with it. Sealed with the device key like the mail cache, never synced or
 * backed up. The next start takes them back (`restorePendingSends`) and only shows them – nothing is sent by itself.
 *
 * Several windows share the list: each entry names its window (`owner`), which holds a lock as long as it has mails
 * waiting, so no other window ever offers a mail that is still about to go out.
 */
import { openJson, sealJson } from '@/core/crypto/aead';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { randomId } from '@/core/db/util';
import { getDeviceKey } from '@/core/secrets/deviceKey';
import { fromBase64, toBase64 } from '@/core/sync/crypto';
import { now } from '@/core/time/now';
import type { MailAccountRef } from '@/core/mail/types';
import type { ComposeState } from './composeState';
import { PENDING_KEY } from './pendingKey';

/** Without the Web Locks API a window counts as closed this long after its last send window. */
const GRACE_MS = 10 * 60_000;

interface Kept {
  key: string;
  owner: string;
  endsAt: number;
  /** Sending had begun: whether it went out is not known. */
  sending?: true;
  sealed: string;
}

export interface Leftover {
  key: string;
  account: MailAccountRef;
  state: ComposeState;
  sending: boolean;
}

let owner = randomId();
const lockName = (id: string) => `tm-mail-pending-${id}`;
const locks = (): LockManager | undefined =>
  typeof navigator !== 'undefined' ? navigator.locks : undefined;

let chain: Promise<unknown> = Promise.resolve();
/** One change at a time, across all windows. */
function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const l = locks();
    return l ? await l.request('tm-mail-pending', fn) : fn();
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

let release: (() => void) | undefined;
/** Shows the other windows that this one is alive; resolves once the lock is held. */
function holdOwner(): Promise<void> {
  const l = locks();
  if (!l || release) return Promise.resolve();
  return new Promise((held) => {
    const until = new Promise<void>((r) => (release = r));
    void l.request(lockName(owner), () => {
      held();
      return until;
    });
  });
}

const read = async (): Promise<Kept[]> => (await getMeta<Kept[]>(PENDING_KEY)) ?? [];

async function write(list: Kept[]): Promise<void> {
  await setMeta(PENDING_KEY, list);
  if (!list.some((k) => k.owner === owner)) {
    release?.();
    release = undefined;
  }
}

/** Keeps a mail that waits (or failed) until `dropPending`. */
export const keepPending = (
  key: string,
  account: MailAccountRef,
  state: ComposeState,
  endsAt: number,
): Promise<void> =>
  exclusive(async () => {
    await holdOwner();
    const sealed = await sealJson(await getDeviceKey(), key, {
      account,
      state: {
        ...state,
        attachments: state.attachments.map((a) => ({ ...a, data: toBase64(a.data) })),
      },
    });
    const rest = (await read()).filter((k) => k.key !== key);
    await write([...rest, { key, owner, endsAt, sealed }]);
  });

/** Sending began (`true`) or failed for sure (`false`). */
export const markSending = (key: string, sending: boolean): Promise<void> =>
  exclusive(async () =>
    write(
      (await read()).map(({ sending: was, ...k }) =>
        k.key === key
          ? { ...k, ...(sending ? { sending: true as const } : {}) }
          : { ...k, ...(was ? { sending: was } : {}) },
      ),
    ),
  );

export const dropPending = (key: string): Promise<void> =>
  exclusive(async () => {
    const list = await read();
    if (list.some((k) => k.key === key)) await write(list.filter((k) => k.key !== key));
  });

/** The mails of windows that are gone; from here on they belong to this window. */
export const takeLeftovers = (): Promise<Leftover[]> =>
  exclusive(async () => {
    const list = await read();
    const held = new Set(
      ((await locks()?.query())?.held ?? []).map((l) => l.name).filter((n) => n !== undefined),
    );
    const gone = (k: Kept): boolean =>
      k.owner !== owner && (locks() ? !held.has(lockName(k.owner)) : now() - k.endsAt > GRACE_MS);
    if (!list.some(gone)) return [];
    const deviceKey = await getDeviceKey();
    const out: Leftover[] = [];
    const next: Kept[] = [];
    for (const k of list) {
      if (!gone(k)) {
        next.push(k);
        continue;
      }
      try {
        const v = (await openJson(deviceKey, k.key, k.sealed)) as {
          account: MailAccountRef;
          state: Omit<ComposeState, 'attachments'> & {
            attachments: { filename: string; mime: string; data: string }[];
          };
        };
        out.push({
          key: k.key,
          account: v.account,
          state: {
            ...v.state,
            attachments: v.state.attachments.map((a) => ({ ...a, data: fromBase64(a.data) })),
          },
          sending: k.sending === true,
        });
        next.push({ ...k, owner });
      } catch {
        // Not readable with this device's key (any more): nothing to show, so nothing to keep.
      }
    }
    await holdOwner();
    await write(next);
    return out;
  });

/** Test helper: this window was closed and a new one opened. */
export function reopenWindow(): void {
  release?.();
  release = undefined;
  owner = randomId();
}
