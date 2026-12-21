import type { NotificationService } from '@/core/notifications/service';
import type { SecretStore } from '@/core/secrets/types';
import type { UpdateService } from '@/core/update/types';
import type { DiskService } from './disk';
import type { LocalModelService } from './localModel';
import type { BrowserService } from './browser';
import type { CustomTabsService } from './customTabs';
import type { DeviceWipeService } from './deviceWipe';
import type { LaunchService } from './launch';
import type { DownloadsService } from './downloads';
import type { TorrentService } from './torrent';
import type { SystemService } from './system';

/**
 * Everything that differs between running in a browser (PWA) and inside the native Tauri shell.
 * The rest of the app only talks to this interface (`getPlatform()`); there are no scattered
 * "am I in Tauri?" checks (enforced by ESLint, see `core/platform` in docs/RULES.md).
 */
export type PlatformKind = 'web' | 'desktop' | 'android';

export interface SaveFileRequest {
  fileName: string;
  data: string | Uint8Array | Blob;
  mime: string;
}

/** Texts of the system biometric prompt (they come from the app: the UI is German only). */
export interface BiometricPromptText {
  title: string;
  subtitle: string;
  cancel: string;
}

export type UnsealResult =
  | { status: 'ok'; secret: Uint8Array<ArrayBuffer> }
  /** The user dismissed the prompt. */
  | { status: 'cancelled' }
  /** Nothing is sealed under that name. */
  | { status: 'missing' }
  /** The device's biometrics changed; the sealed secret was destroyed by the OS. */
  | { status: 'invalidated' };

/**
 * A biometric gate in front of one small secret (the vault's data key). `available()` is false in the
 * browser and wherever the device has no enrolled biometrics / Windows Hello.
 */
export interface BiometricService {
  available(): Promise<boolean>;
  /** Stores `secret` behind the biometric prompt. `cancelled` = the user dismissed the prompt. */
  seal(
    name: string,
    secret: Uint8Array<ArrayBuffer>,
    prompt: BiometricPromptText,
  ): Promise<'sealed' | 'cancelled'>;
  unseal(name: string, prompt: BiometricPromptText): Promise<UnsealResult>;
  has(name: string): Promise<boolean>;
  remove(name: string): Promise<void>;
}

/** Screen-level protection (Android FLAG_SECURE); a no-op elsewhere. */
export interface ScreenService {
  setSecure(enabled: boolean): Promise<void>;
}

/**
 * What the cockpit needs from the window: full screen (desktop window, browser Fullscreen API),
 * Android immersive mode (system bars hidden, a swipe shows them briefly) and keeping the screen
 * on. Every part degrades to a no-op where it does not exist, so callers never branch on the kind.
 */
export interface DisplayService {
  /** True where `setFullscreen` does something (a desktop window, a browser with the Fullscreen API). */
  readonly fullscreenSupported: boolean;
  setFullscreen(on: boolean): Promise<void>;
  isFullscreen(): Promise<boolean>;
  /** Android only: hide status and navigation bars. */
  setImmersive(on: boolean): Promise<void>;
  /** Keep the screen on (Android window flag, browser wake lock). */
  setKeepAwake(on: boolean): Promise<void>;
  /**
   * Android only: the phone's two hardware volume keys. Absent where there is no such thing.
   * `hold(true)` hands them to the app for a short lease (a few seconds: ask again while they
   * are wanted – if nobody asks, they return to the phone by themselves); `hold(false)` gives
   * them back at once. While held, a press arrives on `onKey` and does not change the phone's
   * volume (`repeat`: the key is being held down).
   */
  volumeKeys?: {
    hold(on: boolean): Promise<void>;
    onKey(callback: (key: 'up' | 'down', repeat: boolean) => void): () => void;
  };
}

/**
 * Receives the redirect of an OAuth "installed app" login on a one-shot loopback port
 * (`http://127.0.0.1:<port>/callback`). Only the desktop shell can; elsewhere `supported` is false.
 */
export interface OAuthLoopback {
  supported: boolean;
  /**
   * Binds the port. Call `wait` after the browser was opened with `redirectUri`. `preferredPort`
   * takes exactly that port or rejects with `port-busy: …` (providers that check the URI exactly).
   */
  start(opts?: { preferredPort?: number }): Promise<{
    redirectUri: string;
    /** Resolves with the authorization code; rejects with `timeout`, `denied: …` or `listen-failed: …`. */
    wait(state: string, timeoutSeconds?: number): Promise<{ code: string }>;
  }>;
}

/** A request to the local AI import API that passed the native checks (Host, Origin, token, limits). */
export interface LocalApiRequest {
  id: number;
  /** Id of the token that authenticated it (never the token itself). */
  tokenId: string;
  method: string;
  path: string;
  query: string;
  idempotencyKey: string | null;
  body: string | null;
}

export interface LocalApiServerToken {
  id: string;
  /** SHA-256 of the token, hex. */
  hash: string;
  expiresAt: number | null;
}

/** Loopback-only HTTP server of the desktop shell (`src-tauri/crates/local-api`); elsewhere unsupported. */
/** One request the native host relayed from the browser extension (already stamped with its origin). */
export interface VaultBridgeRequest {
  id: number;
  /** JSON text; validated by the app (`modules/accounts/bridge`), never trusted here. */
  body: string;
}

export interface VaultBridgeRegistration {
  browsers: { browser: string; registered: boolean }[];
  /** The manifest file names the executable that is running now. */
  upToDate: boolean;
  manifest: string;
}

export type VaultBridgeStartError = 'channel-taken' | 'failed';

/** Why the home-network hub does not listen (`lan_hub_status`). */
export type LanHubOffReason =
  'nothing-wanted' | 'unreadable' | 'no-home' | 'public-network' | 'no-network';

/** A device asking to pair; the PC shows `name` (plain text, the device's own claim) and `code`. */
export interface LanHubPending {
  attempt: number;
  name: string;
  code: string;
}

export interface LanHubStatus {
  running: boolean;
  state: 'off' | 'failed' | 'listening';
  reason?: LanHubOffReason | null;
  /** Windows files the network as "Public" and blocks incoming connections. */
  blocked: boolean;
  port?: number | null;
  pairingOpen: boolean;
  /** QR payload while a pairing window is open and the hub listens; renews itself. */
  qr?: string | null;
  pending?: LanHubPending | null;
  devices: number;
}

/** The versioned E2E data key (base64 of 32 bytes); handed to the web app only, never stored there raw. */
export interface LanHubDataKey {
  version: number;
  key: string;
}

