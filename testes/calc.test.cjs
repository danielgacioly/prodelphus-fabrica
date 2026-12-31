const test = require('node:test')
const assert = require('node:assert/strict')
const { SAMPLE, componentLines, colorLines } = require('./carregar.cjs')(['calc.js', 'dados.js'], ['SAMPLE', 'componentLines', 'colorLines'])

const formula = (id) => SAMPLE.formulas.find((item) => item.id === id)
const grams = (lines) => Object.fromEntries(lines.map(({ materialId, mg }) => [materialId, Number((mg / 1000).toFixed(6))]))

test('componente: 2 kg de base', () => {
  assert.deepEqual(grams(componentLines(formula('figado'), [{ baseId: 'cp05', amount: 2, unit: 'KG' }])), { corfigado: 8, CALCITE: 160 })
})

test('cor: divide o total pelas proporções', () => {
  assert.deepEqual(grams(colorLines(formula('corfigado'), 8000)), { marrom: 6.4, vermelho: 1.6 })
})
