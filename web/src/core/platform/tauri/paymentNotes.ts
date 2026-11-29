import { invoke } from '@tauri-apps/api/core';
import type { PaymentNote, PaymentNotesService } from '../types';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A note from the plugin as the app may use it, or `undefined` (a malformed answer is dropped, never guessed). */
export function readNote(raw: unknown): PaymentNote | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.app !== 'string' || !r.app) return undefined;
  if (
    typeof r.amountMinor !== 'number' ||
    !Number.isSafeInteger(r.amountMinor) ||
    r.amountMinor < 1
  )
    return undefined;
  if (typeof r.currency !== 'string' || !/^[A-Z]{3}$/.test(r.currency)) return undefined;
  if (typeof r.merchant !== 'string' || !r.merchant.trim() || r.merchant.length > 120)
    return undefined;
  if (typeof r.day !== 'string' || !DAY.test(r.day)) return undefined;
  return {
    app: r.app,
    amountMinor: r.amountMinor,
    currency: r.currency,
    merchant: r.merchant,
    day: r.day,
    ...(r.maybeSame === true ? { maybeSame: true } : {}),
  };
}

/**
 * Bridge to `src-tauri/plugins/payment-notes` (finance, package 5; Android APK only). The plugin hands over only
 * the three values per note (amount, merchant, day) with currency and source app; elsewhere there is no service.
 */
export function createPaymentNotes(supported: boolean): PaymentNotesService | undefined {
  if (!supported) return undefined;
  const call = <T>(cmd: string, args?: Record<string, unknown>) =>
    invoke<T>(`plugin:payment-notes|${cmd}`, args);
  return {
    supported: true,
    async status() {
      const raw = await call<{ granted?: unknown; apps?: unknown }>('status');
      const apps = Array.isArray(raw?.apps) ? raw.apps : [];
      return {
        granted: raw?.granted === true,
        apps: apps
          .filter(
            (a): a is { id: string; installed?: unknown; ticked?: unknown } =>
              !!a && typeof (a as { id?: unknown }).id === 'string',
          )
          .map((a) => ({ id: a.id, installed: a.installed === true, ticked: a.ticked === true })),
      };
    },
    setApps: (ids) => call<void>('set_apps', { ids }),
    openAccessSettings: () => call<void>('open_access_settings'),
    async takePending() {
      const raw = await call<unknown>('take_pending');
      return (Array.isArray(raw) ? raw : []).flatMap((n) => {
        const note = readNote(n);
        return note ? [note] : [];
      });
    },
    clearApp: (id) => call<void>('clear_app', { id }),
    switchOff: () => call<void>('switch_off'),
  };
}