/** A device's pairing result: the data key plus the hub it is pinned to (hex public key). */
export interface LanPairing extends LanHubDataKey {
  hub: string;
}

export interface LanHubDevice {
  /** Hex of the device's static key. */
  id: string;
  name: string;
  /** Unix seconds. */
  lastSeen?: number | null;
  revoked: boolean;
}

/**
 * Desktop only (Windows listens; elsewhere the hub stays off): the home-network sync hub of
 * `src-tauri/crates/lan-sync`. Every call rejects with a short code (`not-started`, `client-paired`,
 * `keystore-unavailable`, `busy`, `wrong-code`, `wiped` = a start during or within a minute after „Alle Daten
 * löschen“, …). Never logs, never stores the key in the web app
 * beyond the non-extractable `CryptoKey` the sync service imports.
 */
export interface LanHubService {
  supported: boolean;
  /** Starts the hub (idempotent) and returns its status and the current data key. */
  start(): Promise<{ status: LanHubStatus; dataKey: LanHubDataKey }>;
  stop(): Promise<void>;
  status(): Promise<LanHubStatus>;
  pairOpen(): Promise<void>;
  /**
   * "Koppeln": Rust asks in a native question with the name and code it holds (H6); the page
   * hands over no code. Rejects with `cancelled` when the user said no there.
   */
  pairConfirm(attempt: number): Promise<void>;
  pairCancel(): Promise<void>;
  devices(): Promise<LanHubDevice[]>;
  revoke(id: string): Promise<boolean>;
  /** "Schlüssel erneuern": new key version, the hub store is emptied, devices pair again. */
  rotate(): Promise<LanHubDataKey>;
  /** The hub-local client's request (JSON text in, JSON text out; same shape as remote clients). */
  request(body: string): Promise<string>;
  /** "Dieses Netz als Heimnetz verwenden". */
  setHome(): Promise<void>;
}

export type RemoteLevel = 'off' | 'media' | 'full';

/** What a paired device may do: level, "ended at the PC" (paused), "unlock the phone first". */
export interface RemoteHostGrant {
  level: RemoteLevel;
  paused: boolean;
  unlock: boolean;
  /** May switch the PC off (shut down, restart, sleep, sign out) – each time after a countdown at the PC. Needs a level; off with `level: 'off'`. */
  power: boolean;
  /** May start programs of this PC's own list. Needs mouse and keyboard; off below `full`. */
  programs: boolean;
}

/** One entry of this PC's program list as the settings page sees it: never a path. */
export interface RemoteHostProgram {
  slot: number;
  name: string;
}

/** This PC's program list as the settings page sees it. */
export interface RemoteHostPrograms {
  /** The list's epoch: a removal names it, so it never removes from a list that changed since. */
  version: number;
  list: RemoteHostProgram[];
}

export interface RemoteHostDevice extends RemoteHostGrant {
  /** Hex of the device's static key. */
  id: string;
  /** Plain text, the device's own claim. */
  name: string;
  /** Unix seconds of the last sync contact. */
  lastSeen?: number | null;
}

export interface RemoteHostStatus {
  /** This PC can be controlled at all (Windows). */
  supported: boolean;
  /** The master switch. */
  enabled: boolean;
  /**
   * A device that starts to control mouse and keyboard is told at the PC (a system
   * notification). Only `false` is "switched off": a reading without it counts as on.
   */
  notice?: boolean;
  /** Who controls this PC right now. */
  controller?: { id: string; name: string; level: RemoteLevel } | null;
  devices: RemoteHostDevice[];
}

/** Device exchange (`src-tauri/src/exchange*.rs`): what one item is. */
export type ExchangeKind = 'text' | 'link' | 'clip';

/** One message or link. `peer` = the other device's key (hex), `id` = 32 hex digits, `at` = ms. */
export interface ExchangeItem {
  peer: string;
  id: string;
  kind: ExchangeKind;
  body: string;
  at: number;
}

/** The other device's answer to an item this device sent. */
export type ExchangeAnswerState = 'delivered' | 'full' | 'rejected';

export interface ExchangeAnswer {
  peer: string;
  id: string;
  state: ExchangeAnswerState;
}

/** A paired device as the PC sees it. */
export interface ExchangeDevice {
  id: string;
  name: string;
  /** Unix **seconds** of the last sync contact. */
  lastSeen: number | null;
  /** Granted at this PC (and `paused` there). */
  on: boolean;
  paused: boolean;
  /** Has an exchange session open right now. */
  connected: boolean;
}

/** Where a file stands (`src-tauri/crates/lan-sync/src/exchange/store.rs` `FileState`). */
export type ExchangeFileState =
  | 'asking'
  | 'receiving'
  | 'sending'
  | 'paused'
  | 'done'
  | 'mismatch'
  | 'full'
  | 'failed'
  | 'cancelled'
  | 'declined'
  | 'withdrawn'
  | 'queued'
  | 'waiting'
  | 'refused';

/**
 * One file either way. Never a path: the shell names it by `token` (every file command takes
 * the token, package 2c). `name` is cleaned (in: the final name once in place); `risk` `plain` may be
 * opened on a click, `other` only shown in its folder; `reason`: `large` / `daily` (asking), a
 * refuse code (refused), `changed` (failed: the file changed after it was queued), `expired` (failed: a paused part was older than 24 h).
 */
export interface ExchangeFile {
  token: string;
  peer: string;
  id: string;
  direction: 'in' | 'out';
  name: string;
  size: number;
  mime: string;
  risk: 'plain' | 'other';
  state: ExchangeFileState;
  reason: string | null;
  /** Bytes written or read so far. */
  done: number;
  at: number;
}

export interface ExchangePcStatus {
  /** The hub runs on this PC. */
  running: boolean;
  /** The module is on at this PC (the hub's switch). */
  enabled: boolean;
  devices: ExchangeDevice[];
  /** What this PC queued and the devices have not taken yet (`full`: that device had no room). */
  queued: { peer: string; id: string; state: 'queued' | 'full' }[];
  /** Files both ways (package 2b-2). */
  files: ExchangeFile[];
}

/** The clipboard as read on a tap (package 4). */
export interface ClipboardRead {
  text: string;
  /** The app that copied it marked it sensitive (Android 13+ `EXTRA_IS_SENSITIVE`). */
  sensitive: boolean;
  /** Nemo copied it itself as a secret (`writeSensitive`) and it is still there: never sent. */
  own: boolean;
}

/** How full the phone's room for received files is (bytes; it takes at most `cap`). */
export interface ExchangeSpace {
  used: number;
  cap: number;
}

