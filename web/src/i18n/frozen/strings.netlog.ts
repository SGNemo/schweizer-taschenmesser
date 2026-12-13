/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.netlog.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tNet = {
  es: {
    title: '¿Qué salió y adónde?',
    description:
      'Todo lo que la app ha enviado a la red desde que se inició: hora, destino, motivo y tamaño, nunca contenido. La lista se queda en este dispositivo.',
    keywords: [
      'red',
      'registro de conexiones',
      'bloquear',
      'sin conexión',
      'privacidad',
      'registro',
    ],
    summary: (n: number, hosts: number) =>
      n === 0
        ? 'Desde el inicio: ninguna conexión.'
        : `Desde el inicio: ${n} ${n === 1 ? 'conexión' : 'conexiones'} a ${hosts} ${hosts === 1 ? 'destino' : 'destinos'}.`,
    empty: 'Ninguna conexión hasta ahora.',
    listLabel: 'Conexiones desde el inicio',
    reasons: {
      update: 'Búsqueda de actualizaciones',
      sync: 'Sincronización',
      push: 'Recordatorios (push)',
      calendar: 'Suscripción de calendario',
      connector: 'Conexión (Google, Spotify)',
      ai: 'IA',
      weather: 'Tiempo',
      maps: 'Mapa y búsqueda de lugares',
      currency: 'Conversor de divisas',
      ip: 'Mostrar IP pública',
      download: 'Descarga de modelo',
      other: 'Otros',
    } as Record<string, string>,
    status: {
      blocked: 'bloqueada',
      error: 'sin respuesta',
      native: 'hecha por la propia app, tamaño desconocido',
    } as Record<string, string>,
    statusCode: (code: number) => `Respuesta ${code}`,
    size: (out: number, inn: number | undefined) =>
      inn === undefined
        ? `enviado ${formatBytes(out)}`
        : `enviado ${formatBytes(out)}, recibido ${formatBytes(inn)}`,
    block: 'Bloquear la red',
    blockHint:
      'La app no envía nada hasta que lo permitas de nuevo. Sincronización, búsqueda de actualizaciones, tiempo e IA indican entonces «bloqueada». Tus datos en este dispositivo y esta lista siguen funcionando.',
    blockedNote: 'La red está bloqueada. No sale nada.',
    keep: 'Conservar la lista en este dispositivo',
    keepHint:
      'Si no, solo dura hasta cerrar la app. La lista nunca se sincroniza, se copia ni pasa al diagnóstico.',
    clear: 'Vaciar lista',
    cleared: 'Lista vaciada.',
  },
  fr: {
    title: 'Qu’est-ce qui est parti, et où ?',
    description:
      'Tout ce que l’app a envoyé au réseau depuis son démarrage : heure, destination, motif et taille, jamais le contenu. La liste reste sur cet appareil.',
    keywords: [
      'réseau',
      'journal des connexions',
      'bloquer',
      'hors ligne',
      'confidentialité',
      'journal',
    ],
    summary: (n: number, hosts: number) =>
      n === 0
        ? 'Depuis le démarrage : aucune connexion.'
        : `Depuis le démarrage : ${n} ${n === 1 ? 'connexion' : 'connexions'} vers ${hosts} ${hosts === 1 ? 'destination' : 'destinations'}.`,
    empty: 'Aucune connexion jusqu’ici.',
    listLabel: 'Connexions depuis le démarrage',
    reasons: {
      update: 'Recherche de mises à jour',
      sync: 'Synchronisation',
      push: 'Rappels (push)',
      calendar: 'Abonnement de calendrier',
      connector: 'Connexion (Google, Spotify)',
      ai: 'IA',
      weather: 'Météo',
      maps: 'Carte et recherche de lieux',
      currency: 'Convertisseur de devises',
      ip: 'Afficher l’IP publique',
      download: 'Téléchargement de modèle',
      other: 'Autre',
    } as Record<string, string>,
    status: {
      blocked: 'bloquée',
      error: 'sans réponse',
      native: 'faite par l’app elle-même, taille inconnue',
    } as Record<string, string>,
    statusCode: (code: number) => `Réponse ${code}`,
    size: (out: number, inn: number | undefined) =>
      inn === undefined
        ? `envoyé ${formatBytes(out)}`
        : `envoyé ${formatBytes(out)}, reçu ${formatBytes(inn)}`,
    block: 'Bloquer le réseau',
    blockHint:
      'L’app n’envoie plus rien jusqu’à ce que vous l’autorisiez de nouveau. Synchronisation, recherche de mises à jour, météo et IA indiquent alors « bloquée ». Vos données sur cet appareil et cette liste continuent de fonctionner.',
    blockedNote: 'Le réseau est bloqué. Rien ne sort.',
    keep: 'Garder la liste sur cet appareil',
    keepHint:
      'Sinon elle ne dure que jusqu’à la fermeture de l’app. La liste n’est jamais synchronisée, sauvegardée ni ajoutée au diagnostic.',
    clear: 'Vider la liste',
    cleared: 'Liste vidée.',
  },
  'pt-BR': {
    title: 'O que foi para onde?',
    description:
      'Tudo o que o app enviou para a rede desde que iniciou: hora, destino, motivo e tamanho, nunca o conteúdo. A lista fica neste dispositivo.',
    keywords: ['rede', 'registro de conexões', 'bloquear', 'offline', 'privacidade', 'registro'],
    summary: (n: number, hosts: number) =>
      n === 0
        ? 'Desde o início: nenhuma conexão.'
        : `Desde o início: ${n} ${n === 1 ? 'conexão' : 'conexões'} com ${hosts} ${hosts === 1 ? 'destino' : 'destinos'}.`,
    empty: 'Nenhuma conexão até agora.',
    listLabel: 'Conexões desde o início',
    reasons: {
      update: 'Verificação de atualização',
      sync: 'Sincronização',
      push: 'Lembretes (push)',
      calendar: 'Assinatura de calendário',
      connector: 'Conexão (Google, Spotify)',
      ai: 'IA',
      weather: 'Clima',
      maps: 'Mapa e busca de lugares',
      currency: 'Conversor de moedas',
      ip: 'Mostrar IP público',
      download: 'Download de modelo',
      other: 'Outros',
    } as Record<string, string>,
    status: {
      blocked: 'bloqueada',
      error: 'sem resposta',
      native: 'feita pelo próprio app, tamanho desconhecido',
    } as Record<string, string>,
    statusCode: (code: number) => `Resposta ${code}`,
    size: (out: number, inn: number | undefined) =>
      inn === undefined
        ? `enviado ${formatBytes(out)}`
        : `enviado ${formatBytes(out)}, recebido ${formatBytes(inn)}`,
    block: 'Bloquear a rede',
    blockHint:
      'O app não envia nada até você permitir de novo. Sincronização, verificação de atualização, clima e IA informam então “bloqueada”. Seus dados neste dispositivo e esta lista continuam funcionando.',
    blockedNote: 'A rede está bloqueada. Nada sai.',
    keep: 'Manter a lista neste dispositivo',
    keepHint:
      'Caso contrário, ela dura só até o app fechar. A lista nunca é sincronizada, copiada em backup nem incluída no diagnóstico.',
    clear: 'Limpar lista',
    cleared: 'Lista limpa.',
  },
};
