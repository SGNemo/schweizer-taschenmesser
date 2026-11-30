import { create } from 'zustand';
import type { ExchangeFile, ExchangePcStatus } from '@/core/platform/types';
import type { PhoneProblem } from './logic';

/** What the page and the widget show about the connection (memory only). */
export interface ExchangeView {
  /** PC: the hub's state, `null` until read. */
  pc: ExchangePcStatus | null;
  /** Phone: a session with the PC is open. */
  open: boolean;
  /** Phone: why there is none (or `null`). */
  problem: PhoneProblem | null;
  minutes: number | null;
  /** Files either way as the shell lists them (package 2c; no paths). */
  files: ExchangeFile[];
}

export const useExchangeView = create<ExchangeView>(() => ({
  pc: null,
  open: false,
  problem: null,
  minutes: null,
  files: [],
}));
