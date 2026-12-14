/**
 * E2E and dev stand-in for the phone's input session (`src-tauri/src/remote_client.rs`): a demo PC
 * "PC-Sven" at volume 42 % that answers like the real hub – its state after every bundle, a
 * refusal with a reason, a close. Only wired up in `--mode e2e` builds (see `web.ts`), and only
 * for pages that set `localStorage['tm-e2e-remote'] = '1'`. Tests steer it through
 * `window.__tmRemote`. Power: the demo PC knows power (not granted) unless a test says otherwise;
 * a start answers `started`, the rest (`done`, `cancelled`, …) is pushed by the test. It takes the
 * presentation keys unless a test says otherwise. Programs: it knows the list but grants none
 * (sends no list) unless a test gives it one.
 */
import type {
  RemoteAction,
  RemoteButtonAction,
  RemoteKeyAction,
  RemoteCloseReason,
  RemoteEvent,
  RemoteOpened,
  RemoteLevel,
  RemotePcState,
  RemotePowerAction,
  RemotePowerAnswer,
  RemotePowerInfo,
  RemoteProgramAnswer,
  RemoteService,
} from './types';

const E2E_FLAG = 'tm-e2e-remote';
const FAIL_FLAG = 'tm-e2e-remote-fail';
const GRANT_FLAG = 'tm-e2e-remote-grant';
const POWER_FLAG = 'tm-e2e-remote-power';
const PRESENT_FLAG = 'tm-e2e-remote-present';
const PROGRAMS_FLAG = 'tm-e2e-remote-programs';
/** The demo PC's name (the phone knows its PC by the name it shows for sync). */
export const FAKE_PC_NAME = 'PC-Sven';
const STEP = 2;

