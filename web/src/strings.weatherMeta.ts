import { defineBundle } from '@/core/i18n/bundle';

/**
 * The few weather texts the start path needs (manifest, settings), split off `strings.weatherPage.ts` so the page texts
 * load with the page. Every UI language, like the page bundle.
 */
export const tWeatherMeta = defineBundle(
  {
    name: 'Wetter',
    description:
      'Eine eigene Seite für das Wetter deines Ortes: jetzt, die nächsten Stunden, sieben Tage, Luft und Pollen, auf Wunsch mehrere Orte.',
    widget: 'Wetter heute',
    warnNotify: 'Bei Unwetter benachrichtigen',
    warnNotifyHelp:
      'Aus. Nemo meldet Gewitter, Sturm, Starkregen, Glätte, Hitze oder Frost für deinen Hauptort mit einer einzigen Benachrichtigung am Morgen (heute) oder Abend davor (morgen). Es sind eigene Hinweise aus der Vorhersage, keine amtlichen Warnungen. Sie funktioniert nur, solange die App läuft.',
  },
  {
    en: {
      name: 'Weather',
      description:
        'A page of its own for the weather at your place: now, the next hours, seven days, air and pollen, several places if you like.',
      widget: 'Weather today',
      warnNotify: 'Notify about severe weather',
      warnNotifyHelp:
        'Off. Nemo reports thunderstorms, storm, heavy rain, ice, heat or frost for your main place with a single notification in the morning (today) or the evening before (tomorrow). These are own hints from the forecast, not official warnings. It only works while the app is running.',
    },
    es: {
      name: 'El tiempo',
      description:
        'Una página propia para el tiempo de tu lugar: ahora, las próximas horas, siete días, aire y polen, varios lugares si quieres.',
      widget: 'El tiempo hoy',
      warnNotify: 'Avisar de mal tiempo',
      warnNotifyHelp:
        'Desactivado. Nemo avisa de tormenta, lluvia fuerte, calor o helada en tu lugar principal con una sola notificación por la mañana (hoy) o la tarde anterior (mañana). Son avisos propios a partir del pronóstico, no alertas oficiales. Solo funciona mientras la app esté abierta.',
    },
    fr: {
      name: 'Météo',
      description:
        'Une page à part pour la météo de ton lieu : maintenant, les prochaines heures, sept jours, air et pollen, plusieurs lieux si tu veux.',
      widget: 'Météo du jour',
      warnNotify: 'Prévenir en cas de mauvais temps',
      warnNotifyHelp:
        "Désactivé. Nemo signale orage, fortes pluies, chaleur ou gel pour votre lieu principal par une seule notification le matin (aujourd'hui) ou la veille au soir (demain). Ce sont des indications tirées des prévisions, pas des alertes officielles. Cela ne fonctionne que tant que l'application tourne.",
    },
    'pt-BR': {
      name: 'Tempo',
      description:
        'Uma página própria para o tempo do seu lugar: agora, as próximas horas, sete dias, ar e pólen, vários lugares se quiser.',
      widget: 'Tempo hoje',
      warnNotify: 'Avisar sobre mau tempo',
      warnNotifyHelp:
        'Desativado. O Nemo avisa sobre tempestade, chuva forte, calor ou geada no seu lugar principal com uma única notificação pela manhã (hoje) ou na noite anterior (amanhã). São avisos próprios a partir da previsão, não alertas oficiais. Só funciona enquanto o app estiver aberto.',
    },
  },
);
