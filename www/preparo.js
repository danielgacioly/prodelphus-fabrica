const TIME_MS = { SEC: 1000, MIN: 60000, HOUR: 3600000 }
const TIME_LABEL = { SEC: 'seg', MIN: 'min', HOUR: 'h' }
const TIME_WORD = { SEC: ['segundo', 'segundos'], MIN: ['minuto', 'minutos'], HOUR: ['hora', 'horas'] }
const ACTION_NAMES = ['Mexer', 'Bater', 'Aquecer', 'Despejar']
const STEP_TYPES = {
  PUT: { label: 'Colocar', about: 'Colocar materiais na mistura', blank: { ids: [] } },
  DO: { label: 'Fazer', about: 'Mexer, bater, aquecer, despejar…', blank: { action: ACTION_NAMES[0], time: '', timeUnit: 'MIN' } },
  WAIT: { label: 'Esperar', about: 'Deixar parado por um tempo', blank: { time: '', timeUnit: 'MIN' } },
  CHECK: { label: 'Conferir', about: 'Ver se ficou bom antes de seguir', blank: { question: '', fix: null } },
  CUSTOM: { label: 'Outro', about: 'Escolher o ícone e escrever o nome', blank: { icon: 'HAND', name: '', time: '', timeUnit: 'MIN' } },
}
const TYPE_ICONS = {
  PUT: '<path d="M12 2v10m-4-4 4 4 4-4M4 11v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>',
  DO: '<path d="M20 12a8 8 0 1 1-2.500-5.800M20 3v5h-5"/>',
  WAIT: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.500 2"/>',
  CHECK: '<circle cx="12" cy="12" r="9"/><path d="m8 12.500 3 3 5.500-6.500"/>',
  CUSTOM: '<path d="M12 5v14M5 12h14"/>',
}
const CUSTOM_ICONS = {
  HAND: ['Mão', '<path d="M7 13V6.500a1.500 1.500 0 0 1 3 0V11m0-6a1.500 1.500 0 0 1 3 0v6m0-5a1.500 1.500 0 0 1 3 0v5m0-2.500a1.500 1.500 0 0 1 3 0V15a6 6 0 0 1-6 6h-1.500a6 6 0 0 1-4.800-2.400L4 15a1.500 1.500 0 0 1 2.300-1.900z"/>'],
  FIRE: ['Fogo', '<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2.500 1.500-4 2.500-5 .5 1.500 1.500 2 2 2 0-3 0-5 1.500-8z"/>'],
  COLD: ['Gelo', '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3"/>'],
  TEMPERATURE: ['Temperatura', '<path d="M14 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0zM12 9v8"/>'],
  DROP: ['Gota', '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'],
  WIND: ['Vento', '<path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h6"/>'],
  MOLD: ['Molde', '<path d="m3 8 9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>'],
  CUT: ['Tesoura', '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.100 15.900M14.500 14.500 20 20M8.100 8.100 12 12"/>'],
  BRUSH: ['Pincel', '<path d="M20 4 11 13M9 13a3.500 3.500 0 0 1 2.500 2.500c0 3-3 4.500-7.500 4.500 1.500-1 1.500-2 1.500-3.500A3.500 3.500 0 0 1 9 13z"/>'],
  CLEAN: ['Limpeza', '<path d="M12 3v7M7 10h10l1.500 11h-13zM10 15v6M14 15v6"/>'],
  EYE: ['Olho', '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'],
  SAFETY: ['Proteção', '<path d="m12 3 8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/>'],
}

const newStep = (type) => ({ type, note: '', ...structuredClone(STEP_TYPES[type].blank) })
const stepFromText = (text) => ({ ...newStep('CUSTOM'), name: text })
const FIX_TYPES = ['PUT', 'DO', 'WAIT', 'CUSTOM']
const JUST_FIX = stepFromText('Arrume e confira de novo')
const upgradeFix = (step) => (typeof step.fix === 'string' ? { ...step, fix: step.fix.trim() ? stepFromText(step.fix.trim().replace(/\.$/, '')) : null } : step)
const upgradeAction = (step) => (step.action === 'Outra' ? { ...stepFromText(step.note), time: step.time, timeUnit: step.timeUnit } : step)
const iconKey = (step) => (step.type === 'CUSTOM' ? step.icon : step.type)
const stepDuration = (step) => (step.time ? parseAmount(step.time) * TIME_MS[step.timeUnit] : 0)
const asQuestion = (text) => text.trim().replace(/[\s.?]*$/, '?')
const ingredientsOf = (formula) => [...new Set([...(formula.baseIds ?? []), ...formula.items.map((item) => item.id)])]

function durationText(step) {
  const [one, many] = TIME_WORD[step.timeUnit]
  return `${step.time} ${parseAmount(step.time) === 1 ? one : many}`
}

function notPlaced(formula) {
  const placed = formula.steps.flatMap((step) => step.ids ?? [])
  return ingredientsOf(formula).filter((id) => !placed.includes(id))
}

function dropMissing(formula) {
  const known = ingredientsOf(formula)
  for (const step of formula.steps.flatMap((one) => (one.fix ? [one, one.fix] : [one]))) {
    if (step.ids) step.ids = step.ids.filter((id) => known.includes(id))
  }
}

function placeIngredient(steps, index, id) {
  const wasHere = steps[index].ids.includes(id)
  for (const step of steps) {
    if (step.ids) step.ids = step.ids.filter((other) => other !== id)
  }
  if (!wasHere) steps[index].ids.push(id)
}

function stepProblem(step) {
  if (step.type === 'PUT' && !step.ids.length) return 'marque o que é para colocar.'
  if (step.type === 'CUSTOM' && !step.name.trim()) return 'escreva o nome do passo.'
  if (step.type === 'WAIT' && !(stepDuration(step) > 0)) return 'diga quanto tempo esperar.'
  if (step.type === 'CHECK' && !step.question.trim()) return 'escreva a pergunta.'
  return step.fix ? stepProblem(step.fix) : ''
}

function fixText(fix, nameOf) {
  if (fix.type === 'PUT') return `Colocar mais ${fix.ids.map(nameOf).join(', ')}`
  return stepText(fix, nameOf).title
}

function stepText(step, nameOf) {
  const note = step.note.trim()
  if (step.type === 'PUT') return { title: `Colocar ${step.ids.map(nameOf).join(', ')}`, detail: note }
  if (step.type === 'WAIT') return { title: `Esperar ${durationText(step)}`, detail: note }
  if (step.type === 'CHECK') return { title: step.question, detail: step.fix ? `Se não: ${fixText(step.fix, nameOf)}` : '' }
  const time = stepDuration(step) > 0 ? ` por ${durationText(step)}` : ''
  return { title: (step.type === 'CUSTOM' ? step.name : step.action) + time, detail: note }
}

function guideSteps(formula, amounts) {
  const missing = notPlaced(formula)
  const steps = missing.length ? [{ ...newStep('PUT'), ids: missing }, ...formula.steps] : formula.steps
  return structuredClone(steps)
    .map((step) => (step.ids ? { ...step, ids: step.ids.filter((id) => amounts.get(id) > 0) } : step))
    .filter((step) => !step.ids || step.ids.length)
}

function clockText(ms) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  const pad = (value) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return `${hours ? `${hours}:` : ''}${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`
}
