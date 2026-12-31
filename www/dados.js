const SAMPLE = {
  materials: [
    { id: 'cp05', type: 'BASE', name: 'CP05', notes: '' },
    { id: 'cp10', type: 'BASE', name: 'CP10', notes: '' },
    { id: 'vermelho', type: 'PIGMENT', name: 'Vermelho Pro Delphus', color: '#c3271b', notes: '' },
    { id: 'amarelo', type: 'PIGMENT', name: 'Amarelo', color: '#f0c546', notes: '' },
    { id: 'marrom', type: 'PIGMENT', name: 'Marrom', color: '#6b2a20', notes: '' },
    { id: 'azul', type: 'PIGMENT', name: 'Azul', color: '#2f5fa8', notes: '' },
    { id: 'branco', type: 'PIGMENT', name: 'Branco', color: '#f4f1ea', notes: '' },
  ],
  formulas: [
    {
      id: 'corfigado', kind: 'COLOR', name: 'Cor de fígado', color: '#7d2a1f', example: true, notes: [],
      steps: [
        { type: 'PUT', ids: ['marrom', 'vermelho'], note: '' },
        { type: 'DO', action: 'Mexer', time: '', timeUnit: 'MIN', note: 'Até virar uma cor só.' },
        { type: 'CHECK', question: 'A cor ficou igual?', fix: { type: 'DO', action: 'Mexer', time: '', timeUnit: 'MIN', note: 'Só mais um pouco.' }, note: '' },
      ],
      items: [{ id: 'marrom', refId: null }, { id: 'vermelho', refId: 'marrom', refAmount: 8, refUnit: 'G', amount: 2, unit: 'G' }],
    },
    {
      id: 'cormucosa', kind: 'COLOR', name: 'Cor de mucosa', color: '#e58a92', example: true, steps: [], notes: [],
      items: [
        { id: 'cp05', refId: null },
        { id: 'branco', refId: 'cp05', refAmount: 50, refUnit: 'G', amount: 6, unit: 'G' },
        { id: 'vermelho', refId: 'branco', refAmount: 6, refUnit: 'G', amount: 1, unit: 'G' },
      ],
    },
    {
      id: 'figado', kind: 'COMPONENT', name: 'Fígado', example: true, baseIds: ['cp05'],
      items: [{ id: 'corfigado', refId: 'cp05', refAmount: 500, refUnit: 'G', amount: 2, unit: 'G' }, { id: CALCITE, refId: 'cp05', refAmount: 500, refUnit: 'G', amount: 40, unit: 'G' }],
      steps: [
        { type: 'PUT', ids: ['cp05', 'corfigado'], note: '' },
        { type: 'DO', action: 'Mexer', time: '1', timeUnit: 'MIN', note: 'Até a cor ficar igual em toda parte.' },
        { type: 'PUT', ids: [CALCITE], note: 'Coloque aos poucos.' },
        { type: 'DO', action: 'Mexer', time: '', timeUnit: 'MIN', note: 'Sem deixar grumo.' },
        { type: 'WAIT', time: '30', timeUnit: 'SEC', note: 'Deixe parado para as bolhas subirem.' },
        { type: 'CHECK', question: 'Ficou sem bolha?', fix: { type: 'WAIT', time: '20', timeUnit: 'SEC', note: 'Deixe parado para o resto das bolhas subir.' }, note: '' },
      ], notes: [],
    },
    {
      id: 'pele', kind: 'COMPONENT', name: 'Pele com gordura', example: true, baseIds: ['cp05', 'cp10'],
      items: [
        { id: 'cormucosa', refId: 'cp05', refAmount: 1, refUnit: 'KG', amount: 12, unit: 'G' },
        { id: 'amarelo', refId: 'cp10', refAmount: 1, refUnit: 'KG', amount: 1.5, unit: 'G' },
        { id: CALCITE, refId: ALL_BASES, refAmount: 1, refUnit: 'KG', amount: 60, unit: 'G' },
      ],
      steps: [], notes: [],
    },
    {
      id: 'abdome', kind: 'COMPONENT', name: 'Abdome com fígado', example: true, baseIds: ['cp10'],
      items: [{ id: 'figado', refId: 'cp10', refAmount: 1, refUnit: 'KG', amount: 300, unit: 'G' }, { id: 'amarelo', refId: 'cp10', refAmount: 1, refUnit: 'KG', amount: 800, unit: 'MG' }],
      steps: [], notes: [],
    },
  ],
  saved: [],
}