/** What queuing picked or dropped files gave: their tokens, and how many could not go. */
export interface ExchangeQueued {
  tokens: string[];
  /** Over 4 GB (or, on the phone, over what its queue has room for). */
  tooLarge: number;
  /** Not a readable file (a folder, gone, no access). */
  unreadable: number;
}

/** The PC's receive folder as the page may see it: its last name only, never a path. */
export interface ExchangeFolder {
  /** `null`: no folder may take files (both the chosen and the default one are refused). */
  name: string | null;
  /** Chosen at this PC (else `Downloads/Nemo`). */
  chosen: boolean;
}

/** What the phone's open session reports. `closed.reason`: `exchange-off`, `not-granted`, `paused`, `limit` (with `minutes`) or `null` (connection gone). */
export type ExchangeEvent =
  | { type: 'received' }
  | { type: 'answer'; id: string; state: ExchangeAnswerState }
  | { type: 'closed'; reason: string | null; minutes: number | null }
  /** A file changed: its state, or only its progress (at most four times a second). */
  | { type: 'file'; token: string; progress: boolean };

/** An open session of the phone with its PC. Calls reject with `closed` once it is over. */
export interface ExchangeSession {
  send(item: { id: string; kind: ExchangeKind; body: string }): Promise<void>;
  /** At least every 60 s while the session is wanted (the PC closes it after 120 s of silence). */
  ping(): Promise<void>;
  close(): Promise<void>;
}

/** Items and answers are named by the other device and the item's id (ids are per device). */
export interface ExchangeKey {
  peer: string;
  id: string;
}

/**
 * Device exchange. `side`: `pc` on the desktop (the hub), `phone` on Android, `null` elsewhere.
 * Errors are `Error(code)`. PC: `not-started` (hub off), `not-found`, `bad-peer`, `bad-id`,
 * `bad-kind`, `bad-item`, `outbox-full`, `storage`, `no-data-dir`, `internal`, and from the native
 * confirmation `cancelled`, `busy-controlled`, `asking`, `changed`. Phone `open`: `network`,
 * `no-answer`, `unknown-device` (also: not at home, or the PC has no device exchange), `not-paired`,
 * `keystore-unavailable`, `protocol`, `closed`, `exchange-off`, `not-granted`, `paused`,
 * `limit:<minutes>` – the same `limit` arrives on a `closed` event as `reason` + `minutes`.
 */
export interface ExchangeService {
  side: 'pc' | 'phone' | null;
  /** PC: the hub, the switch, the paired devices and the queue. */
  status(): Promise<ExchangePcStatus>;
  /** PC: queues an item for a paired device. */
  send(peer: string, item: { id: string; kind: ExchangeKind; body: string }): Promise<void>;
  /** Both: received items not taken over yet; PC also the answers not confirmed yet. */
  take(): Promise<{ items: ExchangeItem[]; answers: ExchangeAnswer[] }>;
  /** Both: the page stored these items (and, PC, answers); they leave the shell's files. */
  confirm(items: ExchangeKey[], answers?: ExchangeKey[]): Promise<void>;
  /** PC: the module at this PC. On with a stored grant is asked in a native dialog. */
  setEnabled(enabled: boolean): Promise<void>;
  /** PC: one device's grant. On / un-pause is asked in a native dialog. */
  setDevice(id: string, on: boolean, paused: boolean): Promise<void>;
  /** PC: something arrived or a device answered. Returns the unsubscribe. */
  onChanged(cb: () => void): () => void;
  /** Phone: opens a session with the paired PC (replaces an open one). */
  open(onEvent: (e: ExchangeEvent) => void): Promise<ExchangeSession>;
  /** Both: the files either way (no paths). */
  files(): Promise<ExchangeFile[]>;
  /** PC: a file changed (state, or progress at most four times a second). The phone hears it as a session event. */
  onFile(cb: (token: string, progress: boolean) => void): () => void;
  /**
   * Phone: queues a cached copy (its token from the picker or the share target, package 2c/3)
   * for the PC; it goes out on the open session or the next. Resolves to the file's token.
   * Errors: `not-found`, `too-large`, `not-paired`, `storage`.
   */
  sendFile(token: string): Promise<string>;
  /**
   * Phone (package 3): the files another app shared (held by the share target, `SharedContent.files`)
   * are copied and queued for the PC. The page never sees a path or a copy, only the files' tokens.
   * Errors: `not-paired`, `unavailable`, `storage`.
   */
  sendShared(): Promise<ExchangeQueued>;
  /**
   * Both (package 2c): the system's file dialog (PC: Rust's own, for `peer`; phone: the picker,
   * `peer` ignored); the chosen files are queued. Nothing chosen: PC rejects `cancelled`, the phone
   * resolves with no tokens. PC errors: `paused`, `busy-controlled`, `not-found`, `no-folder`.
   */
  pickFiles(peer: string): Promise<ExchangeQueued>;
  /**
   * PC (Windows): hands files dropped on the page to the shell (WebView2 gives Rust their paths;
   * the page never sees one). `false` where that is not possible – the page opens the dialog
   * instead. The outcome comes through `onDropped`.
   */
  dropFiles(peer: string, files: File[]): boolean;
  /**
   * PC: a drag entered the page. The shell takes the remote-control ticket now and queues the
   * drop only when no phone controlled mouse and keyboard since. The drop waits for it.
   */
  dragStarted(): Promise<void>;
  /** PC: the outcome of a drop (`error`: as `pickFiles`). */
  onDropped(cb: (outcome: { queued: ExchangeQueued; error: string | null }) => void): () => void;
  /** Both: _Annehmen_ (`yes`) or no for files that ask. Resolves to how many were answered. */
  answerFiles(tokens: string[], yes: boolean): Promise<number>;
  /** Both: takes an outgoing file out of the queue (cancelled at the other device if offered). */
  withdrawFile(token: string): Promise<boolean>;
  /** Both: removes finished cards (received files stay in their folder). */
  forgetFiles(tokens: string[]): Promise<void>;
  /** Both: „Nochmal senden“ (a new token). `gone`: the file is no longer there. */
  resendFile(token: string): Promise<string>;
  /** PC: opens a received file – only `plain`, checked by the shell. */
  openFile(token: string): Promise<void>;
  /** PC: shows a received file in its folder. */
  revealFile(token: string): Promise<void>;
  /**
   * PC: „Zu Unterlagen …“ (L1b) – the bytes of a received, finished file; only a harmless type (`plain`) of at most
   * 10 MB, checked by the shell (`exchange_read`), refused while a phone controls mouse and keyboard. Rejects with a
   * short code: `gone`, `too-large`, `not-readable`, `busy-controlled` (only while a phone controls this PC).
   */
  readFile(token: string): Promise<Blob>;
  /** Phone: the share sheet for a received file. */
  shareFile(token: string): Promise<void>;
  /** Phone: „Speichern unter“; `true` when saved. */
  saveFileAs(token: string): Promise<boolean>;
  /** Both: the preview of a received image (JPEG), or `null`. */
  thumbnail(token: string): Promise<Blob | null>;
  /** PC: the receive folder. */
  folder(): Promise<ExchangeFolder>;
  /** PC: Rust's folder dialog: `set`, `refused` (a startup, system or linked folder) or `cancelled`. */
  chooseFolder(): Promise<'set' | 'refused' | 'cancelled'>;
  /** PC: back to `Downloads/Nemo`. */
  resetFolder(): Promise<void>;
  /** PC: opens the receive folder. */
  revealFolder(): Promise<void>;
  /** Phone (package 4): how full its room for received files is; absent where there is none. */
  space?(): Promise<ExchangeSpace>;
}

