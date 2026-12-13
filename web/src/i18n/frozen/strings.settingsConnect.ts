/**
 * Frozen texts (es, fr, pt-BR) of `web/src/strings.settingsConnect.ts`, moved out of the bundle: kept for a re-activation, never
 * imported or shipped (docs/i18n/FROZEN.md). Shape as at the freeze; not type-checked.
 */
export const tSettingsConnect = {
  es: {
    sync: {
      off: 'Sin conexión',
      offLine: 'Tus datos se quedan en este dispositivo hasta que conectes un servidor propio.',
      stepServer: 'Servidor',
      stepServerHint: 'Dirección y clave de acceso de tu servidor de sincronización.',
      stepDevice: 'Este dispositivo y protección',
      stepDeviceHint: 'Cómo se llama el dispositivo y cómo se protegen los datos en el camino.',
      facts: 'Estado de la sincronización',
      factPending: 'Por enviar',
      stepConnection: 'Conexión',
    },
    ai: {
      off: 'Sin configurar',
      offLine: 'Sin proveedor, la app responde las preguntas solo en local.',
      on: (active: number, total: number) => `${active} de ${total} proveedores activos`,
      stepProviders: 'Proveedores',
      stepProvidersHint: 'El orden es la prioridad: gana el primero que responde.',
      stepUsage: 'Uso',
      stepUsageHint: 'Lo que se ha consultado hasta ahora, contado solo en este dispositivo.',
    },
    connectors: {
      stepAccess: 'Acceso',
      stepAccessHint: 'El identificador de tu propia app en el proveedor.',
      stepFeatures: 'Qué conectar',
      stepFeaturesHint: 'Elige las funciones e inicia sesión.',
    },
    share: {
      stepOnce: 'Compartir una vez como archivo',
      stepOnceHint: 'Prepara una selección y entrégala, sin conexión permanente.',
      stepOpenHint: 'Mira un archivo recibido y acéptalo.',
    },
    backup: {
      stepSave: 'Guardar',
      stepSaveHint: 'Guarda todos tus datos en un archivo en este dispositivo.',
      stepRestore: 'Restaurar',
      stepRestoreHint: 'Mira una copia, compruébala y vuelve a cargarla.',
    },
  },
  fr: {
    sync: {
      off: 'Non connecté',
      offLine:
        'Tes données restent sur cet appareil tant que tu ne connectes pas ton propre serveur.',
      stepServer: 'Serveur',
      stepServerHint: 'Adresse et clé d’accès de ton serveur de synchronisation.',
      stepDevice: 'Cet appareil et la protection',
      stepDeviceHint: 'Le nom de l’appareil et la protection des données en transit.',
      facts: 'État de la synchronisation',
      factPending: 'À envoyer',
      stepConnection: 'Connexion',
    },
    ai: {
      off: 'Non configuré',
      offLine: 'Sans fournisseur, l’app ne répond aux questions qu’en local.',
      on: (active: number, total: number) => `${active} fournisseur(s) actif(s) sur ${total}`,
      stepProviders: 'Fournisseurs',
      stepProvidersHint: 'L’ordre est la priorité : le premier qui répond l’emporte.',
      stepUsage: 'Utilisation',
      stepUsageHint: 'Ce qui a été demandé jusqu’ici, compté sur cet appareil seulement.',
    },
    connectors: {
      stepAccess: 'Accès',
      stepAccessHint: 'L’identifiant de ta propre app chez le fournisseur.',
      stepFeatures: 'Ce qu’il faut connecter',
      stepFeaturesHint: 'Choisis les fonctions et connecte-toi.',
    },
    share: {
      stepOnce: 'Partager une fois en fichier',
      stepOnceHint: 'Prépare une sélection et remets-la, sans connexion permanente.',
      stepOpenHint: 'Regarde un fichier reçu et reprends-le.',
    },
    backup: {
      stepSave: 'Sauvegarder',
      stepSaveHint: 'Mets toutes tes données dans un fichier sur cet appareil.',
      stepRestore: 'Restaurer',
      stepRestoreHint: 'Regarde une sauvegarde, vérifie-la et remets-la en place.',
    },
  },
  'pt-BR': {
    sync: {
      off: 'Não conectado',
      offLine: 'Seus dados ficam neste dispositivo até você conectar um servidor próprio.',
      stepServer: 'Servidor',
      stepServerHint: 'Endereço e chave de acesso do seu servidor de sincronização.',
      stepDevice: 'Este dispositivo e proteção',
      stepDeviceHint: 'Como o dispositivo se chama e como os dados são protegidos no caminho.',
      facts: 'Estado da sincronização',
      factPending: 'A enviar',
      stepConnection: 'Conexão',
    },
    ai: {
      off: 'Não configurado',
      offLine: 'Sem provedor, o app responde às perguntas apenas localmente.',
      on: (active: number, total: number) => `${active} de ${total} provedores ativos`,
      stepProviders: 'Provedores',
      stepProvidersHint: 'A ordem é a prioridade: vale o primeiro que responder.',
      stepUsage: 'Uso',
      stepUsageHint: 'O que já foi perguntado, contado apenas neste dispositivo.',
    },
    connectors: {
      stepAccess: 'Acesso',
      stepAccessHint: 'O identificador do seu próprio app no provedor.',
      stepFeatures: 'O que conectar',
      stepFeaturesHint: 'Escolha os recursos e entre.',
    },
    share: {
      stepOnce: 'Compartilhar uma vez como arquivo',
      stepOnceHint: 'Monte uma seleção e entregue, sem conexão permanente.',
      stepOpenHint: 'Veja um arquivo recebido e aceite.',
    },
    backup: {
      stepSave: 'Salvar',
      stepSaveHint: 'Coloque todos os seus dados em um arquivo neste dispositivo.',
      stepRestore: 'Restaurar',
      stepRestoreHint: 'Veja um backup, confira e restaure.',
    },
  },
};
