import { invoke } from '@tauri-apps/api/core';
import type { HotkeyError, SnipResult, SnipService } from '../types';

interface Header {
  status: string;
  width?: number;
  height?: number;
  copied?: boolean;
  captureMs?: number;
  shownMs?: number;
}

/**
 * Reads the answer of `screen_snip` (`src-tauri/src/screenshot.rs`): 4 bytes little-endian header length,
 * the JSON header, then the PNG.
 */
export function parseSnipAnswer(raw: ArrayBuffer | number[]): SnipResult {
  const bytes = raw instanceof ArrayBuffer ? new Uint8Array(raw) : Uint8Array.from(raw);
  if (bytes.length < 4) return { status: 'failed' };
  const len = new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0, true);
  if (4 + len > bytes.length) return { status: 'failed' };
  let head: Header;
  try {
    head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len))) as Header;
  } catch {
    return { status: 'failed' };
  }
  const timings =
    typeof head.captureMs === 'number' && typeof head.shownMs === 'number'
      ? { captureMs: head.captureMs, shownMs: head.shownMs }
      : undefined;
  switch (head.status) {
    case 'done': {
      const png = bytes.slice(4 + len);
      if (!png.length || !head.width || !head.height || !timings) return { status: 'failed' };
      return {
        status: 'done',
        png,
        width: head.width,
        height: head.height,
        copied: head.copied === true,
        timings,
      };
    }
    // A second trigger while the overlay is up: nothing new was taken.
    case 'cancelled':
    case 'busy':
      return { status: 'cancelled', ...(timings ? { timings } : {}) };
    case 'unsupported':
      return { status: 'unsupported' };
    default:
      return { status: 'failed' };
  }
}

/** The native snip exists in the Windows desktop app only (WebView2 reports Windows in its user agent). */
export function createSnip(
  desktop: boolean,
  userAgent = navigator.userAgent,
): SnipService | undefined {
  if (!desktop || !/Windows/.test(userAgent)) return undefined;
  return {
    async capture(texts, { hideSelf }) {
      try {
        return parseSnipAnswer(
          await invoke<ArrayBuffer | number[]>('screen_snip', { texts, hideSelf }),
        );
      } catch {
        return { status: 'failed' };
      }
    },
    async setHotkey(accelerator, texts) {
      try {
        await invoke('desktop_set_snip_hotkey', { accelerator, texts: accelerator ? texts : null });
        return null;
      } catch (e) {
        return e === 'invalid' || e === 'taken' ? (e as HotkeyError) : 'failed';
      }
    },
  };
}