/**
 * Desktop only: this PC's own remote-control settings (`src-tauri/src/remote.rs`). No call sends
 * input. Narrowing is immediate; every widening (a higher level, lifting a pause, dropping the
 * unlock request, the master switch, switching the notification off) is asked by the PC in a
 * native dialog first – the call
 * resolves after the answer. Errors are short codes: `not-started` (the hub is off), `cancelled`
 * (the person said no), `busy` (a question is already open), `busy-controlled` (not while mouse
 * and keyboard are controlled), `changed` (the grant changed while the question was open),
 * `not-found`, `failed`.
 */
export interface RemoteHostService {
  supported: boolean;
  status(): Promise<RemoteHostStatus>;
  setEnabled(enabled: boolean): Promise<void>;
  setDevice(id: string, grant: RemoteHostGrant): Promise<void>;
  /** The notification when a device starts to control mouse and keyboard. Off is asked at the PC. */
  setNotice(on: boolean): Promise<void>;
  /** "Fernsteuerung beenden": ends the session and pauses that device. `false`: nobody controlled. */
  end(): Promise<boolean>;
  /** This PC's program list (names only, at most 8) and its epoch. */
  programs(): Promise<RemoteHostPrograms>;
  /**
   * Adds an entry: the PC shows its own file dialog (programs and shortcuts only) and then asks
   * in a native dialog – the page names no file. Rejects with the codes above, or `full`,
   * `duplicate`, `bad-file`.
   */
  addProgram(): Promise<void>;
  /**
   * Removes an entry at once – from the list of epoch `version` (the one the page shows). Rejects
   * with `changed` when the list changed since (nothing removed), `failed` when it could not be
   * saved (removed for this run; the PC's list is empty after a restart).
   */
  removeProgram(slot: number, version: number): Promise<void>;
  /**
   * What Nemo on this PC is busy with right now (bit 1 cloud sync, bit 2 backup). Before a remote
   * "switch off" the phone hears it first; it never starts or stops anything.
   */
  reportBusy(bits: number): Promise<void>;
}

/** What the phone may ask of the PC in a media session: a fixed list, there is no "any key". */
export type RemoteAction =
  | 'play-pause'
  | 'next'
  | 'previous'
  | 'volume-up'
  | 'volume-down'
  | 'mute'
  | 'lock'
  /** Only to a PC whose `opened.power` is not `null` (an older PC would end the session). */
  | 'monitor-off';

/** Power at the PC (each but `cancel` runs only after the PC's 10 s countdown). A fixed list. */
export type RemotePowerAction =
  'sleep' | 'hibernate' | 'sign-out' | 'restart' | 'shut-down' | 'cancel';

/**
 * What the PC says about power – to an action, or unasked (the countdown ran out, or was stopped
 * at the PC). Every answer is the latest state of the countdown; none is paired with a request.
 * `working`: Nemo on the PC is still busy (sync, download, backup) – nothing started; asking again
 * with `despite` starts it.
 */
export type RemotePowerAnswer =
  | 'started'
  | 'working'
  | 'pending'
  | 'cancelled'
  | 'done'
  | 'not-granted'
  | 'locked'
  | 'limit'
  | 'failed';

/** The PC's power facts in `opened`. */
export interface RemotePowerInfo {
  /** This phone may switch the PC off. */
  granted: boolean;
  /** A countdown runs at the PC right now. */
  pending: boolean;
  /** The PC can hibernate. */
  hibernate: boolean;
}

/** Mouse buttons, pressed or released (a session of the mouse level only). A fixed list. */
export type RemoteButtonAction = 'left-down' | 'left-up' | 'right-down' | 'right-up';

/**
 * A key of the PC's fixed list (mouse-and-keyboard level): the PC presses and releases it in one
 * step. There is no "any key" and no free combination; "switch window" is a name of its own.
 */
export type RemoteKeyAction =
  | 'key-enter'
  | 'key-escape'
  | 'key-backspace'
  | 'key-tab'
  | 'key-space'
  | 'key-left'
  | 'key-up'
  | 'key-right'
  | 'key-down'
  | 'key-home'
  | 'key-end'
  | 'key-page-up'
  | 'key-page-down'
  | 'key-delete'
  | 'key-f11'
  | 'key-alt-tab'
  /** Presentation (start the slideshow, black screen): only to a PC whose `opened.present` is true. */
  | 'key-f5'
  | 'key-b';

/** The PC's four facts. `volume` is 0–100, or `null` when the PC cannot tell. */
export interface RemotePcState {
  volume: number | null;
  mute: boolean;
  playing: boolean;
  locked: boolean;
}

/** Why the PC refused or ended a session. */
export type RemoteCloseReason =
  'remote-off' | 'not-granted' | 'busy' | 'paused' | 'locked' | 'unsupported' | 'ended' | 'limit';

export type RemoteEvent =
  | { kind: 'state'; session: number; state: RemotePcState }
  /** Over: with the PC's reason, or `null` (connection lost, idle, replaced at the PC). */
  | { kind: 'closed'; session: number; reason: RemoteCloseReason | null }
  /** About power (see `RemotePowerAnswer`); the session goes on. */
  | { kind: 'power'; session: number; answer: RemotePowerAnswer }
  /**
   * The PC's program list (names in slot order) and its epoch: only when this phone may start
   * programs, right after `opened` and again when the list changed at the PC. A start echoes the
   * epoch; the PC starts nothing when its list changed since.
   */
  | { kind: 'programs'; session: number; list: string[]; epoch: number }
  /** The answer to a program start; the session goes on. */
  | { kind: 'program'; session: number; answer: RemoteProgramAnswer };

