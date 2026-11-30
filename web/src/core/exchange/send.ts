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

interface DeviceTargets {
  /** This device's side; `null` while the exchange module does not run. */
  side: 'pc' | 'phone' | null;
  targets: DeviceTarget[];
}

export const useDeviceTargets = create<DeviceTargets>(() => ({ side: null, targets: [] }));

/** Published by the `exchange` module's service only (an empty list when it stops). */
export function setDeviceTargets(side: 'pc' | 'phone' | null, targets: DeviceTarget[]): void {
  const now = useDeviceTargets.getState();
  const same =
    now.side === side &&
    now.targets.length === targets.length &&
    now.targets.every((d, i) => d.id === targets[i]?.id && d.name === targets[i]?.name);
  if (!same) useDeviceTargets.setState({ side, targets });
}

/** Whether a text or a link can go to a device now (the module is on and a device may take it). */
export function canSendToDevice(): boolean {
  return useDeviceTargets.getState().targets.length > 0;
}

export type SendOutcome = 'queued' | 'too-long' | 'failed' | 'unavailable';

/** Asks the `exchange` module to send; resolves with what it did (`unavailable`: nobody listens). */
export async function sendToDevice(req: {
  kind: 'text' | 'link';
  body: string;
  peer?: string;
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

/** A calm line for the outcome (the module's toast). */
export function sendLine(side: 'pc' | 'phone' | null, outcome: SendOutcome): string {
  if (outcome === 'queued') return t.exchange.send.queued(side === 'phone' ? 'pc' : 'phone');
  if (outcome === 'too-long') return t.exchange.send.tooLong;
  return t.exchange.send.failed;
}

/**
 * The „⋯“ entries for one thing (read when the menu is built): one per device; with several they stand under
 * the heading „An Gerät senden …“. Empty when nothing can go. `content` is read only on the tap.
 */
export function sendToDeviceItems(
  content: () => { kind: 'text' | 'link'; body: string } | null,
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
      const c = content();
      if (!c) return;
      void sendToDevice({ ...c, peer: d.id }).then((o) => toast(sendLine(side, o)));
    },
  }));
}