/** The fake and its test hooks (unit tests use them directly). */
export function createFakeRemoteParts() {
  const pc: RemotePcState = { volume: 42, mute: false, playing: false, locked: false };
  let openError: string | undefined;
  let openErrorsLeft = 0;
  let next = 0;
  let live:
    { session: number; level: 'media' | 'full'; onEvent: (e: RemoteEvent) => void } | undefined;
  let silent = false;
  const sent: (RemoteAction | RemoteButtonAction | RemoteKeyAction)[] = [];
  /** What was typed at the demo PC (a test reads it back; the real shell keeps nothing). */
  const typed: string[] = [];
  const pointed: { kind: 'move' | 'scroll'; dx: number; dy: number }[] = [];
  // what the demo PC grants this phone, and what it said in its last `opened` (like the shell,
  // the fake opens the mouse level only after a media session told the grant)
  let grant: RemoteLevel = 'media';
  let unlockRequired = false;
  let known: { grant: RemoteLevel; unlockRequired: boolean } | undefined;
  let unlock: 'ok' | 'cancel' | 'none' | 'unavailable' = 'ok';
  let unlocked = false;
  let unlocks = 0;
  const MOUSE = new Set<string>(['left-down', 'left-up', 'right-down', 'right-up']);
  const PRESS = new Set<string>(['left-down', 'right-down']);
  // refusals after which the shell forgets what the PC said (the next `full` needs Medien first)
  const FORGETS = new Set<string>(['not-granted', 'paused', 'remote-off']);
  let opens = 0;
  let hold: Promise<void> | undefined;
  let greeting: RemoteCloseReason | undefined;
  /** The PC's power facts (`null`: a PC from before power), and what the phone asked of it. */
  let power: RemotePowerInfo | null = { granted: false, pending: false, hibernate: false };
  let busyPc = false;
  /** The PC takes the presentation keys (an older PC does not). */
  let present = true;
  const PRESENT = new Set<string>(['key-f5', 'key-b']);
  /** The PC knows the program list (an older PC does not). */
  let programsKnown = true;
  /** The list it tells this phone; `null`: this phone may not start programs (no list is sent). */
  let programList: string[] | null = null;
  /** The list's epoch: moves with every change, like the PC's. */
  let programEpoch = 1;
  /** The epochs the phone's starts named. */
  const epochs: number[] = [];
  /** The slots this phone started, in order; the next answer a test arranged. */
  const started: number[] = [];
  let programNext: RemoteProgramAnswer | undefined;
  /** Tells the live session its program list – after the call returned, like the shell's channel. */
  const tellPrograms = () => {
    const session = live;
    const list = programList;
    if (!session || list === null) return;
    void Promise.resolve().then(() =>
      session.onEvent({
        kind: 'programs',
        session: session.session,
        list: [...list],
        epoch: programEpoch,
      }),
    );
  };
  const answerProgram = (answer: RemoteProgramAnswer) => {
    const session = live;
    if (!session) return;
    void Promise.resolve().then(() =>
      session.onEvent({ kind: 'program', session: session.session, answer }),
    );
  };
  /** How the native confirm dialog ends on a phone without a screen lock (`setUnlock('none')`). */
  let confirm: 'ok' | 'cancel' = 'ok';
  let confirms = 0;
  /** The next power calls fail with this code; a held prompt waits for its release. */
  let powerError: { code: string; left: number } | undefined;
  let prompt: Promise<void> | undefined;
  const powered: { action: RemotePowerAction; despite: boolean }[] = [];
  /** Tells the live session `answer` – after the call returned, like the shell's channel. */
  const answerPower = (answer: RemotePowerAnswer) => {
    const session = live;
    if (!session) return;
    void Promise.resolve().then(() =>
      session.onEvent({ kind: 'power', session: session.session, answer }),
    );
  };

  const apply = (action: RemoteAction | RemoteButtonAction | RemoteKeyAction) => {
    const volume = pc.volume ?? 0;
    if (action === 'play-pause') pc.playing = !pc.playing;
    else if (action === 'volume-up') {
      pc.volume = Math.min(100, volume + STEP);
      pc.mute = false;
    } else if (action === 'volume-down') pc.volume = Math.max(0, volume - STEP);
    else if (action === 'mute') pc.mute = !pc.mute;
    else if (action === 'lock') pc.locked = true;
  };

  const remote: RemoteService = {
    supported: true,
    open: async (level, onEvent): Promise<RemoteOpened> => {
      let noLock = false;
      if (level === 'full') {
        // like the shell: nothing known yet → Medien first; then the phone's own prompt, if the
        // PC said it wants one
        if (!known) throw new Error('media-first');
        if (known.unlockRequired && !unlocked) {
          unlocks += 1;
          if (unlock === 'cancel') throw new Error('unlock-cancelled');
          if (unlock === 'unavailable') throw new Error('unlock-unavailable');
          if (unlock === 'none') noLock = true;
          else unlocked = true;
        }
      }
      opens += 1;
      // like the shell: every attempt has a number, also one that fails
      next += 1;
      const session = next;
      // the PC's word. Granted nothing: refused (then the shell forgets what it knew). Granted
      // only media: a `full` ask gets a new media session, see below. A locked PC opens no
      // mouse session and leaves the open one alone.
      if (grant === 'off') {
        known = undefined;
        throw new Error('not-granted');
      }
      if (level === 'full' && grant === 'full' && pc.locked) throw new Error('locked');
      if (hold) await hold;
      if (openError && openErrorsLeft > 0) {
        openErrorsLeft -= 1;
        if (FORGETS.has(openError)) known = undefined;
        // like the shell: after `unlock-needed` both sessions are gone, without an event
        if (openError === 'unlock-needed') live = undefined;
        throw new Error(openError);
      }
      // an attempt overtaken by a newer one is not a session
      if (session !== next) throw new Error('closed');
      // a session never gets more than the PC grants, whatever was asked
      const got = level === 'full' && grant === 'full' ? 'full' : 'media';
      live = { session, level: got, onEvent };
      known = { grant, unlockRequired: grant === 'full' && unlockRequired };
      if (greeting) onEvent({ kind: 'closed', session, reason: greeting });
      // like the PC: the list right after `opened`, to a phone that may start programs
      if (programsKnown) tellPrograms();
      return {
        session,
        level: got,
        grant,
        unlockRequired: known.unlockRequired,
        noLock,
        state: { ...pc },
        power: power && { ...power },
        present,
        programs: programsKnown,
      };
    },
    send: async (session, actions) => {
      if (!live || live.session !== session) throw new Error('closed');
      const full = (a: string) => MOUSE.has(a) || a.startsWith('key-');
      if (live.level !== 'full' && actions.some(full)) throw new Error('bad-level');
      // an older PC does not know "monitor off": it ends the session without a word
      if (power === null && actions.includes('monitor-off')) {
        live = undefined;
        throw new Error('closed');
      }
      // like the shell: never to a PC that does not take them (it would end the session)
      if (!present && actions.some((a) => PRESENT.has(a))) throw new Error('no-present');
      for (const action of actions) {
        // like the shell: no press and no key reaches a locked PC, a release always goes
        if ((PRESS.has(action) || action.startsWith('key-')) && pc.locked) continue;
        sent.push(action);
        apply(action);
      }
      // the PC answers with its state after what it took in, even unchanged
      if (!silent) live.onEvent({ kind: 'state', session, state: { ...pc } });
    },
    pointer: async (session, kind, dx, dy) => {
      if (!live || live.session !== session) throw new Error('closed');
      if (live.level !== 'full') throw new Error('bad-level');
      if (pc.locked || (dx === 0 && dy === 0)) return;
      pointed.push({ kind, dx: Math.trunc(dx), dy: Math.trunc(dy) });
    },
    text: async (session, text) => {
      // like the shell: checked whole first, then the session, the level and the lock
      const bytes = new TextEncoder().encode(text).length;
      // eslint-disable-next-line no-control-regex -- the shell refuses control characters; the fake mirrors that
      if (bytes === 0 || bytes > 2048 || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(text))
        throw new Error('bad-text');
      if (!live || live.session !== session) throw new Error('closed');
      if (live.level !== 'full') throw new Error('bad-level');
      if (pc.locked) throw new Error('locked');
      if (cutAfter !== undefined) {
        const part = Array.from(text).slice(0, cutAfter).join('');
        cutAfter = undefined;
        if (part) typed.push(part);
        throw new Error('cut');
      }
      typed.push(text);
    },
    power: async (session, action, despite) => {
      if (powerError && powerError.left > 0) {
        powerError.left -= 1;
        throw new Error(powerError.code);
      }
      if (!live || live.session !== session) throw new Error('closed');
      if (power === null) throw new Error('no-power');
      // the phone's own unlock before every action but `cancel` (one approval serves `despite`)
      if (action !== 'cancel' && !despite) {
        unlocks += 1;
        if (unlock === 'cancel') throw new Error('unlock-cancelled');
        if (unlock === 'unavailable') throw new Error('unlock-unavailable');
        if (prompt) await prompt;
        // like the shell: a session closed while the prompt was up gets nothing
        if (!live || live.session !== session) throw new Error('closed');
        // no screen lock: the shell asks in a native confirm dialog instead
        if (unlock === 'none') {
          confirms += 1;
          if (confirm === 'cancel') throw new Error('confirm-cancelled');
        }
      }
      powered.push({ action, despite });
      if (action === 'cancel') {
        power.pending = false;
        answerPower('cancelled');
        return;
      }
      if (!power.granted) return answerPower('not-granted');
      if (pc.locked) return answerPower('locked');
      if (power.pending) return answerPower('pending');
      if (busyPc && !despite) return answerPower('working');
      power.pending = true;
      answerPower('started');
    },
    program: async (session, slot, epoch) => {
      if (!live || live.session !== session) throw new Error('closed');
      epochs.push(epoch);
      if (live.level !== 'full') throw new Error('bad-level');
      if (!programsKnown) throw new Error('no-programs');
      // like the shell: nothing goes to a locked PC
      if (pc.locked) throw new Error('locked');
      const forced = programNext;
      programNext = undefined;
      if (forced) return answerProgram(forced);
      if (programList === null) return answerProgram('not-granted');
      // like the PC: a list that changed since the phone was told starts nothing
      if (epoch !== programEpoch || slot < 0 || slot >= programList.length)
        return answerProgram('failed');
      started.push(slot);
      answerProgram('started');
    },
    close: async (session) => {
      if (live?.session === session) live = undefined;
    },
  };

  /** The next text stops after this many characters were typed, as on a PC locked meanwhile. */
  let cutAfter: number | undefined;

  const hooks = {
    /** The next `text` types only its first `chars` characters and then answers `cut`. */
    cutNextText(chars: number) {
      cutAfter = chars;
    },
    /** The next `count` opens fail with this code (`network`, `no-answer`, `paused`, …). */
    failOpen(code: string, count = 1) {
      openError = code;
      openErrorsLeft = count;
    },
    /** The PC ends the session: with its reason, or without one (connection lost). */
    close(reason: RemoteCloseReason | null = null) {
      const session = live;
      live = undefined;
      session?.onEvent({ kind: 'closed', session: session.session, reason });
    },
    /** Something changed at the PC itself (someone turned the volume there). */
    setState(patch: Partial<RemotePcState>) {
      Object.assign(pc, patch);
      if (live) live.onEvent({ kind: 'state', session: live.session, state: { ...pc } });
    },
    /** The PC stops answering without closing (sleep, Wi-Fi gone). */
    goSilent(on = true) {
      silent = on;
    },
    /** The next opens wait until the returned function is called (a slow connect). */
    holdOpens(): () => void {
      let release: () => void = () => undefined;
      hold = new Promise<void>((resolve) => (release = resolve));
      return () => {
        hold = undefined;
        release();
      };
    },
    /** The PC ends the next session at once, before the answer to `open` arrives. */
    endRightAfterOpen(reason: RemoteCloseReason | undefined) {
      greeting = reason;
    },
    /** What the PC grants this phone from the next `open` on, and whether it asks for an unlock. */
    setGrant(level: RemoteLevel, askUnlock = false) {
      grant = level;
      unlockRequired = askUnlock;
    },
    /**
     * How the phone's own unlock prompt ends: done, dismissed, the phone has no lock, or it has
     * one it cannot ask for.
     */
    setUnlock(answer: 'ok' | 'cancel' | 'none' | 'unavailable') {
      unlock = answer;
    },
    /** How often the phone asked for an unlock. */
    unlocks: () => unlocks,
    /** The PC's power facts from the next `open` on (`null`: a PC from before power). */
    setPower(info: RemotePowerInfo | null) {
      power = info && { ...info };
    },
    /** Whether the PC takes the presentation keys, from the next `open` on. */
    setPresent(on: boolean) {
      present = on;
    },
    /**
     * The PC's program list for this phone (`null`: not allowed, no list is sent); a live session
     * hears it at once, like a list changed at the PC.
     */
    setPrograms(list: string[] | null) {
      programList = list && [...list];
      programEpoch += 1;
      if (programsKnown) tellPrograms();
    },
    /**
     * The PC's list changes, but the phone has not heard of it yet (the new list is on its way):
     * a start with the old epoch answers `failed`, like the PC.
     */
    changeProgramsUntold(list: string[]) {
      programList = [...list];
      programEpoch += 1;
    },
    /** Tells the live session the PC's current list again (the new list arrives). */
    tellProgramsNow() {
      tellPrograms();
    },
    /** The epochs the phone echoed with its starts, in order. */
    epochs: () => [...epochs],
    /** Whether the PC knows the program list at all, from the next `open` on. */
    setProgramsKnown(on: boolean) {
      programsKnown = on;
    },
    /** The next program start is answered so (`limit`, `failed`, …). */
    answerNextProgram(answer: RemoteProgramAnswer) {
      programNext = answer;
    },
    /** The slots this phone started, in order. */
    started: () => [...started],
    /** Nemo on the PC is busy: a start without `despite` answers `working`. */
    setPowerBusy(on = true) {
      busyPc = on;
    },
    /** The PC tells the phone about power unasked (`done`, `cancelled` at the PC, …). */
    pushPower(answer: RemotePowerAnswer) {
      if (power && (answer === 'done' || answer === 'cancelled')) power.pending = false;
      answerPower(answer);
    },
    /** How the native confirm dialog for power ends (a phone without a screen lock). */
    setConfirm(answer: 'ok' | 'cancel') {
      confirm = answer;
    },
    /** The next `count` power calls fail with `code` (`closed`, `network`, …). */
    failPower(code: string, count = 1) {
      powerError = { code, left: count };
    },
    /** The phone's prompt stays up until the returned function is called. */
    holdPrompt(): () => void {
      let release: () => void = () => undefined;
      prompt = new Promise<void>((resolve) => (release = resolve));
      return () => {
        prompt = undefined;
        release();
      };
    },
    /** How often that dialog was shown. */
    confirms: () => confirms,
    /** What the phone asked of the PC's power, in order. */
    powered: () => [...powered],
    pointed: () => [...pointed],
    typed: () => [...typed],
    level: () => live?.level,
    sent: () => [...sent],
    opens: () => opens,
    isOpen: () => live !== undefined,
    state: () => ({ ...pc }),
  };
  return { remote, hooks };
}

