import { createFakeDisk } from './fakeDisk';
import { loggedFetch } from '@/core/net/netlog';
import { now } from '@/core/time/now';
import { createFakeLocalApi } from './fakeLocalApi';
import { createFakeVaultBridge } from './fakeVaultBridge';
import { createFakeLanHub, noLanHub } from './fakeLanHub';
import { createFakeRemoteHost } from './fakeRemoteHost';
import { createFakeRemote } from './fakeRemote';
import { createFakeExchange, readFakeClipboard } from './fakeExchange';
import { noExchange } from './noExchange';
import { noRemote } from './noRemote';
import { noRemoteHost } from './noRemoteHost';
import { createFakeLanClient, createFakeLanWatch, noLanClient, noLanWatch } from './fakeLanClient';
import { noDeviceWipe } from './deviceWipe';
import { createFakeBrowser } from './fakeBrowser';
import { createFakeLocalModel } from './fakeLocalModel';
import { createFakeCustomTabs } from './fakeCustomTabs';
import { createFakeLaunch } from './fakeLaunch';
import { createFakeDownloads } from './fakeDownloads';
import { createFakePaymentNotes } from './fakePaymentNotes';
import { createFakeBankFolder } from './fakeBankFolder';
import { createFakeSnip } from './fakeSnip';
import { createFakeTorrent } from './fakeTorrent';
import { createFakeSystem } from './fakeSystem';
import { noOptimize } from './optimize';
import { noLocalModel, type LocalModelService } from './localModel';
import { createDeviceKeyStore } from '@/core/secrets/deviceKey';
import { localNotificationService } from '@/core/notifications/service';
import { isOpenableUrl, warnRefused } from './openUrl';
import type {
  DisplayService,
  DesktopService,
  PlatformKind,
  PlatformService,
  SaveFileRequest,
  ShareService,
} from './types';

/**
 * `--mode e2e` and the seeded Dev-Preview build `--mode e2e-seed` (screenshots) use the fakes. A module constant, not a
 * function: Rollup folds it to `false` in production and drops every fake from the start path (bundle budget).
 */
const IS_E2E = import.meta.env.MODE === 'e2e' || import.meta.env.MODE === 'e2e-seed';

/** Injected at build time from `web/package.json` (see vite.config.ts). */
declare const __APP_VERSION__: string;

const toBlob = (req: SaveFileRequest): Blob =>
  req.data instanceof Blob ? req.data : new Blob([req.data as BlobPart], { type: req.mime });