/**
 * What the PC says to a program start: `started` (handed to Windows), `not-granted` (this phone
 * may not start programs), `locked`, `limit` (one start per 5 s), `failed` (no such entry any
 * more, the list changed, or it could not be started).
 */
export type RemoteProgramAnswer = 'started' | 'not-granted' | 'locked' | 'limit' | 'failed';

export interface RemoteOpened {
  session: number;
  /** What this session may do. */
  level: 'media' | 'full';
  /** What the PC grants this device at most. */
  grant: RemoteLevel;
  unlockRequired: boolean;
  /** The PC asks for an unlock at the phone, and this phone has no screen lock at all. */
  noLock: boolean;
  state: RemotePcState;
  /** `null`: a PC from before power (no monitor off, no power actions). */
  power: RemotePowerInfo | null;
  /** The PC takes the presentation keys (`key-f5`, `key-b`); `false` for an older PC. */
  present: boolean;
  /**
   * The PC knows the program list; the list itself comes as a `programs` event, and only when
   * this phone may start programs. `false` (or missing) for an older PC.
   */
  programs?: boolean;
}

/**
 * Phone only: one input session with the paired PC (`src-tauri/src/remote_client.rs`), apart from
 * the sync connection. The device key and the pinned PC stay in Rust. What this device may do is
 * decided and checked by the PC alone. `open` rejects with a short code: `not-paired`, `network`,
 * `no-answer` (the PC hung up without a word), `unknown-device` (the PC takes no input here, or
 * this device is not paired any more – never a reason to unpair), `protocol`, `closed` (a newer
 * `open` overtook this one), or a [`RemoteCloseReason`]. `send` and `pointer` reject with
 * `closed`, `bad-level` (a mouse action on a media session), `bad-action`, `no-power` (monitor off to
 * a PC without power), `no-present` (a presentation key to a PC without it), or what a broken
 * connection gives (`network`, `no-answer`, `protocol`, …); none is a state to show.
 *
 * Two levels. `full` (mouse) needs a `media` session first, because only the PC's answer tells
 * whether it wants the phone unlocked – and the shell remembers that only while the app runs
 * and the pairing stands: after a restart, or when the person lands on the touchpad directly,
 * open `media` first (`media-first`). Whether this device is granted the level and whether the
 * PC is locked is the PC's to say. A device granted only media gets a **new media session** for
 * a `full` ask (`level: 'media'`, a new number; the older session is replaced without an
 * event) – read `level` of the answer. A refused `full` open (`locked`, …) leaves the open
 * session alone, here and at the PC; after `not-granted`, `paused` or `remote-off` open
 * `media` again before the next try. When the PC asks for it, the shell unlocks the phone
 * first, natively (fingerprint, face or PIN; once in eight hours; texts fixed in the shell,
 * `lang` picks German or English): `unlock-cancelled`, `unlock-failed`, `unlock-busy` (the
 * prompt is already up), `unlock-unavailable` (this phone has a screen lock it cannot ask for:
 * the level is not for this phone, trying again does not help). `unlock-needed`: the PC asked for an unlock only in the answer itself
 * – both sessions are gone; open `media`, then `full` again. While the PC is locked the shell
 * sends no pointer, no button press and no key (a release always goes), and `text` rejects. The session a `full`
 * open replaces ends without an event; if that open fails after the PC already ended it, its
 * `closed` (no reason) arrives around the time the open rejects (not after `unlock-needed`,
 * which says it all). One `open` at a time: wait for the answer before the next.
 */
export interface RemoteService {
  supported: boolean;
  open(
    level: 'media' | 'full',
    onEvent: (event: RemoteEvent) => void,
    /** The app's language, for the phone's unlock prompt. */
    lang?: string,
  ): Promise<RemoteOpened>;
  send(
    session: number,
    actions: (RemoteAction | RemoteButtonAction | RemoteKeyAction)[],
  ): Promise<void>;
  /**
   * Types `text` at the PC (mouse-and-keyboard level): up to 2048 bytes of UTF-8 without control
   * characters – a line break is the key `key-enter`, never part of a text. Rejects with
   * `bad-text`, `locked` (the PC is locked, nothing was typed), `cut` (the PC was locked or the
   * session ended after a part was typed), `bad-level`, `closed`, or what a broken connection
   * gives. The PC takes text only so fast (about 500 bytes at once, then as much a second) and
   * the shell waits for it: a long text resolves after a few seconds. The shell writes the
   * text and forgets it.
   */
  text(session: number, text: string): Promise<void>;
  /** One pointer move or wheel step; `dy > 0` is down, `dx > 0` to the right. */
  pointer(session: number, kind: 'move' | 'scroll', dx: number, dy: number): Promise<void>;
  /**
   * One power action. Before every action but `cancel` the phone asks for its own unlock
   * (fingerprint, face or PIN, natively; its prompt names the action – `lang` picks the
   * language); a phone without a screen lock is asked in a native confirm dialog instead.
   * `despite` (after `working`) re-uses that unlock for the same action within 30 s, once. The PC's answer comes as a `power` event.
   * Rejects with `no-power` (the PC has no power), `bad-action`, `unlock-cancelled`,
   * `confirm-cancelled`, `unlock-failed`, `unlock-unavailable`, `unlock-busy`, `closed`, `network`.
   */
  power(session: number, action: RemotePowerAction, despite: boolean, lang?: string): Promise<void>;
  /**
   * Starts the program in `slot` of the list the PC told under `epoch` (mouse-and-keyboard session; no prompt
   * of its own). The PC's answer comes as a `program` event. Rejects with `bad-level`, `locked`
   * (nothing sent), `no-programs` (an older PC), `bad-slot`, `closed`, `network`.
   */
  program(session: number, slot: number, epoch: number): Promise<void>;
  close(session: number): Promise<void>;
}

/**
 * The device side of home-network sync (Android, and a second PC that pairs with the hub PC):
 * pairing with a hub PC by its QR and the sync engine's requests (`src-tauri/src/lan_client.rs`). The device's own key and the pinned hub stay in
 * the OS keystore on the Rust side; only the data key comes back, once, after the pairing.
 * Errors are short codes: `bad-qr`, `network`, `pairing-not-possible`, `unknown-device`,
 * `pairing-aborted`, `cancelled`, `busy`, `not-paired`, `keystore-unavailable`, `protocol`, `hub-on`
 * (this PC is the hub itself: one path per device).
 */
