/**
 * E2E stand-in for the payment-notes plugin (only wired in `--mode e2e` Android builds): no listener. The spec
 * puts notes into `window.__tmPaymentNotes.queue` and sets `granted`; `openAccessSettings` counts in `opened`.
 */
import type { PaymentNote, PaymentNotesService } from './types';

interface FakeState {
  granted: boolean;
  apps: { id: string; installed: boolean; ticked: boolean }[];
  queue: PaymentNote[];
  opened: number;
  rebinds: number;
  switchedOff: number;
}
type Win = { __tmPaymentNotes?: FakeState };

const state = (): FakeState => {
  const w = window as unknown as Win;
  w.__tmPaymentNotes ??= {
    granted: false,
    apps: [
      { id: 'wallet', installed: true, ticked: false },
      { id: 'paypal', installed: true, ticked: false },
    ],
    queue: [],
    opened: 0,
    rebinds: 0,
    switchedOff: 0,
  };
  return w.__tmPaymentNotes;
};

export function createFakePaymentNotes(): PaymentNotesService {
  return {
    supported: true,
    async status() {
      const s = state();
      return { granted: s.granted, apps: s.apps.map((a) => ({ ...a })) };
    },
    async setApps(ids) {
      const s = state();
      for (const a of s.apps) a.ticked = a.installed && ids.includes(a.id);
      if (ids.length > 0) s.rebinds++;
    },
    async openAccessSettings() {
      state().opened++;
    },
    async takePending() {
      const s = state();
      const ticked = new Set(s.apps.filter((a) => a.ticked).map((a) => a.id));
      const out = s.queue.filter((n) => ticked.has(n.app));
      s.queue = [];
      return out;
    },
    async clearApp(id) {
      const s = state();
      s.queue = s.queue.filter((n) => n.app !== id);
    },
    async switchOff() {
      const s = state();
      for (const a of s.apps) a.ticked = false;
      s.queue = [];
      s.switchedOff++;
    },
  };
}
