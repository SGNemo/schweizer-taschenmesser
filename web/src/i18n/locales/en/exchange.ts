import type { Strings } from '@/strings';

export const exchange: Strings['exchange'] = {
  meta: {
    name: 'Device drop',
    description:
      'Send notes, links, images and files between phone and PC – on your home network, over the existing pairing.',
    widget: 'Device drop',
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
  actions: {
    copy: 'Copy',
    open: 'Open',
    remove: 'Remove card',
    copied: 'Copied',
    copyFailed: 'Could not copy',
  },
  empty: 'Nothing here yet. Send yourself a note, a link or a file.',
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
  },
  widget: {
    nothing: 'Nothing new',
    fresh: (n: number) => (n === 1 ? '1 new' : `${n} new`),
    open: 'Open Device drop',
  },
};
