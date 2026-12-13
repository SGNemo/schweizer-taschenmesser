/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.gamemode.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tGame = {
  es: {
    title: 'Calma',
    description:
      'Mientras juegas, el recordatorio llega en silencio: sin el sonido de Windows, con un tono breve y suave de la app.',
    descriptionQuiet:
      'Los recordatorios llegan sin sonido ni vibración mientras el interruptor esté activado. Puedes desactivarlo cuando quieras.',
    mode: 'Al jugar',
    modeQuiet: 'Siempre en calma',
    modes: { off: 'Desactivado', auto: 'Automático', on: 'Siempre' },
    modesQuiet: { off: 'Desactivado', on: 'Activado' },
    autoHint:
      'En automático, Windows mismo indica si hay un juego a pantalla completa o una presentación. La app nunca sabe qué se está ejecutando. «Siempre» ayuda cuando la detección no se entera.',
    sound: 'Tono',
    sounds: { soft: 'Suave', bell: 'Campana', drop: 'Gota' },
    volume: 'Volumen',
    volumeValue: (percent: number) => `${percent} %`,
    test: 'Probar tono',
    muteNote: 'Con «Calma» activado, este tono tampoco suena.',
  },
  fr: {
    title: 'Calme',
    description:
      'Pendant que vous jouez, le rappel arrive discrètement : sans le son de Windows, avec un court signal léger de l’app.',
    descriptionQuiet:
      'Les rappels arrivent sans son ni vibration tant que l’interrupteur est activé. Vous pouvez le désactiver à tout moment.',
    mode: 'Pendant les jeux',
    modeQuiet: 'Toujours au calme',
    modes: { off: 'Désactivé', auto: 'Automatique', on: 'Toujours' },
    modesQuiet: { off: 'Désactivé', on: 'Activé' },
    autoHint:
      'En mode automatique, Windows indique lui-même si un jeu en plein écran ou une présentation est en cours. L’app ne sait jamais ce qui tourne. « Toujours » aide quand la détection ne remarque rien.',
    sound: 'Son',
    sounds: { soft: 'Doux', bell: 'Cloche', drop: 'Goutte' },
    volume: 'Volume',
    volumeValue: (percent: number) => `${percent} %`,
    test: 'Tester le son',
    muteNote: 'Quand « Calme » est activé, ce son reste coupé aussi.',
  },
  'pt-BR': {
    title: 'Calma',
    description:
      'Enquanto você joga, o lembrete chega em silêncio: sem o som do Windows, com um tom curto e leve do app.',
    descriptionQuiet:
      'Os lembretes chegam sem som nem vibração enquanto a chave estiver ligada. Você pode desligá-la quando quiser.',
    mode: 'Ao jogar',
    modeQuiet: 'Sempre em calma',
    modes: { off: 'Desligado', auto: 'Automático', on: 'Sempre' },
    modesQuiet: { off: 'Desligado', on: 'Ligado' },
    autoHint:
      'No automático, o próprio Windows informa se há um jogo em tela cheia ou uma apresentação. O app nunca sabe o que está rodando. “Sempre” ajuda quando a detecção não percebe nada.',
    sound: 'Tom',
    sounds: { soft: 'Suave', bell: 'Sino', drop: 'Gota' },
    volume: 'Volume',
    volumeValue: (percent: number) => `${percent}%`,
    test: 'Testar tom',
    muteNote: 'Com “Calma” ligado, este tom também fica desligado.',
  },
};
