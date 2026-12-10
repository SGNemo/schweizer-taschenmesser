import { Channel, invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getLang } from '@/core/i18n/lang';
import { noExchange } from '../noExchange';
import type {
  ExchangeAnswer,
  ExchangeEvent,
  ExchangeFile,
  ExchangeFolder,
  ExchangeItem,
  ExchangePcStatus,
  ExchangeQueued,
  ExchangeService,
  ExchangeSpace,
} from '../types';

/** Rust answers with a short code string on failure; keep it as the error message. */
const call = <T>(cmd: string, args?: Record<string, unknown>): Promise<T> =>
  invoke<T>(cmd, args).catch((e: unknown) => {
    throw new Error(typeof e === 'string' ? e : 'failed');
  });

type Wire =
  | { type: 'received'; session: number }
  | { type: 'answer'; session: number; id: string; state: ExchangeAnswer['state'] }
  | { type: 'closed'; session: number; reason: string | null; minutes: number | null }
  | { type: 'file'; session: number; token: string; progress: boolean };

/** Subscribes to a shell event; the returned function unsubscribes (also before `listen` resolved). */
function on<T>(name: string, cb: (payload: T) => void): () => void {
  let off: (() => void) | null = null;
  let gone = false;
  void listen<T>(name, (e) => cb(e.payload)).then((un) => {
    if (gone) un();
    else off = un;
  });
  return () => {
    gone = true;
    off?.();
  };
}

/** Preview bytes (JPEG) as a blob; none when the shell answered with nothing. */
async function thumb(cmd: string, token: string): Promise<Blob | null> {
  const bytes = await invoke<ArrayBuffer>(cmd, { token }).catch(() => null);
  if (!bytes || bytes.byteLength === 0) return null;
  return new Blob([bytes], { type: 'image/jpeg' });
}

/**
 * WebView2 (Windows) hands `File` objects of a drop to the shell, which reads their paths there
 * (`src-tauri/src/exchange_drop.rs`); the page never sees a path.
 */
interface WebView2 {
  postMessageWithAdditionalObjects?: (message: string, objects: unknown[]) => void;
}

function webview2(): WebView2 | null {
  const chrome = (globalThis as { chrome?: { webview?: WebView2 } }).chrome;
  return chrome?.webview?.postMessageWithAdditionalObjects ? chrome.webview : null;
}

/**
 * Device exchange in the native shell (`src-tauri/src/exchange.rs` on the PC,
 * `exchange_client.rs` on the phone). Widening a grant at the PC is asked by Windows in a native
 * dialog this page cannot answer.
 */
export function createExchange(side: 'pc' | 'phone' | null): ExchangeService {
  if (side === 'pc') {
    return {
      ...noExchange,
      side,
      status: () => call<ExchangePcStatus>('exchange_status'),
      send: (peer, item) => call<void>('exchange_send', { peer, ...item }),
      take: () => call<{ items: ExchangeItem[]; answers: ExchangeAnswer[] }>('exchange_take'),
      confirm: (items, answers = []) => call<void>('exchange_confirm', { items, answers }),
      setEnabled: (enabled) => call<void>('exchange_set_enabled', { enabled }),
      setDevice: (id, on, paused) => call<void>('exchange_set_device', { id, on, paused }),
      onChanged: (cb) => on('exchange://changed', () => cb()),
      files: () => call<ExchangeFile[]>('exchange_files'),
      onFile: (cb) =>
        on<{ token: string; progress: boolean }>('exchange://file', (p) => cb(p.token, p.progress)),
      pickFiles: (peer) => call<ExchangeQueued>('exchange_pick_files', { peer }),
      dropFiles: (peer, files) => {
        const wv = webview2();
        if (!wv?.postMessageWithAdditionalObjects || files.length === 0) return false;
        wv.postMessageWithAdditionalObjects(`nemo-exchange-drop:${peer}`, files);
        return true;
      },
      dragStarted: () => call<void>('exchange_drag_start').catch(() => undefined),
      onDropped: (cb) =>
        on<{ queued: ExchangeQueued; error: string | null }>('exchange://dropped', (p) => cb(p)),
      answerFiles: (tokens, yes) => call<number>('exchange_answer', { tokens, yes }),
      withdrawFile: (token) => call<boolean>('exchange_withdraw', { token }),
      forgetFiles: (tokens) => call<void>('exchange_forget', { tokens }),
      resendFile: (token) => call<string>('exchange_resend', { token }),
      openFile: (token) => call<void>('exchange_open_file', { token }),
      revealFile: (token) => call<void>('exchange_reveal', { token }),
      readFile: (token) =>
        call<ArrayBuffer>('exchange_read', { token }).then((bytes) => new Blob([bytes])),
      thumbnail: (token) => thumb('exchange_thumb', token),
      folder: () => call<ExchangeFolder>('exchange_folder'),
      chooseFolder: () => call<'set' | 'refused' | 'cancelled'>('exchange_choose_folder'),
      resetFolder: () => call<void>('exchange_reset_folder'),
      revealFolder: () => call<void>('exchange_reveal_folder'),
    };
  }
  if (side === 'phone') {
    return {
      ...noExchange,
      side,
      take: async () => ({
        items: await call<ExchangeItem[]>('exchange_client_take'),
        answers: [],
      }),
      confirm: (items) => call<void>('exchange_client_confirm', { items }),
      files: () => call<ExchangeFile[]>('exchange_client_files'),
      sendFile: (token) => call<string>('exchange_client_send_file', { token }),
      pickFiles: () => call<ExchangeQueued>('exchange_client_pick'),
      sendShared: () => call<ExchangeQueued>('exchange_client_send_shared'),
      answerFiles: (tokens, yes) => call<number>('exchange_client_answer', { tokens, yes }),
      withdrawFile: (token) => call<boolean>('exchange_client_withdraw', { token }),
      forgetFiles: (tokens) => call<void>('exchange_client_forget', { tokens }),
      resendFile: (token) => call<string>('exchange_client_resend', { token }),
      shareFile: (token) => call<void>('exchange_client_share', { token }),
      saveFileAs: (token) => call<boolean>('exchange_client_save', { token }),
      thumbnail: (token) => thumb('exchange_client_thumb', token),
      space: () => call<ExchangeSpace>('exchange_client_space'),
      open: async (onEvent: (e: ExchangeEvent) => void) => {
        // every `open` has its own channel; once its session is closed (or never opened) the
        // channel says nothing more
        let live = true;
        const channel = new Channel<Wire>();
        channel.onmessage = (w) => {
          // a file's last state (paused, queued again) comes as the session ends: always passed
          if (w.type === 'file') {
            onEvent({ type: 'file', token: w.token, progress: w.progress });
            return;
          }
          if (!live) return;
          if (w.type === 'received') onEvent({ type: 'received' });
          else if (w.type === 'answer') onEvent({ type: 'answer', id: w.id, state: w.state });
          else {
            live = false;
            onEvent({ type: 'closed', reason: w.reason, minutes: w.minutes });
          }
        };
        let session: number;
        try {
          // the language names a file whose own name says nothing („Datei“ / „File“)
          session = await call<number>('exchange_client_open', {
            onEvent: channel,
            lang: getLang(),
          });
        } catch (e) {
          live = false;
          throw e;
        }
        return {
          send: (item) => call<void>('exchange_client_send', { session, ...item }),
          ping: () => call<void>('exchange_client_ping', { session }),
          close: () => {
            live = false;
            return call<void>('exchange_client_close', { session });
          },
        };
      },
    };
  }
  return noExchange;
}
