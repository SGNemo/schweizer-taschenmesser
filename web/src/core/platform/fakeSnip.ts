/**
 * E2E stand-in for the native snip (only wired in `--mode e2e` desktop builds): no overlay. Answers
 * `window.__tmSnip.answer` (default `done` with a 2 × 1 PNG); the texts and options it was called with
 * are kept in `window.__tmSnip.calls`, the global keys set in `window.__tmSnip.keys`.
 */
import type { SnipKeyTexts, SnipResult, SnipService, SnipTexts } from './types';

interface FakeState {
  answer?: 'done' | 'cancelled' | 'failed';
  copied?: boolean;
  calls: { texts: SnipTexts; hideSelf: boolean }[];
  keys?: { accelerator: string | null; texts: SnipKeyTexts }[];
}
type Win = { __tmSnip?: FakeState };

const state = (): FakeState => {
  const w = window as unknown as Win;
  w.__tmSnip ??= { calls: [] };
  return w.__tmSnip;
};

/** A valid 2 × 1 PNG (one black, one white pixel). */
const PNG_2X1 =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAAD0lEQVR4nGNgYGD4//8/AAYBAv4CsjmuAAAAAElFTkSuQmCC';

export function createFakeSnip(): SnipService {
  return {
    async capture(texts, { hideSelf }): Promise<SnipResult> {
      const s = state();
      s.calls.push({ texts, hideSelf });
      const answer = s.answer ?? 'done';
      if (answer !== 'done') return { status: answer };
      const png = Uint8Array.from(atob(PNG_2X1), (c) => c.charCodeAt(0));
      return {
        status: 'done',
        png,
        width: 2,
        height: 1,
        copied: s.copied ?? true,
        timings: { captureMs: 1, shownMs: 2 },
      };
    },
    async setHotkey(accelerator, texts) {
      const s = state();
      (s.keys ??= []).push({ accelerator, texts });
      return null;
    },
  };
}
