const test = require('node:test')
const assert = require('node:assert/strict')
const { createTabletStore } = require('./carregar.cjs')(['armazem.js'], ['createTabletStore'])

const sample = () => ({ version: 8, calc: {}, draft: null, guide: null, materials: [{ id: 'azul' }], formulas: [{ id: 'roxo' }], saved: [{ id: 's1', at: 5 }] })

function fakeTablet(rows = new Map()) {
  const tablet = { rows, writes: [], failing: false }
  tablet.call = async (method, { put, remove }) => {
    if (tablet.failing) throw new Error('disco cheio')
    if (method === 'read') return { rows: [...rows.values()] }
    tablet.writes.push({ put, remove })
    for (const row of put) rows.set(`${row.kind} ${row.id}`, row)
    for (const row of remove) rows.delete(`${row.kind} ${row.id}`)
  }
  return tablet
}

function openStore(tablet, holder) {
  const results = []
  const store = createTabletStore(tablet.call, () => holder.state, (worked) => results.push(worked))
  return { store, results }
}

test('não grava nada antes de ser liberado', async () => {
  const tablet = fakeTablet()
  await openStore(tablet, { state: sample() }).store.save()
  assert.equal(tablet.writes.length, 0)
})

test('o que foi gravado volta igual ao abrir de novo', async () => {
  const tablet = fakeTablet()
  const { store } = openStore(tablet, { state: sample() })
  assert.equal(await store.load(), null)
  store.enable()
  await store.save()
  assert.deepEqual(await openStore(tablet, {}).store.load(), sample())
})

test('grava só o que mudou e apaga o que saiu', async () => {
  const tablet = fakeTablet()
  const holder = { state: sample() }
  const { store } = openStore(tablet, holder)
  store.enable()
  await store.save()
  holder.state = { ...holder.state, materials: [], draft: { name: 'Pele' } }
  await store.save()
  const { put, remove } = tablet.writes[1]
  assert.deepEqual(put.map((row) => row.id), ['draft'])
  assert.deepEqual(remove, [{ kind: 'material', id: 'azul' }])
})

test('depois de uma falha, tenta gravar de novo', async () => {
  const tablet = fakeTablet()
  const { store, results } = openStore(tablet, { state: sample() })
  store.enable()
  tablet.failing = true
  await store.save()
  tablet.failing = false
  await store.save()
  assert.deepEqual(results, [false, true])
  assert.equal(tablet.rows.size, 7)
})
