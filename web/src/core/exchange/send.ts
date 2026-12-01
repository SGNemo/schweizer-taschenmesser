import { create } from 'zustand';
import { bus } from '@/core/events';
import { t } from '@/strings';
import type { RowMenuItem } from '@/ui';

/**
 * „An dein Handy senden“ / „An deinen PC senden“ from other modules (device exchange, package 3). Modules never
 * import the `exchange` module: they read the targets here and send through the event bus
 * (`exchange.sendRequested`); the `exchange` module publishes its targets while its service runs and lays the
 * outgoing card. Only text and links: a module's file has no path Rust knows (PC → phone files start from the
 * file dialog or a drop). Never offered from `accounts` (`accounts/__tests__/exclusion.test.ts`).
 */

/** A device this one may send to: the PC's granted phones, or the phone's paired PC (`name` empty: unnamed). */
export interface DeviceTarget {
  id: string;
  name: string;
}

/** Why the phone's PC takes nothing right now (the keys of `t.exchange.phone`). */
export type PcHolds = 'exchangeOff' | 'notGranted' | 'paused';

/** The sentence for what the PC holds back, or `null`. */
export function waitingLine(waiting: PcHolds | null): string | null {
  return waiting ? t.exchange.phone[waiting] : null;
}

interface DeviceTargets {
  /** This device's side; `null` while the exchange module does not run. */
  side: 'pc' | 'phone' | null;
  targets: DeviceTarget[];
  /**
   * What makes a waiting card go when it is not the usual (phone: the PC switched the exchange off, did not
   * grant this phone or paused it): said after sending, read in the current language when it is said.
   */
  waiting: PcHolds | null;
}

export const useDeviceTargets = create<DeviceTargets>(() => ({
  side: null,
  targets: [],
  waiting: null,
}));

/** Published by the `exchange` module's service only (an empty list when it stops). */
export function setDeviceTargets(
  side: 'pc' | 'phone' | null,
  targets: DeviceTarget[],
  waiting: PcHolds | null = null,
): void {
  const now = useDeviceTargets.getState();
  const same =
    now.side === side &&
    now.waiting === waiting &&
    now.targets.length === targets.length &&
    now.targets.every((d, i) => d.id === targets[i]?.id && d.name === targets[i]?.name);
  if (!same) useDeviceTargets.setState({ side, targets, waiting });
}

/** Whether a text or a link can go to a device now (the module is on and a device may take it). */
export function canSendToDevice(): boolean {
  return useDeviceTargets.getState().targets.length > 0;
}

export type SendOutcome = 'queued' | 'too-long' | 'failed' | 'unavailable';

/** Asks the `exchange` module to send; resolves with what it did (`unavailable`: nobody listens). */
export async function sendToDevice(req: {
  body: string;
  peer?: string;
  /** „Zwischenablage senden“ (package 4): the text read on the tap goes as a clipboard card. */
  clip?: true;
}): Promise<SendOutcome> {
  if (!canSendToDevice() || !req.body.trim()) return 'unavailable';
  let outcome: SendOutcome = 'unavailable';
  await bus.emit('exchange.sendRequested', {
    ...req,
    reply: (o) => {
      outcome = o;
    },
  });
  return outcome;
}

/** The entry's words for one target: the given name whole, else the fixed form of its side. */
export function sendLabel(side: 'pc' | 'phone' | null, target: DeviceTarget): string {
  if (target.name.trim()) return t.exchange.send.toNamed(target.name.trim());
  return side === 'phone' ? t.exchange.send.toPc : t.exchange.send.toPhone;
}

/** A calm line for the outcome (the module's toast); a waiting card says what makes it go. */
export function sendLine(side: 'pc' | 'phone' | null, outcome: SendOutcome): string {
  if (outcome === 'queued') {
    // kept first, then what makes it go (`waiting` is published by the phone only, so „für deinen PC“)
    const held = waitingLine(useDeviceTargets.getState().waiting);
    return held
      ? `${t.exchange.send.ready} ${held}`
      : t.exchange.send.queued(side === 'phone' ? 'pc' : 'phone');
  }
  if (outcome === 'too-long') return t.exchange.send.tooLong;
  return t.exchange.send.failed;
}

/**
 * The „⋯“ entries for one thing (read when the menu is built): one per device; with several they stand under
 * the heading „An Gerät senden …“. Empty when nothing can go. `content` (the text or the address) is read only
 * on the tap.
 */
export function sendToDeviceItems(
  content: () => string | null,
  toast: (line: string) => void,
): RowMenuItem[] {
  const { side, targets } = useDeviceTargets.getState();
  return targets.map((d) => ({
    id: `send-device-${d.id}`,
    ...(targets.length > 1 ? { group: t.exchange.send.group } : {}),
    // under the heading a device is named by itself (an unnamed one by its side)
    label:
      targets.length > 1
        ? d.name.trim() || (side === 'phone' ? t.exchange.peer.pc : t.exchange.peer.phone)
        : sendLabel(side, d),
    onSelect: () => {
      const body = content();
      if (!body) return;
      void sendToDevice({ body, peer: d.id }).then((o) => toast(sendLine(side, o)));
    },
  }));
}
