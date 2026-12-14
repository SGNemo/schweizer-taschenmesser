import type { Strings } from '@/strings';

export const home: Strings['home'] = {
  title: 'Visão geral',
  emptyTitle: 'Nenhum módulo ativo ainda',
  emptyText: 'Ative módulos na biblioteca para ver cartões aqui.',
  toLibrary: 'Ir para a biblioteca',
  noWidgets: 'Os módulos ativos não oferecem cartões.',
  setupRow: {
    title: 'Ainda a configurar',
    hint: 'Estes cartões mostram algo assim que um passo for feito.',
  },
  agenda: {
    title: 'Hoje · Amanhã · esta semana',
    today: 'Hoje',
    tomorrow: 'Amanhã',
    week: 'Esta semana',
    empty: 'Não há nada previsto para os próximos dias.',
    emptyAction: 'Adicionar evento',
    all: 'Todos os eventos',
  },
};
