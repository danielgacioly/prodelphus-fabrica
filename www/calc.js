const CALCITE = 'CALCITE'
const ALL_BASES = 'ALL_BASES'
const UNIT_MG = { MG: 1, G: 1000, KG: 1000000 }
const UNIT_LABEL = { MG: 'mg', G: 'g', KG: 'kg' }
const UNIT_DECIMALS = { MG: 2, G: 4, KG: 6 }
const READABLE_DIGITS = 4
const MIN_BASE_MG = 100 * UNIT_MG.G
const MAX_BASE_MG = 40 * UNIT_MG.KG

const toMg = (amount, unit) => amount * UNIT_MG[unit]

function bestUnit(mg) {
  if (mg >= UNIT_MG.KG) return 'KG'
  if (mg >= UNIT_MG.G) return 'G'
  return 'MG'
}

function formatNumber(value, decimals) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: decimals }).format(value)
}

function splitMass(mg, unit = bestUnit(mg)) {
  const value = mg / UNIT_MG[unit]
  const decimals = value >= 1 ? Math.max(0, READABLE_DIGITS - String(Math.floor(value)).length) : UNIT_DECIMALS[unit]
  return { value: formatNumber(value, decimals), unit: UNIT_LABEL[unit] }
}

function formatMass(mg, unit) {
  const mass = splitMass(mg, unit)
  return `${mass.value} ${mass.unit}`
}

function parseAmount(text) {
  const value = Number(String(text ?? '').replace(',', '.'))
  return Number.isFinite(value) ? value : 0
}

const baseTotal = (inputs) => inputs.reduce((sum, i) => sum + toMg(i.amount, i.unit), 0)

function baseProblem(totalMg) {
  if (!(totalMg > 0)) return 'EMPTY'
  if (totalMg < MIN_BASE_MG) return 'TOO_LOW'
  if (totalMg > MAX_BASE_MG) return 'TOO_HIGH'
  return null
}

const ratioOf = (item) => toMg(item.amount, item.unit) / toMg(item.refAmount, item.refUnit)

function componentLines(component, inputs) {
  const given = new Map(inputs.map((input) => [input.baseId, toMg(input.amount, input.unit)]))
  given.set(ALL_BASES, baseTotal(inputs))
  const amountOf = (id) => given.get(id)
    ?? component.items.filter((item) => item.id === id).reduce((sum, item) => sum + amountOf(item.refId) * ratioOf(item), 0)
  return [...new Set(component.items.map((item) => item.id))].map((materialId) => ({ materialId, mg: amountOf(materialId) }))
}

function colorShares(color) {
  const items = new Map(color.items.map((item) => [item.id, item]))
  const shareOf = (item) => (item.refId ? shareOf(items.get(item.refId)) * ratioOf(item) : 1)
  return new Map(color.items.map((item) => [item.id, shareOf(item)]))
}

function colorLines(color, totalMg) {
  const shares = colorShares(color)
  const whole = [...shares.values()].reduce((sum, share) => sum + share, 0)
  return [...shares].map(([materialId, share]) => ({ materialId, mg: (share / whole) * totalMg }))
}

function linesToMake(formula, mg) {
  if (formula.kind === 'COLOR') return colorLines(formula, mg)
  if (formula.baseIds.length !== 1) return null
  const [baseId] = formula.baseIds
  const perGram = componentLines(formula, [{ baseId, amount: 1, unit: 'G' }])
  const yieldMg = perGram.reduce((sum, line) => sum + line.mg, UNIT_MG.G)
  const baseMg = (mg / yieldMg) * UNIT_MG.G
  return [{ materialId: baseId, mg: baseMg }, ...componentLines(formula, [{ baseId, amount: baseMg, unit: 'MG' }])]
}
