import { defineBundle } from '@/core/i18n/bundle';

/**
 * Texts of the game mode ("Zock-Modus", Settings → Notifications) in every UI language. Kept next
 * to the feature instead of in `strings.ts`.
 */
export const tGame = defineBundle(
  {
    title: 'Pause',
    description:
      'Wenn du spielst, kommt eine Erinnerung leise: ohne Windows-Ton, dafür mit einem kurzen, leichten Ton der App.',
    descriptionQuiet:
      'Erinnerungen kommen ohne Ton oder Vibration, solange der Schalter an ist. Du kannst ihn jederzeit ausschalten.',
    mode: 'Beim Spielen',
    modeQuiet: 'Immer leise',
    modes: { off: 'Aus', auto: 'Automatisch', on: 'Immer' },
    modesQuiet: { off: 'Aus', on: 'An' },
    autoHint:
      'Automatisch erkennt Windows selbst, ob ein Vollbild-Spiel oder eine Präsentation läuft. Die App erfährt nie, was läuft. „Immer“ hilft, wenn die Erkennung nichts merkt.',
    sound: 'Ton',
    sounds: { soft: 'Sanft', bell: 'Glocke', drop: 'Tropfen' },
    volume: 'Lautstärke',
    volumeValue: (percent: number) => `${percent} %`,
    test: 'Ton testen',
    muteNote: 'Bei „Pause“ bleibt auch dieser Ton aus.',
  },
  {
    en: {
      title: 'Pause',
      description:
        'While you play, a reminder arrives quietly: without the Windows sound, with a short, light tone from the app instead.',
      descriptionQuiet:
        'Reminders arrive without sound or vibration while this switch is on. You can turn it off any time.',
      mode: 'While gaming',
      modeQuiet: 'Always quiet',
      modes: { off: 'Off', auto: 'Automatic', on: 'Always' },
      modesQuiet: { off: 'Off', on: 'On' },
      autoHint:
        'Automatic lets Windows itself tell whether a full-screen game or a presentation is running. The app never learns what is running. “Always” helps when the detection notices nothing.',
      sound: 'Tone',
      sounds: { soft: 'Soft', bell: 'Bell', drop: 'Drop' },
      volume: 'Volume',
      volumeValue: (percent: number) => `${percent}%`,
      test: 'Test tone',
      muteNote: 'While “Pause” is on, this tone stays off too.',
    },
  },
);
