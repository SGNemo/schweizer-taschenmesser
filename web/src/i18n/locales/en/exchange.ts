import type { Strings } from '@/strings';
import type { ExchangeStrings } from '@/strings.exchange';

export const exchange: Strings['exchange'] & ExchangeStrings = {
  meta: {
    name: 'Device drop',
    description:
      'Send notes, links, images and files between phone and PC – on your home network, over the existing pairing.',
    widget: 'Device drop',
    notify: 'Notify when something arrives',
    notifyHelp:
      'PC only: one calm notice when something arrives from the phone – several in a short time count as one. Without contents or file names.',
  },
  peer: {
    pc: 'Your PC',
    phone: 'Your phone',
  },
  from: {
    phone: 'from the phone',
    pc: 'from the PC',
    you: 'from you',
  },
  kind: {
    text: 'Note',
    link: 'Link',
    clip: 'Clipboard',
  },
  state: {
    waitingPc: 'Arrives as soon as Nemo is open on your phone.',
    waitingPhone: 'Goes out as soon as you are on your home network and Nemo runs on your PC.',
    sent: 'Handing over',
    delivered: 'Arrived',
    fullPc: 'There is not enough room on the PC right now.',
    fullPhone: 'There is not enough room on the phone right now.',
    rejected: 'Did not arrive.',
  },
  reach: {
    connected: 'reachable',
    away: 'not connected right now',
  },
  compose: {
    label: 'Message or link',
    placeholder: 'Message or link …',
    send: 'Send',
    failed: 'Could not be saved. Please send it again.',
    tooLong: 'That is too long for one card. Shorten the text or split it up.',
  },
  clip: {
    send: 'Send clipboard',
    empty: 'There is no text on the clipboard right now.',
    own: 'This may be a password Nemo copied itself. The button does not send it on. If it is not a password, paste the text into the field.',
    sensitive: 'The app marked this as confidential. Send it?',
    confirm: 'Send',
    cancel: 'Do not send',
    cancelled: 'Nothing sent.',
    unreadable: 'The clipboard could not be read just now.',
    tooLong: 'That is too long for one card. Paste the text into the field and shorten it.',
  },
  actions: {
    copy: 'Copy',
    open: 'Open',
    remove: 'Remove card',
    copied: 'Copied',
    copiedMinute: 'Copied – for 1 minute',
    copyFailed: 'Could not copy',
  },
  empty: 'Nothing here yet. Send yourself a note, a link or a file.',
  firstRun: {
    stepOf: (n: number) => `Step ${n} of 3`,
    state: { done: 'Done', now: 'Now', next: 'Next' },
    pair: {
      title: 'Pair your phone',
      pc: 'In sync, scan the QR code with your phone.',
      phone: 'In sync, scan the QR code on the PC.',
      hubOff: 'First turn on home-network sync.',
    },
    allow: {
      title: 'Allow at the PC',
      pc: 'Choose which device may send you something. Windows asks once.',
      phone: 'This only works at the PC: Device drop → Turn on.',
    },
    share: {
      title: 'Share',
      line: 'Notes, links, files and photos go both ways.',
    },
  },
  kinds: {
    title: 'What can come along',
    text: { name: 'Note', line: 'A thought, an address, a code.' },
    link: { name: 'Link', line: 'Opens with one click.' },
    file: { name: 'File', line: 'Up to 4 GB. Over 100 MB, you accept it first.' },
    photo: { name: 'Photo', line: 'Arrives with a preview.' },
  },
  stage: {
    devices: 'Paired devices',
    thisPc: 'This PC',
    thisPhone: 'This phone',
    word: {
      connected: 'reachable',
      away: 'not connected',
      paused: 'paused',
      off: 'off',
    },
    choose: (name: string) => `Conversation with ${name}`,
    drop: {
      title: 'Drag a file here',
      line: 'or click to choose',
      release: 'Release to send',
    },
  },
  filter: {
    label: 'Show',
    all: 'All',
    links: 'Links',
    files: 'Files',
    notes: 'Notes',
    none: 'Nothing of that here right now.',
  },
  footer: 'Cards stay for 30 days, the newest 1000 per device.',
  unsupported: 'Device drop works in the desktop app and on the phone.',
  pc: {
    notPaired: 'No device paired yet. Pair your phone, then you can send it notes and links.',
    pair: 'Pair a device',
    hubOff: 'Home-network sync is off. Turn it on so your phone can reach this PC.',
    hubOn: 'Open sync',
    setupTitle: 'Turn on Device drop',
    setupLead: 'Choose which devices may send you notes and links. Windows asks once.',
    setupHint: 'What you send to your phone arrives as soon as Nemo is open there.',
    setupButton: 'Turn on Device drop',
    deviceOff: 'Device drop is still off for this device.',
    enable: 'Turn on',
    paused: 'Paused for this device. What was still waiting did not arrive.',
    resume: 'Resume',
    pause: 'Pause',
    lastSeen: (when: string) => `last seen: ${when}`,
    device: 'Device',
    cancelled: 'Nothing changed.',
    busyControlled: 'A phone is controlling this PC right now. This works again afterwards.',
    failed: 'That did not work. Please try again.',
  },
  phone: {
    notPaired: 'Not paired with your PC yet. Pair it, then you can send it notes and links.',
    pair: 'Pair with PC',
    exchangeOff:
      'Device drop is not turned on at the PC yet. At the PC: More → Module library → Device drop, then "Turn on Device drop".',
    notGranted:
      'Device drop is still off for this phone at the PC. At the PC: Device drop → Turn on.',
    paused: 'Device drop is paused at the PC. At the PC: Device drop → Resume.',
    limit: (minutes: number) => `Too much at once. The rest goes on in ${minutes} minutes.`,
  },
  files: {
    kind: { image: 'Image', file: 'File' },
    pick: 'File',
    pickName: 'Send a file',
    pickFailed: 'The file picker did not open just now. Please try again.',
    tooLarge: (n: number) =>
      n === 1
        ? 'One file is too large to send (4 GB at most).'
        : `${n} files are too large to send (4 GB at most).`,
    unreadable: (n: number) =>
      n === 1
        ? 'One file could not be read. Folders do not work – only single files.'
        : `${n} files could not be read. Folders do not work – only single files.`,
    paused: 'Device drop is off for this device right now. Files go once it is on again.',
    busyControlled: 'A phone is controlling this PC right now. Choose files after that.',
    dropHere: 'Drop to send',
    gone: 'The file is no longer there – choose it again.',
    pausedIn: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Paused – continues once your PC is back.'
        : 'Paused – continues once your phone is back.',
    queued: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Goes out once you are on your home network and Nemo runs on your PC.'
        : 'Goes out once Nemo is open on your phone.',
    waiting: (other: 'pc' | 'phone') =>
      other === 'pc' ? 'Waiting for your PC.' : 'Waiting for your phone.',
    receiving: (percent: number) => `Arriving … ${percent} %`,
    sending: (percent: number) => `Sending … ${percent} %`,
    startsNext: 'Starts once the current file is in.',
    accepted: 'Accepted.',
    askLarge: 'Larger than 100 MB. Accept?',
    askDaily: 'More than 1 GB came from this device today already. Accept?',
    askOther: 'Accept?',
    delivered: 'Arrived',
    full: (where: 'pc' | 'phone') =>
      where === 'pc' ? 'No room on your PC.' : 'No room on your phone.',
    declined: 'Not accepted.',
    tooLargeFor: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'This file is too large for your PC.'
        : 'This file is too large for your phone.',
    rejected: 'The other device could not use this file.',
    notGranted: 'Your PC does not accept anything yet. On the PC: Device drop → Switch on.',
    cancelled: 'Cancelled.',
    changed: 'The file changed while it was sent. Send it again to send the new version.',
    expired: 'The started part was too old and is gone. If the file comes again, it starts fresh.',
    failed: 'That did not work.',
    mismatchIn: 'Did not arrive complete and was not saved.',
    mismatchOut: 'Did not arrive complete. Send it again.',
    other: 'Nemo does not open this file. Only open it if you sent it yourself.',
    underscore: 'Nemo added a “_” to the name so it does not open or run by itself.',
    preview: (name: string) => `Preview of ${name}`,
    progress: (name: string) => `Progress: ${name}`,
    actions: {
      open: 'Open',
      reveal: 'Show in folder',
      share: 'Share',
      save: 'Save as …',
      accept: 'Accept',
      decline: 'Decline',
      acceptAll: (n: number) => `Accept all ${n}`,
      withdraw: 'Withdraw',
      resend: 'Send again',
      remove: 'Remove',
      removeWithFile: 'Remove card and file',
    },
    asking: (n: number) => `${n} files are waiting for your answer.`,
    folder: {
      lead: (name: string) => `Received files go to the folder “${name}”.`,
      none: 'No folder for received files. Choose one, then your phone can send files.',
      show: 'Open folder',
      change: 'Change folder …',
      choose: 'Choose another folder',
      reset: 'Back to Downloads/Nemo',
      refused:
        'Nemo does not use this folder – for example startup or system folders. Choose another one.',
      set: 'New files go there now.',
      busy: 'The folder can be changed once no file is arriving or waiting.',
      resetNone: 'Downloads/Nemo cannot be used right now. The current folder stays.',
    },
    saveDone: 'Saved.',
    openFailed: 'Could not be opened. Show in folder works.',
    group: {
      going: (n: number, to: 'pc' | 'phone') =>
        n === 1
          ? to === 'pc'
            ? 'The file goes to your PC.'
            : 'The file goes to your phone.'
          : to === 'pc'
            ? `${n} files go to your PC.`
            : `${n} files go to your phone.`,
      notAll: (n: number, tooLarge: number, unreadable: number, to: 'pc' | 'phone') =>
        `${n} files do not go along: ${tooLarge} ${to === 'pc' ? (tooLarge === 1 ? 'does not fit right now' : 'do not fit right now') : 'too large'}, ${unreadable} unreadable.`,
      folder: (n: number) =>
        n === 1
          ? 'Folders do not work yet. Pack it as a ZIP and send the file.'
          : 'Folders do not work yet. Pack them as ZIPs and send the files.',
    },
    spaceTight: (used: string, cap: string) =>
      `Received files take ${used} on the phone, there is room for ${cap}. What you want to keep: “Save as …”, then “Remove card and file” – that makes room.`,
  },
  widget: {
    nothing: 'Nothing new',
    fresh: (n: number) => (n === 1 ? '1 new' : `${n} new`),
    asking: (n: number) =>
      n === 1 ? '1 file waits to be accepted' : `${n} files wait to be accepted`,
    open: 'Open Device drop',
  },
  notice: {
    title: 'New from your phone',
    items: (n: number) => (n === 1 ? '1 message' : `${n} messages`),
    files: (n: number) => (n === 1 ? '1 file' : `${n} files`),
  },
  send: {
    toPhone: 'Send to your phone',
    toPc: 'Send to your PC',
    toNamed: (name: string) => `Send to ${name}`,
    group: 'Send to device …',
    queued: (other: 'pc' | 'phone') =>
      other === 'pc'
        ? 'Ready for your PC. Goes out as soon as you are on your home network and Nemo runs on your PC.'
        : 'Ready for your phone. Arrives as soon as Nemo is open on your phone.',
    tooLong: 'This is too long to send. Shorten the text or split it up.',
    failed: 'That did not work. Please try again.',
    ready: 'Ready for your PC.',
    notPaired: 'Not paired with your PC yet. Pair it, then images and files go to it.',
    files: (n: number) => (n === 1 ? '1 file' : `${n} files`),
    filesTitle: 'Shared files',
    left: (n: number) =>
      n === 1
        ? 'Nemo could not take one file. At most 20 go at once.'
        : `Nemo could not take ${n} files. At most 20 go at once.`,
    tooLarge: (n: number) =>
      n === 1
        ? 'One file does not fit right now – at most 2 GB wait on the phone at once.'
        : `${n} files do not fit right now – at most 2 GB wait on the phone at once.`,
    unreadable: (n: number) =>
      n === 1 ? 'One file could not be read.' : `${n} files could not be read.`,
    preparing: 'Getting ready …',
    nothingHeld: 'The shared files are no longer there. Please share them again.',
    filesNeedExchange:
      'Nemo sends images and files to your PC. For that, switch on Device drop and pair the phone with the PC.',
    openExchange: 'Open Device drop',
    done: 'Done',
    asTodo: 'As a to-do',
    asNote: 'As a note',
    toBookmarks: 'To Saved',
    saveFailed: 'Could not be saved right now.',
  },
};