export interface LanClientService {
  supported: boolean;
  /**
   * A scanner the platform brings (the E2E fake): returns the text of one QR code (rejects with
   * `cancelled`, `camera-denied` or `failed`). Absent on the phone: the app scans in its own camera
   * dialog (`QrScanDialog`), so no native view can cover the app.
   */
  scan?(): Promise<string>;
  /** Pairs with the hub of `qr`; `onCode` gets the 6-digit code to show while the PC asks. */
  pair(qr: string, name: string, onCode: (code: string) => void): Promise<LanPairing>;
  /** Stops waiting for the confirmation on the PC. */
  cancelPair(): Promise<void>;
  /** One sync request to the pinned hub `hub`; refused (`network`) during a pairing or for another hub. */
  request(body: string, hub: string): Promise<string>;
  /** Tells the hub once if it is reachable right now, then forgets hub and key on this device. */
  unpair(): Promise<void>;
}

/**
 * Android: the phone's Wi-Fi as home-network sync sees it (`src-tauri/plugins/lan-watch`). No
 * network name, no location: only whether some Wi-Fi network is connected. Elsewhere unsupported
 * (`wifi()` answers `undefined`, nothing fires). The plugin's search for a moved PC is Rust-only
 * and not part of this service.
 */
export interface LanWatchService {
  supported: boolean;
  /** Whether a Wi-Fi network is connected right now; `undefined` when unknown or unsupported. */
  wifi(): Promise<boolean | undefined>;
  /** Fires `true` when the first Wi-Fi network comes up, `false` when the last one goes. */
  onWifiChange(callback: (connected: boolean) => void): () => void;
}

/**
 * Desktop only: the channel to the browser extension's native messaging host. Nothing listens until
 * `start` is called; every request is answered with the JSON text the handler returns.
 */
export interface VaultBridgeService {
  supported: boolean;
  /** Resolves to an error code, or `null` once the server listens. */
  start(
    onRequest: (req: VaultBridgeRequest) => Promise<string>,
  ): Promise<VaultBridgeStartError | null>;
  stop(): Promise<void>;
  /**
   * `taken`: another program took the channel while the server ran, which has stopped serving
   * (X2). Optional: platforms without it never report `taken`.
   */
  state?(): Promise<'off' | 'running' | 'taken'>;
  /** Writes the host manifest and the browser registry entries (rejects when that fails). */
  register(): Promise<VaultBridgeRegistration>;
  unregister(): Promise<void>;
  status(): Promise<VaultBridgeRegistration>;
}

