import type { Strings } from '@/strings';

export const home: Strings['home'] = {
  title: 'Vue d’ensemble',
  emptyTitle: 'Aucun module actif pour l’instant',
  emptyText: 'Activez des modules dans la bibliothèque pour voir des cartes ici.',
  toLibrary: 'Vers la bibliothèque',
  noWidgets: 'Les modules actifs ne proposent pas de cartes.',
  setupRow: {
    title: 'À configurer',
    hint: 'Ces cartes affichent quelque chose dès qu’une étape est faite.',
  },
  agenda: {
    title: 'Aujourd’hui · Demain · cette semaine',
    today: 'Aujourd’hui',
    tomorrow: 'Demain',
    week: 'Cette semaine',
    empty: 'Rien de prévu dans les prochains jours.',
    emptyAction: 'Ajouter un événement',
    all: 'Tous les événements',
  },
};