export function createFakeRemote(): RemoteService {
  const { remote: inner, hooks } = createFakeRemoteParts();
  const remote: RemoteService = {
    ...inner,
    get supported() {
      try {
        return localStorage.getItem(E2E_FLAG) === '1';
      } catch {
        return false;
      }
    },
  };
  if (typeof window !== 'undefined')
    (window as unknown as { __tmRemote?: unknown }).__tmRemote = hooks;
  // A spec about the touchpad says before the app starts what the demo PC grants
  // (`tm-e2e-remote-grant` = `full`, or `full:unlock` when the PC asks for the phone's unlock).
  try {
    const [level, unlock] = (localStorage.getItem(GRANT_FLAG) ?? '').split(':');
    if (level === 'full') hooks.setGrant('full', unlock === 'unlock');
  } catch {
    // Storage blocked: nothing arranged.
  }
  // A spec about power says before the app starts what the demo PC has
  // (`tm-e2e-remote-power` = `none` for a PC from before power, or `granted` / `granted:hibernate`).
  try {
    const [granted, hibernate] = (localStorage.getItem(POWER_FLAG) ?? '').split(':');
    if (granted === 'none') hooks.setPower(null);
    else if (granted === 'granted')
      hooks.setPower({ granted: true, pending: false, hibernate: hibernate === 'hibernate' });
  } catch {
    // Storage blocked: nothing arranged.
  }
  // A spec about presentation says before the app starts that the demo PC is older
  // (`tm-e2e-remote-present` = `none`).
  try {
    if (localStorage.getItem(PRESENT_FLAG) === 'none') hooks.setPresent(false);
  } catch {
    // Storage blocked: nothing arranged.
  }
  // A spec about programs says before the app starts what the demo PC tells this phone
  // (`tm-e2e-remote-programs` = `none` for a PC from before programs, `empty` for an allowed phone
  // and an empty list, or the names separated by `|`).
  try {
    const programs = localStorage.getItem(PROGRAMS_FLAG);
    if (programs === 'none') hooks.setProgramsKnown(false);
    else if (programs === 'empty') hooks.setPrograms([]);
    else if (programs) hooks.setPrograms(programs.split('|'));
  } catch {
    // Storage blocked: nothing arranged.
  }
  // A spec that needs the very first open to fail says so before the app starts
  // (`tm-e2e-remote-fail` = `<code>` or `<code>:<count>`).
  try {
    const [code, count] = (localStorage.getItem(FAIL_FLAG) ?? '').split(':');
    if (code) hooks.failOpen(code, Number(count) || 1);
  } catch {
    // Storage blocked: nothing arranged.
  }
  return remote;
}
