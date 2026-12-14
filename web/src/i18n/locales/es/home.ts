import type { Strings } from '@/strings';

export const home: Strings['home'] = {
  title: 'Resumen',
  emptyTitle: 'Aún no hay módulos activos',
  emptyText: 'Activa módulos en la biblioteca para ver tarjetas aquí.',
  toLibrary: 'Ir a la biblioteca',
  noWidgets: 'Los módulos activos no ofrecen tarjetas.',
  setupRow: {
    title: 'Por configurar',
    hint: 'Estas tarjetas muestran algo en cuanto se da un paso.',
  },
  agenda: {
    title: 'Hoy · Mañana · esta semana',
    today: 'Hoy',
    tomorrow: 'Mañana',
    week: 'Esta semana',
    empty: 'No hay nada previsto en los próximos días.',
    emptyAction: 'Añadir un evento',
    all: 'Todos los eventos',
  },
};