export interface LocalApiService {
  supported: boolean;
  /** Starts (or restarts) on `127.0.0.1:<port>`; resolves with the bound port. Errors: `port-in-use`, `port-denied`, `listen-failed`. */
  start(
    port: number,
    tokens: LocalApiServerToken[],
    onRequest: (req: LocalApiRequest) => Promise<{ status: number; body: string }>,
  ): Promise<number>;
  setTokens(tokens: LocalApiServerToken[]): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Screens an Android launcher shortcut, the quick-settings tile or a home-screen widget may open (fixed list; the
 * widgets add `planner`, `weather`, `calendar`, `mail` and `chat`).
 */
export type ShortcutTarget =
  'capture' | 'search' | 'today' | 'planner' | 'weather' | 'calendar' | 'mail' | 'chat';

/**
 * What the Android home-screen widget „Heute“ shows (`src-tauri/plugins/home-widgets`), already worded in the app's
 * language: the native side only cuts and draws it. Built by `core/platform/tauri/widgetSnapshot.ts`.
 */
export interface WidgetToday {
  heading: string;
  /** At most 4 lines `HH:mm · title` (or a title alone); empty while titles are switched off. */
  lines: string[];
  /** „+ 2 weitere“, or „3 Einträge heute“ without titles; empty when nothing is left over. */
  footer: string;
  /** Shown when there are no lines and no footer. */
  empty: string;
  /** „Stand 14:30“. */
  stamp: string;
}

/**
 * What the Android widget „Wetter“ shows, worded from the cached forecast of the main place
 * (`core/platform/tauri/weatherWidget.ts`). No coordinates; `temp` empty = no forecast, `empty` says why.
 */
export interface WidgetWeather {
  place: string;
  temp: string;
  sky: string;
  /** Today's highest and lowest („9° / 2°“). */
  range: string;
  /** „ab 15 Uhr Regen“, „Kein Regen in Sicht“ or empty while it rains. */
  hint: string;
  stamp: string;
  empty: string;
}

/** Android home-screen widgets: the snapshots of „Heute“, „Wetter“, „Kalender“ and „E-Mail“. Absent elsewhere (`PlatformService.homeWidgets`). */
export interface HomeWidgetsService {
  setToday(today: WidgetToday): Promise<void>;
  setWeather(weather: WidgetWeather): Promise<void>;
  /** „Kalender“: the same shape as „Heute“ (`widgetSnapshot.ts`). */
  setCalendar(calendar: WidgetToday): Promise<void>;
  /** „E-Mail“: a heading and the unread count in `footer`, never a sender or a subject (`modules/mail/homeWidget.ts`). */
  setMail(mail: WidgetToday): Promise<void>;
}

/** Text or a link another Android app shared with this app. */
export interface SharedContent {
  title: string;
  text: string;
  /** Set by a launcher shortcut or the quick-settings tile instead of a share (title/text empty). */
  open?: ShortcutTarget;
  /**
   * Device exchange (package 3): images or other files another app shared – only how many the plugin
   * holds (at most 20) and how many it left out. Nothing of them is read before `exchange.sendShared`.
   */
  files?: number;
  left?: number;
}

/**
 * A bank file another Android app shared or opened with Nemo (finance, package 4b). `path` is the
 * app's private copy; missing when the file was refused before anything of it was read (its name's
 * extension, or more than 5 MB by the provider's size).
 */
export interface SharedFile {
  name: string;
  size: number;
  path?: string;
}

/** Android "Share" target. `supported` is false everywhere except the Android app. */
export interface ShareService {
  supported: boolean;
  /** The latest share since the last call (each share is returned once), or `undefined`. */
  takePending(): Promise<SharedContent | undefined>;
  /** The oldest bank file waiting (each returned once); `'waiting'` while its copy still runs. */
  takePendingFile?(): Promise<SharedFile | 'waiting' | undefined>;
  /** The bytes of a held copy (only the app's own intake folder). */
  readFile?(path: string): Promise<Uint8Array>;
  /** Deletes the held copy once its line is answered (only the app's own intake folder). */
  releaseFile?(path: string): Promise<void>;
  /**
   * The reminder buttons tapped on Android notices since the last call („Erledigt“, „+15 Min“), oldest first, each
   * with the reminder key it belongs to; taps whose key this device no longer knows are left out.
   */
  takeAnswers?(): Promise<NoticeAnswer[]>;
}

/** A tapped button of an answerable reminder (`ScheduledNotification.answer`). */
export interface NoticeAnswer {
  key: string;
  answer: 'done' | 'later15';
}

/** A bank file in the watched folder, keyed for "seen" by all three (finance, package 4b). */
export interface BankFolderFile {
  name: string;
  size: number;
  /** Milliseconds since 1970. */
  modified: number;
}

/** Texts of the native snip overlay, in the app's language. */
export interface SnipTexts {
  /** Before anything is selected. */
  idle: string;
  /** While a region can be adjusted. */
  adjust: string;
  confirm: string;
  cancel: string;
}

/** Trigger to frozen picture and to overlay on screen, measured natively (ms). */
export interface SnipTimings {
  captureMs: number;
  shownMs: number;
}

export type SnipResult =
  | {
      status: 'done';
      png: Uint8Array;
      width: number;
      height: number;
      /** True when the picture is already on the clipboard. */
      copied: boolean;
      timings: SnipTimings;
    }
  | { status: 'cancelled'; timings?: SnipTimings }
  /** Not available here (not Windows): use the browser's capture instead. */
  | { status: 'unsupported' }
  | { status: 'failed' };

/**
 * The screenshot tool's native snip (Windows desktop app): the screens freeze dimmed, the user drags a
 * region or clicks a window, the picture lands on the clipboard and comes back here. Nothing is stored.
 */
export interface SnipService {
  /** `hideSelf`: keep Nemo's own windows out of the picture (the system snipping tool's behaviour). */
  capture(texts: SnipTexts, opts: { hideSelf: boolean }): Promise<SnipResult>;
  /**
   * Sets the system-wide snip key (`null` removes it; off by default). A press snips from anywhere, puts the
   * picture on the clipboard and shows a system notice; the page is not involved. Same error codes as
   * `DesktopService.setHotkey`.
   */
  setHotkey(accelerator: string | null, texts: SnipKeyTexts): Promise<HotkeyError | null>;
}

/** What the global snip key shows: the overlay's texts and the system notice afterwards. */
export interface SnipKeyTexts {
  overlay: SnipTexts;
  /** The notice's title. */
  title: string;
  copied: string;
  notCopied: string;
  failed: string;
}

/**
 * The one watched folder for bank exports (desktop only, off by default). Rust opens the folder
 * dialog and keeps the folder; nothing here takes a path. Read-only.
 */
export interface BankFolderService {
  supported: boolean;
  /** Opens the system folder dialog. `refused`: a personal, the app's own or a crowded folder; nothing stored. */
  choose(): Promise<'set' | 'refused' | 'cancelled'>;
  /** Stops watching (the folder itself is untouched). */
  forget(): Promise<void>;
  /** The chosen folder and every bank file in it; `null` when none is chosen. */
  list(): Promise<{ folder: string; gone: boolean; files: BankFolderFile[] } | null>;
  /** One file directly in the folder; rejects with `tooLarge`, `notAllowed`, `gone` or `io`. */
  read(name: string): Promise<Uint8Array>;
}

/**
 * A payment notification turned into three values (finance, package 5): amount, merchant and day, plus its
 * currency and the app it came from. Never the notification's text. `app` is kept only while the suggestion
 * waits, never on the booking.
 */
export interface PaymentNote {
  app: string;
  amountMinor: number;
  /** ISO code the app's parser reads (`EUR`); another than the main currency is no suggestion. */
  currency: string;
  merchant: string;
  /** 'YYYY-MM-DD' */
  day: string;
  /** The same amount on the same day from another app, more than ten minutes apart. */
  maybeSame?: boolean;
}

/**
 * Payment notifications of the apps the user ticks, as suggestions (Android APK only, off by default;
 * `docs/rules/payment-notifications.md`). The allow-list and the queue live in the plugin's private storage,
 * never in synced settings.
 */
export interface PaymentNotesService {
  /** True only in the Android APK. */
  supported: boolean;
  status(): Promise<{
    granted: boolean;
    apps: { id: string; installed: boolean; ticked: boolean }[];
  }>;
  /** The allow-list (only installed apps of Nemo's list are kept); non-empty → the listener is rebound. */
  setApps(ids: string[]): Promise<void>;
  /** Android's page for notification access. */
  openAccessSettings(): Promise<void>;
  /** Drains the private queue: each note is returned once. */
  takePending(): Promise<PaymentNote[]>;
  /** Drops one app's queued notes. */
  clearApp(id: string): Promise<void>;
  /** Empty list (the listener then returns at once), queue emptied, the listener unbound. */
  switchOff(): Promise<void>;
}

/** Why a global hotkey could not be set: unparsable, owned by another program, or refused by the OS. */
export type HotkeyError = 'invalid' | 'taken' | 'failed';

export interface TrayLabels {
  capture: string;
  open: string;
  quit: string;
  tooltip: string;
  /** The app language (`de`, `en`): the shell's own tray and dialog texts follow it. */
  lang?: string;
}

/**
 * The tray's "Heute" block (desktop): up to 5 short lines plus the two action labels. Only labels
 * cross to Rust; the routes stay in the web app (`core/platform/tauri/traySnapshot.ts`). No items =
 * the block is hidden and the tray menu looks as before.
 */
export interface TrayToday {
  heading: string;
  items: string[];
  now: string;
  timer: string;
}

/** One note of a reminder tone (see `core/notifications/sound.ts`); the native side renders it. */
export interface ToneNote {
  hz: number;
  /** Start in ms from the beginning of the tone. */
  atMs: number;
  durMs: number;
  /** 0–1, relative loudness of this note. */
  gain: number;
}

/**
 * Desktop shell extras for quick capture (tray, global hotkey, start with Windows). `supported` is
 * true only in the native desktop app; everything else is a no-op there.
 */
export interface DesktopService {
  supported: boolean;
  /** True when this launch asked for safe mode (`--safe-mode` or `NEMO_SAFE_MODE=1`); optional so fakes keep compiling. */
  safeMode?(): Promise<boolean>;
  /** Panic lines of earlier runs from the data folder (handed over once, then removed); optional so fakes keep compiling. */
  takePanicLog?(): Promise<string | null>;
  /**
   * True while Windows reports a full-screen game, presentation or busy state (one yes/no; no
   * process or window information). Optional so fakes keep compiling; absent = cannot tell.
   */
  gameActive?(): Promise<boolean>;
  /** Plays a short tone natively, for when the web view cannot (window hidden in the tray). */
  playTone?(notes: ToneNote[], volume: number): Promise<void>;
  /** Registers the capture hotkey (`null` removes it). Resolves to an error code, or `null` on success. */
  setHotkey(accelerator: string | null): Promise<HotkeyError | null>;
  /** Same for the vault search key (`null` removes it; unset by default). */
  setVaultHotkey(accelerator: string | null): Promise<HotkeyError | null>;
  /** Same for the voice input key (`null` removes it; unset by default). */
  setVoiceHotkey(accelerator: string | null): Promise<HotkeyError | null>;
  /** True = the window's close button hides the app in the tray instead of quitting. */
  setCloseToTray(enabled: boolean): Promise<void>;
  setTrayLabels(labels: TrayLabels): Promise<void>;
  /** Replaces the tray's "Heute" block; optional so fakes keep compiling (absent = `traySnapshot.ts` invokes the command). */
  setTrayToday?(today: TrayToday): Promise<void>;
  setAutostart(enabled: boolean): Promise<void>;
  autostart(): Promise<boolean>;
  /** `portable`: the app runs from a folder with a `data/` directory (e.g. a USB stick). */
  info(): Promise<{ portable: boolean }>;
  /** Path of the app's data folder ("Über Nemo"); undefined where there is none to show. */
  dataDir(): Promise<string | undefined>;
  /** Opens the data folder in the file manager (no argument: the app decides which folder). */
  openDataDir(): Promise<void>;
  showMain(): Promise<void>;
  /** Capture window only. */
  hideCapture(): Promise<void>;
  /** Capture window only; call it only when the user turned clipboard prefill on. */
  readClipboard(): Promise<string | undefined>;
  /** Capture window only: fires every time the window is opened. Returns an unsubscribe function. */
  onCaptureOpen(callback: () => void): () => void;
  /** Main window: fires when the vault search key was pressed (the listener checks the vault state). */
  onVaultSearch(callback: () => void): () => void;
  /** Main window: fires when the global voice key was pressed (the listener checks the voice switch). */
  onVoiceToggle(callback: () => void): () => void;
}

export interface PlatformService {
  readonly kind: PlatformKind;
  /** True inside the native shell (installed app), false in a browser tab / PWA. */
  readonly isNative: boolean;
  /**
   * `fetch` for third-party HTTP APIs. The native shell makes the request itself (no CORS
   * restrictions, plain-http LAN servers allowed); the browser is subject to CORS/mixed content.
   */
  fetch: typeof fetch;
  notifications: NotificationService;
  /** Where API keys are kept (device-local; see `core/secrets`). */
  secrets: SecretStore;
  biometrics: BiometricService;
  screen: ScreenService;
  /** Full screen, immersive mode, keep-awake (cockpit). */
  display: DisplayService;
  oauth: OAuthLoopback;
  localApi: LocalApiService;
  vaultBridge: VaultBridgeService;
  /** Home-network sync hub (desktop only). */
  lanHub: LanHubService;
  /** This PC's remote-control settings (desktop only; lives inside the hub). */
  remoteHost: RemoteHostService;
  /** The phone as a remote control of the paired PC (Android only). */
  remote: RemoteService;
  /** Device exchange: messages and links between the phone and the PC (desktop and Android). */
  exchange: ExchangeService;
  /** Home-network sync, device side (Android). */
  lanClient: LanClientService;
  /** Native part of "Alle Daten löschen" (desktop and Android). */
  deviceWipe: DeviceWipeService;
  /** Wi-Fi available/lost for home-network sync (Android). */
  lanWatch: LanWatchService;
  /** Home-screen widgets (Android only; absent elsewhere). */
  homeWidgets?: HomeWidgetsService;
  /** Drive overview and read-only scans for the disk module (desktop only). */
  disk: DiskService;
  /** Read-only system facts for the system module (desktop only). */
  system: SystemService;
  /** HTTP(S) download manager (desktop only). */
  downloads: DownloadsService;
  /** BitTorrent engine of the download manager (desktop only). */
  torrent: TorrentService;
  /** Isolated tabs of the built-in browser (desktop only). */
  browser: BrowserService;
  /** The browser on Android: addresses open in a Custom Tab of the system browser. */
  customTabs: CustomTabsService;
  /** Magnet link / .torrent file a start was given, and the optional OS association (desktop). */
  launch: LaunchService;
  /** The built-in local language model (desktop only; stage 1 of the AI entry pipeline). */
  localModel: LocalModelService;
  desktop: DesktopService;
  share: ShareService;
  /** Native screen snip of the screenshot tool (Windows desktop app only; absent elsewhere). */
  snip?: SnipService;
  /** The watched folder for bank exports (desktop only; optional so existing fakes keep compiling). */
  bankFolder?: BankFolderService;
  /** Payment notifications as suggestions (Android APK only; finance package 5). */
  paymentNotes?: PaymentNotesService;
  /** Offers a file to the user: browser download, or a "save as" dialog in the native shell. */
  saveFile(req: SaveFileRequest): Promise<'saved' | 'cancelled'>;
  clipboard: {
    /** Plain copy for non-secret text (e.g. the schema handed to an AI tool). */
    writeText(text: string): Promise<void>;
    /** Copies `text` and clears the clipboard after `clearAfterMs` – unless something else was copied meanwhile. */
    writeSensitive(text: string, clearAfterMs: number): Promise<void>;
    /**
     * Clears the clipboard now if the last sensitive value is still on it (e.g. when the vault locks)
     * and cancels the pending timer. A no-op when nothing sensitive was copied or it was replaced.
     */
    clearSensitive(): Promise<void>;
    /**
     * Device exchange („Zwischenablage senden“, package 4): reads the clipboard's text once, because the user just
     * tapped – never in the background. `null`: no text on it (or no access). Only where the phone sends it (the
     * Android app; the e2e fake).
     */
    readOnTap?(): Promise<ClipboardRead | null>;
  };
  app: {
    version(): Promise<string>;
    openUrl(url: string): Promise<void>;
  };
  /** Files in the app's private data folder (pre-update backups). Not available in the browser. */
  files: {
    write(path: string, data: string | Uint8Array): Promise<void>;
    /** File names inside `dir` (empty when it does not exist). */
    list(dir: string): Promise<string[]>;
    remove(path: string): Promise<void>;
    /** Reads a text file from the app's data folder (native only; optional so existing fakes keep compiling). */
    read?(path: string): Promise<string>;
  };
  /** Self-update of the installed app; `supported` is false in the browser. */
  updater: UpdateService;
  lifecycle: {
    /** Calls back when the app goes to the background / is minimised. Returns an unsubscribe function. */
    onBackground(callback: () => void): () => void;
  };
}