export function browserDownload(req: SaveFileRequest): void {
  const url = URL.createObjectURL(toBlob(req));
  const a = document.createElement('a');
  a.href = url;
  a.download = req.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a moment to start the download before releasing the blob.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Shared by both implementations: hidden page = background (also fires when a window is minimised). */
export function onPageHidden(callback: () => void): () => void {
  const handler = () => {
    if (document.visibilityState === 'hidden') callback();
  };
  document.addEventListener('visibilitychange', handler);
  return () => document.removeEventListener('visibilitychange', handler);
}

export interface SensitiveClipboard {
  writeSensitive(text: string, clearAfterMs: number): Promise<void>;
  clearSensitive(): Promise<void>;
  /**
   * Whether `text` may be the secret Nemo copied itself („Zwischenablage senden“ never sends it): the one still pending
   * here, or – after Android ended the app before its clear ran – any clip marked sensitive within an hour of Nemo's
   * last secret copy (`marked`: the source's `EXTRA_IS_SENSITIVE`; Android 13+ clears the clipboard after an hour).
   */
  isOwnSensitive(text: string, marked: boolean): boolean;
  /** Nemo put plain text on the clipboard via this service's `writeText`: the secret is gone, nothing is left to clear. */
  overwritten(): void;
}

/** When Nemo last copied a secret – the time only, never the text or a hash of it (device-local). */
const SECRET_MARK = '__tmSecretCopiedAt';
/** Android 13+ (the only one that marks a clip sensitive) clears the clipboard by itself after an hour. */
export const SECRET_MARK_MS = 60 * 60 * 1000;

function readSecretMark(): number | null {
  try {
    const at = Number(localStorage.getItem(SECRET_MARK));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch {
    return null;
  }
}

function writeSecretMark(at: number | null): void {
  try {
    if (at === null) localStorage.removeItem(SECRET_MARK);
    else localStorage.setItem(SECRET_MARK, String(at));
  } catch {
    // storage blocked: only the in-memory check is left
  }
}

const UNKNOWN = Symbol('unknown clipboard content');
/** Where a native backstop clears on time, a late page timer (frozen in the background) never wipes blind either:
 *  the same two minutes as the alarm's own limit (`plugins/clip-clear` `ClearRules.LATE_MS`). */
const BACKSTOP_LATE_MS = 2 * 60 * 1000;

/** Clipboard helper on top of any pair of read/write/clear primitives. */
export function sensitiveClipboard(
  io: {
    write(text: string): Promise<void>;
    read(): Promise<string | undefined>;
    clear(): Promise<void>;
    /**
     * Native clear at the due time that also runs while the app's own timer is frozen in the background (Android:
     * `plugins/clip-clear`). Dropped once this side has decided; kept when a clear was refused.
     */
    backstop?: {
      /** Resolves whether an alarm was really set (not below Android 8, nor where exact alarms are refused). */
      schedule(delayMs: number): Promise<boolean>;
      cancel(): Promise<void>;
    };
  },
  /** Keep the time mark of the last secret copy (only where the phone reads the clipboard on a tap, package 4). */
  opts: { mark?: boolean } = {},
): SensitiveClipboard {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: string | undefined;
  /** Until when a wipe may go ahead without seeing the clipboard: for a fresh copy always (with a backstop until two
   *  minutes past its due time), for a retry only until its own due time (by then the user may well have copied
   *  something of their own). */
  let blindUntil = Infinity;
  let dueAt = 0;
  /** Counts what Nemo put on the clipboard: a clear whose read was overtaken by a newer copy does not wipe. */
  let copies = 0;
  const hasWindow = typeof window !== 'undefined';
  // A reload or closing the page kills the timer: wipe on the way out instead (best effort, the page may be gone
  // before the clipboard answers). A switch to another app does not wipe (the timer does; a vault lock in front wipes at once).
  const wipeNow = () => void clearIfUnchanged();
  // in order: a cancel never overtakes the schedule it is meant to drop
  let backstop: Promise<void> = Promise.resolve();
  /** A schedule was asked for since the last cancel (the native side may have set nothing; its cancel is a no-op). */
  let armed = false;
  const toBackstop = (call: (b: NonNullable<typeof io.backstop>) => Promise<unknown>) => {
    const b = io.backstop;
    if (b)
      backstop = backstop
        .then(() => call(b))
        .then(
          () => undefined,
          () => undefined,
        );
  };
  // only while no newer copy took over (its own alarm must stay)
  const dropBackstop = () => {
    if (!armed || pending !== undefined) return;
    armed = false;
    toBackstop((b) => b.cancel());
  };
  const watch = (events: readonly ('pagehide' | 'focus')[]) => {
    if (!hasWindow) return;
    for (const type of ['pagehide', 'focus'] as const) window.removeEventListener(type, wipeNow);
    for (const type of events) window.addEventListener(type, wipeNow);
  };

  /**
   * Wipes only our own value: never something the user copied in the meantime. If we cannot tell, wipe – unless this
   * is a retry after the secret's own time ran out: by then the user may well have copied something of their own.
   */
  async function clearIfUnchanged(): Promise<void> {
    const text = pending;
    const blind = now() < blindUntil;
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
    blindUntil = Infinity;
    watch([]);
    if (text === undefined) return;
    const copy = copies;
    try {
      const current = await io.read().catch(() => UNKNOWN);
      if (copies !== copy) return; // Nemo copied something else meanwhile: that one decides
      // cannot tell (a refused read, or a shell that reports it as empty) and past the due time: leave it alone
      if (!blind && current !== text) {
        // something else readable is on it: ours is gone, the mark goes too
        if (typeof current === 'string') {
          if (opts.mark) writeSecretMark(null);
          dropBackstop();
        }
        return;
      }
      if (current === UNKNOWN || current === undefined || current === text) await io.clear();
      // cleared, or replaced by the user: Nemo's secret is no longer on the clipboard
      if (opts.mark) writeSecretMark(null);
      dropBackstop();
    } catch {
      // Clipboard access denied (a hidden or unfocused page, e.g. a lock in the background): keep it as ours and try
      // again when the page has the focus back – unless a newer copy took over meanwhile.
      if (pending === undefined && copies === copy) {
        pending = text;
        blindUntil = dueAt;
        watch(['pagehide', 'focus']);
      }
    }
  }

  return {
    async writeSensitive(text, clearAfterMs) {
      await io.write(text); // a refused write keeps the previous secret's timer
      copies++;
      clearTimeout(timer);
      pending = text;
      dueAt = now() + clearAfterMs;
      blindUntil = Infinity;
      if (opts.mark) writeSecretMark(now());
      timer = setTimeout(() => void clearIfUnchanged(), clearAfterMs);
      armed = Boolean(io.backstop);
      const copy = copies;
      const due = dueAt;
      toBackstop(async (b) => {
        if (copies !== copy) return; // a newer copy took over before this call ran: its own schedule decides
        // only an alarm that is really set narrows the page's own blind wipe (fail closed otherwise); the time left
        // is taken when the queued call runs. The page counts on the wall clock, the alarm on the phone's uptime: a
        // clock change shifts the two windows apart by that much, accepted (they are minutes long).
        if (
          (await b.schedule(Math.max(0, due - now()))) &&
          copies === copy &&
          pending !== undefined &&
          blindUntil === Infinity
        ) {
          blindUntil = due + BACKSTOP_LATE_MS;
        }
      });
      watch(['pagehide']);
    },
    clearSensitive: clearIfUnchanged,
    overwritten() {
      copies++;
      if (pending !== undefined) {
        clearTimeout(timer);
        timer = undefined;
        pending = undefined;
        blindUntil = Infinity;
        watch([]);
        if (opts.mark) writeSecretMark(null);
      }
      dropBackstop(); // also while a clear is still reading: it now leaves the clipboard alone
    },
    isOwnSensitive(text, marked) {
      if (pending !== undefined) return pending === text;
      const at = opts.mark ? readSecretMark() : null;
      return marked && at !== null && now() - at < SECRET_MARK_MS;
    },
  };
}

/**
 * The clipboard service from its parts: plain copy, the sensitive copy, and – where the phone sends the clipboard
 * (package 4) – `readOnTap`, which never offers what Nemo itself copied as a secret (`own`).
 */
export function clipboardService(
  writeText: (text: string) => Promise<void>,
  sensitive: SensitiveClipboard,
  readRaw?: () => Promise<{ text: string; sensitive: boolean } | null>,
): PlatformService['clipboard'] {
  const { isOwnSensitive, writeSensitive, clearSensitive, overwritten } = sensitive;
  const base: PlatformService['clipboard'] = {
    async writeText(text) {
      await writeText(text);
      overwritten();
    },
    writeSensitive,
    clearSensitive,
  };
  if (!readRaw) return base;
  return {
    ...base,
    async readOnTap() {
      const raw = await readRaw();
      if (!raw?.text) return null;
      return {
        text: raw.text,
        sensitive: raw.sensitive,
        own: isOwnSensitive(raw.text, raw.sensitive),
      };
    },
  };
}

/** E2E phone only: it reads the fake's clipboard on a tap and keeps the secret time mark (package 4). */
function fakePhoneReadsClip(): boolean {
  return IS_E2E && e2eKind() === 'android';
}

/** E2E builds only: lets a browser test pose as another platform (`localStorage.__tmPlatformKind`). */
function e2eKind(): PlatformKind {
  try {
    const v = localStorage.getItem('__tmPlatformKind');
    if (v === 'desktop' || v === 'android') return v;
  } catch {
    // Storage blocked: stay a plain browser.
  }
  return 'web';
}

/**
 * E2E builds posing as desktop only, opt-in per test (`localStorage.__tmLocalModel`): `ready` = a build
 * with the model (fake download), `tight` = the same with only 1 GB free on the models volume, `build`
 * = a build without it. Anything else keeps the browser's answer.
 */
function e2eLocalModel(): LocalModelService {
  let mode: string | null = null;
  try {
    mode = localStorage.getItem('__tmLocalModel');
  } catch {
    // Storage blocked: no model.
  }
  if (mode === 'ready') return createFakeLocalModel();
  if (mode === 'tight') return createFakeLocalModel({ freeBytes: 1024 ** 3 });
  if (mode === 'build') {
    return {
      ...noLocalModel,
      supported: true,
      status: () => Promise.resolve({ unavailable: 'build', models: [], devices: [] }),
    };
  }
  return noLocalModel;
}

const unsupported = (): Promise<never> => Promise.reject(new Error('Not available in the browser'));

/** The DOM event the native shell dispatches into the capture window each time it opens. */
export const CAPTURE_OPEN_EVENT = 'tm-capture-open';

export const onCaptureOpenEvent = (callback: () => void): (() => void) => {
  window.addEventListener(CAPTURE_OPEN_EVENT, callback);
  return () => window.removeEventListener(CAPTURE_OPEN_EVENT, callback);
};

/** The DOM event the native shell dispatches into the main window for the vault search key. */
export const VAULT_SEARCH_EVENT = 'tm-vault-search';

export const onVaultSearchEvent = (callback: () => void): (() => void) => {
  window.addEventListener(VAULT_SEARCH_EVENT, callback);
  return () => window.removeEventListener(VAULT_SEARCH_EVENT, callback);
};

/** The DOM event the native shell dispatches into the main window for the voice input key. */
export const VOICE_TOGGLE_EVENT = 'tm-voice-toggle';

export const onVoiceToggleEvent = (callback: () => void): (() => void) => {
  window.addEventListener(VOICE_TOGGLE_EVENT, callback);
  return () => window.removeEventListener(VOICE_TOGGLE_EVENT, callback);
};

/** No tray, hotkey or autostart in a browser; the capture page itself still works there. */
export const webDesktop: DesktopService = {
  supported: false,
  setHotkey: async () => 'failed',
  setVaultHotkey: async () => 'failed',
  setVoiceHotkey: async () => 'failed',
  setCloseToTray: async () => undefined,
  setTrayLabels: async () => undefined,
  setAutostart: async () => undefined,
  autostart: async () => false,
  info: async () => ({ portable: false }),
  dataDir: async () => undefined,
  openDataDir: async () => undefined,
  showMain: async () => undefined,
  hideCapture: async () => undefined,
  readClipboard: () => navigator.clipboard.readText().catch(() => undefined),
  onCaptureOpen: onCaptureOpenEvent,
  onVaultSearch: onVaultSearchEvent,
  onVoiceToggle: onVoiceToggleEvent,
};

/** The PWA receives shares through its web manifest (`share_target`), not through this service. */
export const webShare: ShareService = { supported: false, takePending: async () => undefined };

/** Browser: the Fullscreen API and the screen wake lock; immersive mode does not exist here. */
export function createWebDisplay(
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): DisplayService {
  const supported = typeof doc?.documentElement?.requestFullscreen === 'function';
  return {
    fullscreenSupported: supported,
    async setFullscreen(on) {
      if (!supported || !doc) return;
      try {
        if (on && !doc.fullscreenElement) await doc.documentElement.requestFullscreen();
        else if (!on && doc.fullscreenElement) await doc.exitFullscreen();
      } catch {
        // Refused without a user gesture or by the embedder; the cockpit works without it.
      }
    },
    isFullscreen: async () => !!doc?.fullscreenElement,
    setImmersive: async () => undefined,
    setKeepAwake: createWakeLock(),
  };
}

/** `navigator.wakeLock` where it exists; released again on `false`. */
function createWakeLock(): DisplayService['setKeepAwake'] {
  let lock: WakeLockSentinel | undefined;
  return async (on) => {
    try {
      if (on && !lock && typeof navigator !== 'undefined')
        lock = await navigator.wakeLock?.request('screen');
      else if (!on && lock) {
        await lock.release();
        lock = undefined;
      }
    } catch {
      lock = undefined; // not granted (hidden tab, battery saver): nothing to hold
    }
  };
}

export function createWebPlatform(): PlatformService {
  return {
    kind: IS_E2E ? e2eKind() : 'web',
    isNative: false,
    fetch: loggedFetch((input, init) => fetch(input, init)),
    notifications: localNotificationService,
    async saveFile(req) {
      browserDownload(req);
      return 'saved';
    },
    clipboard: clipboardService(
      (text) => navigator.clipboard.writeText(text),
      sensitiveClipboard(
        {
          write: (text) => navigator.clipboard.writeText(text),
          read: () => navigator.clipboard.readText(),
          clear: () => navigator.clipboard.writeText(''),
        },
        { mark: fakePhoneReadsClip() },
      ),
      // E2E phone only: the fake's clipboard (`__exchangeFake.setClipboard`); the PWA never sends it
      fakePhoneReadsClip() ? readFakeClipboard : undefined,
    ),
    app: {
      version: async () => (typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'),
      async openUrl(url) {
        // stored links decide the address: only web pages, mail and phone numbers (`isOpenableUrl`)
        if (!isOpenableUrl(url, 'web')) return warnRefused(url);
        window.open(url.trim(), '_blank', 'noopener,noreferrer');
      },
    },
    files: {
      write: unsupported,
      list: unsupported,
      remove: unsupported,
    },
    // The PWA updates through its service worker (see pwa/UpdatePrompt).
    updater: {
      supported: false,
      check: async () => undefined,
      install: unsupported,
    },
    // OS keystore (Windows Credential Manager / Android Keystore) is planned as step 11b.
    secrets: createDeviceKeyStore(),
    // No biometric hardware access from a web page.
    biometrics: {
      available: async () => false,
      seal: unsupported,
      unseal: unsupported,
      has: async () => false,
      remove: async () => undefined,
    },
    screen: { setSecure: async () => undefined },
    display: createWebDisplay(),
    // No listening sockets in a browser: OAuth logins that need a loopback redirect are desktop-only.
    oauth: { supported: false, start: unsupported },
    // E2E builds only: a stand-in for the native server (the branch is removed from other builds).
    localApi: IS_E2E
      ? createFakeLocalApi()
      : { supported: false, start: unsupported, setTokens: unsupported, stop: async () => {} },
    // E2E builds only: a stand-in for the native pipe server (the extension tests call into it).
    vaultBridge: IS_E2E
      ? createFakeVaultBridge()
      : {
          supported: false,
          start: unsupported,
          stop: async () => undefined,
          register: unsupported,
          unregister: unsupported,
          status: unsupported,
        },
    // E2E builds only: a stand-in for the home-network hub of the desktop shell.
    lanHub: IS_E2E ? createFakeLanHub() : noLanHub,
    // E2E builds only: a stand-in for the PC's remote-control settings.
    remoteHost: IS_E2E ? createFakeRemoteHost() : noRemoteHost,
    // E2E builds only: the demo PC "PC-Sven" for the phone's remote control.
    remote: IS_E2E ? createFakeRemote() : noRemote,
    // E2E builds only: device exchange with the demo phone „Pixel 7“ (PC) or the demo PC (phone).
    exchange: IS_E2E
      ? e2eKind() === 'android'
        ? createFakeExchange('phone')
        : e2eKind() === 'desktop'
          ? createFakeExchange('pc')
          : noExchange
      : noExchange,
    lanClient: IS_E2E ? createFakeLanClient() : noLanClient,
    lanWatch: IS_E2E ? createFakeLanWatch() : noLanWatch,
    deviceWipe: noDeviceWipe,
    // E2E builds only: an invented folder tree instead of the native scan.
    disk: IS_E2E
      ? createFakeDisk()
      : {
          supported: false,
          optimize: noOptimize,
          listDrives: unsupported,
          startScan: unsupported,
          cancelScan: unsupported,
          pauseScan: unsupported,
          dropScan: unsupported,
          liveScan: unsupported,
          children: unsupported,
          node: unsupported,
          query: unsupported,
          steamGames: unsupported,
          knownPlaces: unsupported,
          placeSizes: unsupported,
          recycleSize: unsupported,
          nodePath: unsupported,
          reveal: unsupported,
          canDelete: unsupported,
          planDelete: unsupported,
          runDelete: unsupported,
          cancelDelete: unsupported,
          findDuplicates: unsupported,
          cancelDuplicates: unsupported,
        },
    // E2E builds only: invented facts instead of the native reading.
    system: IS_E2E
      ? createFakeSystem()
      : {
          supported: false,
          info: unsupported,
          processes: unsupported,
          diskIo: unsupported,
          openTaskManager: unsupported,
        },
    // E2E builds only: invented download jobs, no network.
    downloads: IS_E2E
      ? createFakeDownloads()
      : {
          supported: false,
          watch: unsupported,
          defaultDir: unsupported,
          pickDir: unsupported,
          add: unsupported,
          pause: unsupported,
          resume: unsupported,
          remove: unsupported,
          setLimit: unsupported,
          setJobLimit: unsupported,
          verify: unsupported,
          reveal: unsupported,
          read: unsupported,
        },
    // E2E builds only: invented torrents, no peers, no network.
    torrent: IS_E2E
      ? createFakeTorrent()
      : {
          supported: false,
          configure: unsupported,
          stop: unsupported,
          preview: unsupported,
          add: unsupported,
          pause: unsupported,
          resume: unsupported,
          remove: unsupported,
          watch: unsupported,
          pickFile: unsupported,
        },
    launch: createFakeLaunch(IS_E2E && e2eKind() === 'desktop'),
    customTabs: createFakeCustomTabs(IS_E2E && e2eKind() === 'android'),
    // E2E builds only: tabs are faked, no page is loaded.
    browser:
      IS_E2E && e2eKind() === 'desktop'
        ? createFakeBrowser()
        : {
            supported: false,
            open: unsupported,
            navigate: unsupported,
            back: unsupported,
            forward: unsupported,
            reload: unsupported,
            close: unsupported,
            show: unsupported,
            setZoom: unsupported,
            configure: unsupported,
            clearData: unsupported,
          },
    localModel: IS_E2E && e2eKind() !== 'web' ? e2eLocalModel() : noLocalModel,
    desktop: webDesktop,
    share: webShare,
    // E2E desktop builds only: the watched bank folder without a file system.
    ...(IS_E2E && e2eKind() === 'desktop' ? { bankFolder: createFakeBankFolder() } : {}),
    // E2E desktop builds only: the native screenshot snip without an overlay.
    ...(IS_E2E && e2eKind() === 'desktop' ? { snip: createFakeSnip() } : {}),
    // E2E Android builds only: payment notifications without a listener (finance package 5).
    ...(IS_E2E && e2eKind() === 'android' ? { paymentNotes: createFakePaymentNotes() } : {}),
    lifecycle: { onBackground: onPageHidden },
  };
}
