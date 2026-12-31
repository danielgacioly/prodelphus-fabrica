const test = require('node:test')
const assert = require('node:assert/strict')
const { keepsFacts } = require('./carregar.cjs')(['voz.js'], ['keepsFacts'])

const cases = [
  ['mexe ai cinco minuto sem para', 'Mexer por 5 minutos sem parar.', true],
  ['vinte e cinco segundos', '25 segundos.', true],
  ['1,5 quilo', '1.5 kg.', true],
  ['mexe cinco minutos', 'Mexer por 15 minutos.', false],
  ['coloca 5g', 'Coloque 5 kg.', false],
  ['nao mexer', 'Mexer.', false],
]

for (const [before, after, accepted] of cases) {
  test(`${accepted ? 'aceita' : 'recusa'}: ${before} → ${after}`, () => assert.equal(keepsFacts(before, after), accepted))
}
