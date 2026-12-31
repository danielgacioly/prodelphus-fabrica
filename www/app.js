{
const STORE = 'fabrica-prototipo-v2'
const OLD_STORE = 'fabrica-prototipo-v1'
const WANTED = 'TOTAL'
const CALCITE_COLOR = '#e4e0d6'
const NEUTRAL = '#d2d2d7'
const PALETTE = ['#c3271b', '#e58a92', '#f3c9b5', '#f0c546', '#d9822b', '#6b2a20', '#8c5a3c', '#2f5fa8', '#7fb2d9', '#4b7a45', '#f4f1ea', '#262626']
const GROUPS = {
  COLOR: { label: 'Cor', list: () => ofKind('COLOR') },
  PIGMENT: { label: 'Tinta', list: () => ofType('PIGMENT') },
  CALCITE: { label: 'Calcita', list: () => [{ id: CALCITE, name: 'Calcita' }] },
  COMPONENT: { label: 'Componente', list: () => ofKind('COMPONENT') },
  BASE: { label: 'Base', list: () => ofType('BASE') },
}
const GROUPS_FOR = { COMPONENT: ['PIGMENT', 'COLOR', 'CALCITE', 'BASE', 'COMPONENT'], COLOR: ['PIGMENT', 'BASE', 'COLOR'] }
const main = document.getElementById('main')
const dialog = document.getElementById('dialog')
const toastBox = document.getElementById('toast')

const clone = (value) => JSON.parse(JSON.stringify(value))
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR')
const sameName = (a, b) => a.trim().toLocaleLowerCase('pt-BR') === b.trim().toLocaleLowerCase('pt-BR')
const emptyCalc = () => ({ formulaId: null, inputs: {}, active: null })
const freshState = () => ({ version: 8, ...clone(SAMPLE), calc: emptyCalc(), draft: null, guide: null })
const toLines = (text) => (text ?? '').split('\n').map((line) => line.trim()).filter(Boolean)

const upgradeV1Formula = (old) => ({
  id: old.id, kind: 'COMPONENT', name: old.name, baseIds: old.baseIds, steps: toLines(old.process), notes: toLines(old.notes),
  items: old.rules.map((r) => ({ id: r.materialId, baseId: r.baseId, refAmount: r.baseAmount, refUnit: r.baseUnit, amount: r.amount, unit: r.unit })),
})

function upgradeV2Formula({ refAmount, refUnit, process, notes, ...old }) {
  const shared = { ...old, steps: toLines(process), notes: toLines(notes) }
  if (old.kind === 'COLOR') return shared
  return { ...shared, kind: 'COMPONENT', items: old.items.map((i) => ({ ...i, refAmount, refUnit })) }
}

const upgradeSaved = (saved) => ({ ...saved, kind: saved.bases[0]?.id === WANTED ? 'COLOR' : 'COMPONENT' })

const upgradeSteps = (formula) => ({ ...formula, steps: formula.steps.map((step) => (typeof step === 'string' ? stepFromText(step) : step)) })

function upgradeV3(old) {
  const samples = clone(SAMPLE.formulas)
  return {
    ...old, version: 5, guide: null, draft: old.draft && upgradeSteps(old.draft),
    formulas: old.formulas.map((f) => (f.example && samples.find((sample) => sample.id === f.id)) || upgradeSteps(f)),
  }
}

function upgradeV4(old) {
  const upgrade = (holder) => holder && { ...holder, steps: holder.steps.map(upgradeAction) }
  return { ...old, version: 5, formulas: old.formulas.map(upgrade), draft: upgrade(old.draft), guide: upgrade(old.guide) }
}

function weightsToRatios(formula) {
  if (formula?.kind !== 'COLOR' || formula.items.some((item) => item.refId !== undefined)) return formula
  const [first, ...others] = formula.items
  if (!first) return formula
  const { id: refId, amount: refAmount, unit: refUnit } = first
  return { ...formula, items: [{ id: refId, refId: null }, ...others.map(({ id, amount, unit }) => ({ id, refId, refAmount, refUnit, amount, unit }))] }
}

const upgradeV5 = (old) => ({ ...old, version: 6, formulas: old.formulas.map(weightsToRatios), draft: weightsToRatios(old.draft) })

function anchorItems(formula) {
  if (formula?.kind !== 'COMPONENT') return formula
  const anchor = formula.baseIds.length === 1 ? formula.baseIds[0] : ALL_BASES
  return { ...formula, items: formula.items.map(({ baseId, ...item }) => ({ ...item, refId: item.refId ?? baseId ?? anchor })) }
}

function upgradeV6(old) {
  const draft = old.draft && { ...anchorItems(old.draft), page: 'name', reviewing: false }
  return { ...old, version: 7, formulas: old.formulas.map(anchorItems), draft }
}

function upgradeV7(old) {
  const samples = clone(SAMPLE.formulas)
  const upgrade = (holder) => holder && { ...holder, steps: holder.steps.map(upgradeFix) }
  return {
    ...old, version: 8, draft: upgrade(old.draft), guide: upgrade(old.guide),
    formulas: old.formulas.map((f) => (f.example && samples.find((sample) => sample.id === f.id)) || upgrade(f)),
  }
}

const fromV6 = (old) => upgradeV7(upgradeV6(old))
const fromV5 = (old) => fromV6(upgradeV5(old))

function upgradeState(old) {
  if (!old?.materials) return freshState()
  if (old.version === 8) return old
  if (old.version === 7) return upgradeV7(old)
  if (old.version === 6) return fromV6(old)
  if (old.version === 5) return fromV5(old)
  if (old.version === 4) return fromV5(upgradeV4(old))
  if (old.version === 3) return fromV5(upgradeV3(old))
  const saved = old.saved.map(upgradeSaved)
  if (old.version === 2) {
    return fromV5(upgradeV3({ ...old, saved, formulas: old.formulas.map(upgradeV2Formula), draft: old.draft && upgradeV2Formula(old.draft) }))
  }
  const fresh = freshState()
  const merge = (current, extra) => [...current.filter((c) => !extra.some((e) => e.id === c.id)), ...extra]
  return {
    ...fresh, saved,
    materials: merge(fresh.materials, old.materials),
    formulas: merge(fresh.formulas, old.formulas.filter((f) => !f.example).map(upgradeV1Formula).map(upgradeSteps).map(anchorItems)),
  }
}

let storageWorks = true
function loadState() {
  try {
    return upgradeState(JSON.parse(localStorage.getItem(STORE) ?? localStorage.getItem(OLD_STORE)))
  } catch {
    storageWorks = false
    return freshState()
  }
}
const inTablet = Boolean(window.Capacitor?.isNativePlatform?.())
const tabletStore = inTablet && createTabletStore(
  (method, options) => window.Capacitor.nativePromise('Storage', method, options),
  () => state,
  (worked) => {
    if (storageWorks && !worked) toast('Não consegui guardar no tablet')
    storageWorks = worked
  },
)
let state = inTablet ? freshState() : loadState()

function persist() {
  if (inTablet) { tabletStore.save(); return }
  try {
    localStorage.setItem(STORE, JSON.stringify(state))
    storageWorks = true
  } catch {
    storageWorks = false
  }
}

let toastTimer
function toast(message) {
  toastBox.textContent = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastBox.textContent = '' }, 2600)
}

const materialOf = (id) => state.materials.find((m) => m.id === id)
const formulaOf = (id) => state.formulas.find((f) => f.id === id)
const ofType = (type) => state.materials.filter((m) => m.type === type).sort(byName)
const ofKind = (kind) => state.formulas.filter((f) => f.kind === kind).sort(byName)
const usedIn = (id) => state.formulas.filter((f) => f.baseIds?.includes(id) || f.items.some((i) => i.id === id))
const contains = (formula, id) => formula.id === id || formula.items.some((i) => formulaOf(i.id) && contains(formulaOf(i.id), id))

function nameOf(id) {
  if (id === CALCITE) return 'Calcita'
  if (id === ALL_BASES) return 'todas as bases'
  return (materialOf(id) ?? formulaOf(id))?.name ?? 'Item removido'
}

function colorOf(id) {
  if (id === CALCITE) return CALCITE_COLOR
  const thing = materialOf(id) ?? formulaOf(id)
  if (thing?.kind === 'COMPONENT') return colorOf(thing.items[0]?.id)
  return thing?.color ?? NEUTRAL
}

const swatch = (color) => `<i style="--c:${esc(color)}"></i>`
const amountText = (value) => String(value).replace('.', ',')
const plainMass = (amount, unit) => `${formatNumber(amount, UNIT_DECIMALS[unit])} ${UNIT_LABEL[unit]}`

function tintsOf(formula) {
  if (formula.kind === 'COLOR') return swatch(formula.color)
  return [...new Set(formula.items.map((i) => i.id))].map((id) => swatch(colorOf(id))).join('')
}

function madeOf(formula) {
  const names = [...(formula.baseIds ?? []), ...formula.items.map((i) => i.id)].map(nameOf)
  return [...new Set(names)].join(', ')
}

function switchFrame(key, label, current, count, buttons) {
  return `<div class="switch" role="group" aria-label="${label}" data-switch="${key}" data-at="${current}" style="--count:${count};--at:${current}"><span class="thumb"></span>${buttons}</div>`
}

function switcher(label, options) {
  const current = options.findIndex(([, , on]) => on)
  return switchFrame(options[0][0], label, current, options.length,
    options.map(([href, text, on]) => `<a id="s-${href}" href="#${href}" ${on ? 'aria-current="true"' : ''}>${text}</a>`).join(''))
}

const SLIDE = { duration: 320, easing: 'cubic-bezier(0.25, 1, 0.5, 1)' }
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

function readSwitch(root) {
  const box = root.querySelector('.switch')
  return box && { key: box.dataset.switch, at: Number(box.dataset.at), left: box.querySelector('.thumb').getBoundingClientRect().left }
}

function slideSwitch(root, before) {
  const box = root.querySelector('.switch')
  if (!before || !box || box.dataset.switch !== before.key || Number(box.dataset.at) === before.at || reducedMotion.matches) return
  const direction = Number(box.dataset.at) > before.at ? 1 : -1
  const thumb = box.querySelector('.thumb')
  const distance = before.left - thumb.getBoundingClientRect().left
  thumb.animate([{ transform: `translateX(${distance}px)` }, { transform: 'none' }], SLIDE)
  const tabs = box.querySelectorAll('a, button')
  const from = tabs[before.at]
  const to = tabs[Number(box.dataset.at)]
  const idleColor = getComputedStyle(from).color
  const activeColor = getComputedStyle(to).color
  from.animate([{ color: activeColor }, { color: idleColor }], SLIDE)
  to.animate([{ color: idleColor }, { color: activeColor }], SLIDE)
  for (let next = box.nextElementSibling; next; next = next.nextElementSibling) {
    next.animate([{ transform: `translateX(${direction * 72}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], SLIDE)
  }
}

function unitButtons(prefix, units, selected, attrs, labels = UNIT_LABEL) {
  return `<div class="units" role="group" aria-label="Unidade">${units.map((u) =>
    `<button type="button" id="${prefix}-${u}" ${attrs} data-unit="${u}" aria-pressed="${u === selected}">${labels[u]}</button>`).join('')}</div>`
}

const guideLink = () => {
  const { name, at, steps } = state.guide
  const where = at < steps.length ? `passo ${at + 1} de ${steps.length}` : 'terminado'
  return `<a class="continue" href="#preparo"><span>Você está preparando <b>${esc(name)}</b>, ${where}</span><span>Continuar</span></a>`
}

const PAINTS = `<svg viewBox="74 10 152 100" aria-hidden="true">
  <circle cx="122" cy="60" r="46" fill="#2f6fd0"/><circle cx="178" cy="60" r="46" fill="#d6332a"/>
  <path d="M150 23.5a46 46 0 0 1 0 73 46 46 0 0 1 0-73z" fill="#7a35a0"/></svg>`

const LAYERS = `<svg viewBox="74 10 152 100" aria-hidden="true">
  <path d="M84 14h132v16H84z" fill="#f4f1ea"/><path d="M84 30h132v20H84z" fill="#c3271b"/><path d="M84 50h132v56H84z" fill="#2f5f8f"/></svg>`
const HOME_STEPS = ['PUT', 'DO', 'WAIT', 'CHECK']

const HOME_SAVED = 2
const HOME_PAINTS = 10

function homeView() {
  const recent = state.saved.slice(0, HOME_SAVED).map((s) => `<li><a href="#salvo-${esc(s.id)}"><span class="tints">${s.lines.map((l) => swatch(l.color)).join('')}</span><span><strong>${esc(s.name)}</strong><small>${savedDetail(s)}</small></span></a></li>`).join('')
  const paints = ofType('PIGMENT')
  return `<div class="page home">${state.guide ? guideLink() : ''}
    <a class="hero" href="#preparar"><span><strong>Preparo guiado</strong><small>Escolha a fórmula e siga um passo de cada vez.</small><b>Começar</b></span><span class="rail" aria-hidden="true">${HOME_STEPS.map((type) => `<span>${stepIcon(type)}${STEP_TYPES[type].label}</span>`).join('')}</span></a>
    <div class="cards">
      <div class="card"><h2>Últimos preparos</h2>${recent ? `<ul>${recent}</ul>` : '<p>O que você preparar aparece aqui, para repetir quando quiser.</p>'}</div>
      <a class="card" href="#materiais"><h2>Tintas da fábrica</h2><span class="paints">${paints.slice(0, HOME_PAINTS).map((m) => swatch(m.color)).join('')}</span><p>${paints.length === 1 ? '1 cadastrada' : `${paints.length} cadastradas`}</p></a>
      <a class="card create" href="#criar"><h2>Criar fórmula</h2>${PAINTS}<p>Cor ou componente</p></a>
    </div></div>`
}

let createdFrom = 'criar'

function createView() {
  const choice = (kind, title, text, drawing) => `<button type="button" data-act="new-formula" data-kind="${kind}"><strong>${title}<span>${text}</span></strong>${drawing}</button>`
  return `<div class="page create-page"><a class="back" href="#inicio">Voltar</a><h1>O que você vai criar?</h1>
    <div class="jobs">${choice('cor', 'Cor', 'Mistura de tintas', PAINTS)}${choice('componente', 'Componente', 'Base com cor, tinta e calcita', LAYERS)}</div></div>`
}

const chooseRoute = (kind) => (kind === 'COLOR' ? 'preparar-cor' : 'preparar')

function chooseView(kind) {
  const isColor = kind === 'COLOR'
  const rows = ofKind(kind)
  return `<div class="page">${state.guide ? guideLink() : ''}<a class="back" href="#inicio">Voltar</a>
    <h1>O que você vai preparar?</h1>
    ${switcher('Tipo de fórmula', [['preparar', 'Componente', !isColor], ['preparar-cor', 'Cor', isColor]])}
    ${rows.length ? `<ul class="shelf">${rows.map((f) => `<li><button type="button" data-act="use" data-id="${esc(f.id)}"><span class="tints">${tintsOf(f)}</span><span><strong>${esc(f.name)}</strong>${f.steps.length ? '' : '<span class="soft">Sem passo a passo, mostra só os pesos</span>'}</span><span class="go">Escolher</span></button></li>`).join('')}</ul>`
    : `<p class="wait">${isColor ? 'Nenhuma cor cadastrada.' : 'Nenhum componente cadastrado.'}</p><a class="btn main" href="#criar">Criar</a>`}</div>`
}

const inputKeys = (formula) => (formula.kind === 'COLOR' ? [WANTED] : formula.baseIds)
const defaultUnit = (formula) => (formula.kind === 'COLOR' ? 'G' : 'KG')
const inputOf = (formula, key) => state.calc.inputs[key] ?? { text: '', unit: defaultUnit(formula) }
const calcInputs = (formula) => inputKeys(formula).map((key) => ({ baseId: key, amount: parseAmount(inputOf(formula, key).text), unit: inputOf(formula, key).unit }))

function calcProblem(formula) {
  const { active } = state.calc
  if (!inputOf(formula, active).text) return formula.baseIds?.length > 1 ? 'Digite a quantidade. Se não vai usar, digite 0.' : 'Digite a quantidade.'
  if (active !== inputKeys(formula).at(-1)) return ''
  const total = baseTotal(calcInputs(formula))
  if (formula.kind === 'COLOR') return total > 0 ? '' : 'Digite a quantidade.'
  const problem = baseProblem(total)
  if (problem === 'TOO_HIGH') return 'É muita base. O máximo é 40 kg.'
  return problem ? 'É pouca base. O mínimo é 100 g.' : ''
}

const calcReady = (formula) => formula && inputKeys(formula).every((key) => state.calc.inputs[key]?.text) && baseTotal(calcInputs(formula)) > 0

const resultLines = (formula, inputs) => (formula.kind === 'COLOR' ? colorLines(formula, baseTotal(inputs)) : componentLines(formula, inputs))

function mixLines(formula) {
  const inputs = calcInputs(formula)
  const bases = formula.kind === 'COLOR' ? [] : inputs.map((i) => ({ materialId: i.baseId, mg: toMg(i.amount, i.unit) }))
  return [...bases, ...resultLines(formula, inputs)].filter((line) => line.mg > 0)
    .map(({ materialId, mg }) => ({ id: materialId, mg, parts: formulaOf(materialId) && linesToMake(formulaOf(materialId), mg) }))
}

function mixLine({ id, mg, parts }) {
  const mass = splitMass(mg)
  return `<li>${swatch(colorOf(id))}<div><span>${esc(nameOf(id))}</span>${parts ? `<details><summary>Como fazer</summary><ul>${parts.map((p) => `<li>${swatch(colorOf(p.materialId))}<span>${esc(nameOf(p.materialId))}</span><b>${formatMass(p.mg)}</b></li>`).join('')}</ul></details>` : ''}</div><b>${mass.value}<small>${mass.unit}</small></b></li>`
}

const mixList = (lines) => `<ul class="put">${lines.map(mixLine).join('')}</ul>`

function focusPage({ back, title, where = '', leave, body, buttons, top = false }) {
  return `<div class="focus"><div class="focus-top">${back || '<span></span>'}<p><b>${esc(title)}</b>${where}</p>${leave}</div>
    <div class="focus-body ${top ? 'top' : ''}">${body}</div><div class="focus-end">${buttons}</div></div>`
}

const LEAVE_CALC = '<a class="btn plain" href="#inicio">Sair</a>'

const exampleNotice = ({ example }) => (example ? '<p class="example">Fórmula inventada para teste. Não use para produzir.</p>' : '')

function resultView() {
  const formula = formulaOf(state.calc.formulaId)
  if (!calcReady(formula)) return weighView()
  const guided = formula.steps.length > 0
  return focusPage({
    back: '<a class="btn plain" href="#pesar">Voltar</a>', title: formula.name, leave: LEAVE_CALC,
    body: `${exampleNotice(formula)}<h1>Você vai precisar de</h1>${mixList(mixLines(formula))}`,
    buttons: `<button type="button" class="btn ${guided ? '' : 'main'}" id="save-calc" data-act="save-calc">Salvar</button>${guided ? '<button type="button" class="btn main" id="start-guide" data-act="start-guide">Me guie passo a passo</button>' : ''}`,
  })
}

function instructions(formula) {
  const list = (tag, title, rows) => (rows.length ? `<div><h2>${title}</h2><${tag} class="guide">${rows.map((row) => `<li><span>${row}</span></li>`).join('')}</${tag}></div>` : '')
  const steps = formula.steps.map((step) => {
    const { title, detail } = stepText(step, nameOf)
    return `${esc(title)}${detail ? `<small>${esc(detail)}</small>` : ''}`
  })
  const html = list('ol', 'Como se faz', steps) + list('ul', 'Observações', formula.notes.map(esc))
  return html && `<div class="how">${html}</div>`
}

const isStart = (formula, item) => formula.kind === 'COLOR' && item === formula.items[0]
const ruleIntro = (item) => `Para cada ${plainMass(parseAmount(item.refAmount), item.refUnit)} de ${esc(nameOf(item.refId))}, coloque`

function weighView() {
  const formula = formulaOf(state.calc.formulaId)
  if (!formula) return chooseView('COMPONENT')
  const isColor = formula.kind === 'COLOR'
  const key = state.calc.active
  const { text, unit } = inputOf(formula, key)
  const keys = ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', 'del']
  return focusPage({
    back: '<button type="button" class="btn plain" data-act="calc-back">Voltar</button>', title: formula.name, leave: LEAVE_CALC,
    body: `${exampleNotice(formula)}<div class="amount-page"><div><h1>${isColor ? 'Quanto você quer fazer?' : `Quanto de ${esc(nameOf(key))} você vai usar?`}</h1>
      <p class="typed ${text ? '' : 'none'}" id="typed">${esc(text) || '0'}</p>
      ${unitButtons('u', unit === 'MG' ? ['KG', 'G', 'MG'] : ['KG', 'G'], unit, 'data-act="base-unit"')}
      <p class="wrong" id="calc-error" role="alert"></p></div>
      <div class="keys">${keys.map((k) => `<button type="button" id="k-${k === ',' ? 'virgula' : k}" data-act="key" data-key="${k}">${k === 'del' ? 'Apagar' : k}</button>`).join('')}</div></div>`,
    buttons: '<button type="button" class="btn main" id="calc-next" data-act="calc-next">Continuar</button>',
  })
}

const rowActs = (what, id, name) => `<div class="row-acts">${[['edit', 'Editar'], ['delete', 'Excluir']].map(([act, label]) =>
  `<button type="button" class="btn plain" data-act="${act}-${what}" data-id="${esc(id)}" aria-label="${label} ${esc(name)}">${label}</button>`).join('')}</div>`

function formulasView(kind) {
  const isColor = kind === 'COLOR'
  const rows = ofKind(kind)
  const [route, noun] = isColor ? ['formulas-cores', 'cor'] : ['formulas', 'componente']
  return `<div class="page"><div class="head"><h1>Fórmulas</h1><button type="button" class="btn main" data-act="new-formula" data-kind="${noun}" data-from="${route}">Criar ${noun}</button></div>
    ${switcher('Tipo de fórmula', [['formulas', 'Componentes', !isColor], ['formulas-cores', 'Cores', isColor]])}
    <p class="hint">${isColor ? 'Cor é uma mistura de tintas, bases ou outras cores.' : 'Componente junta base, cores, tintas, calcita e até outro componente.'}</p>
    ${rows.length ? `<ul class="shelf">${rows.map((f) => `<li><a href="#formula-${esc(f.id)}"><span class="tints">${tintsOf(f)}</span><span><strong>${esc(f.name)}</strong><span class="soft">${esc(madeOf(f))}</span></span></a>${rowActs('formula', f.id, f.name)}</li>`).join('')}</ul>`
    : '<p class="wait">Nada cadastrado aqui ainda.</p>'}</div>`
}

function formulaView(id) {
  const f = formulaOf(id)
  if (!f) return '<div class="page"><p class="wait">Esta fórmula não existe mais.</p><a class="btn" href="#formulas">Ver fórmulas</a></div>'
  const isColor = f.kind === 'COLOR'
  return `<div class="page"><a class="back" href="#${isColor ? 'formulas-cores' : 'formulas'}">Voltar</a>
    <div class="head"><h1>${esc(f.name)}</h1><button type="button" class="btn main" data-act="use" data-id="${esc(id)}">Preparar</button></div>
    ${exampleNotice(f)}
    <ul class="lines">${f.items.map((i) => `<li>${swatch(colorOf(i.id))}<span><small>${isStart(f, i) ? 'Começa com' : ruleIntro(i)}</small>${esc(nameOf(i.id))}</span>${isStart(f, i) ? '' : `<b>${plainMass(i.amount, i.unit)}</b>`}</li>`).join('')}</ul>
    ${instructions(f)}
    <div class="acts end"><button type="button" class="btn" data-act="edit-formula" data-id="${esc(id)}">Editar</button><button type="button" class="btn plain" data-act="delete-formula" data-id="${esc(id)}">Excluir</button></div></div>`
}

const ORDINALS = ['primeiro', 'segundo', 'terceiro', 'quarto', 'quinto', 'sexto', 'sétimo', 'oitavo', 'nono', 'décimo']
const ordinal = (position) => ORDINALS[position] ?? `${position + 1}º`
const pageParts = (page) => {
  const [type, index] = page.split('-')
  return { type, index: Number(index) }
}

function openDraft(id, kind) {
  if (state.draft && state.draft.id === id && state.draft.kind === kind) return
  const f = id && formulaOf(id)
  state.draft = f
    ? { ...clone(f), page: 'review', reviewing: true, items: f.items.map((i) => ({ ...i, refAmount: amountText(i.refAmount ?? ''), amount: amountText(i.amount ?? '') })) }
    : { id: null, kind, page: 'name', reviewing: false, name: '', color: PALETTE[0], baseIds: [], items: [], steps: [], notes: [] }
}

const colorPicker = (color) => `<div class="colors">${PALETTE.map((c) => `<button type="button" data-color="${c}" style="--c:${c}" aria-label="Cor ${c}" aria-pressed="${c === color}"></button>`).join('')}</div>
  <label class="f" style="margin-top:12px">Outra cor<input type="color" class="any-color" value="${esc(color)}"></label>`

function bindColors(root, onPick) {
  const any = root.querySelector('.any-color')
  if (!any) return
  const buttons = root.querySelectorAll('[data-color]')
  const choose = (color) => {
    any.value = color
    buttons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.color === color))
    onPick(color)
  }
  buttons.forEach((b) => { b.onclick = () => choose(b.dataset.color) })
  any.oninput = () => choose(any.value)
}

const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>'
const voiceField = (id, attributes, text, rows) => `<div class="voice"><textarea id="${id}" ${attributes} rows="${rows}" spellcheck="true">${esc(text)}</textarea><button type="button" class="mic" data-act="mic" data-for="${id}" aria-pressed="false">${MIC}<span>Falar</span></button><p class="voice-status" role="status"></p></div>`

function textList(field, label, texts) {
  return texts.map((text, index) => {
    const at = `data-field="${field}" data-index="${index}"`
    return `<div class="entry"><label for="${field}-${index}">${label} ${index + 1}</label>
      ${voiceField(`${field}-${index}`, `data-text ${at}`, text, 2)}
      <div>${orderButtons(field, index)}</div></div>`
  }).join('')
}

function orderButtons(field, index) {
  const at = `data-field="${field}" data-index="${index}"`
  return `${index ? `<button type="button" class="btn plain" data-act="raise-text" ${at}>Subir</button>` : ''}<button type="button" class="btn plain" data-act="remove-text" ${at}>Tirar</button>`
}

const stepIcon = (key) => `<svg class="step-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${TYPE_ICONS[key] ?? CUSTOM_ICONS[key][1]}</svg>`

function materialsPage(d) {
  const chosen = ingredientsOf(d)
  const needsBase = d.kind === 'COMPONENT' && !d.baseIds.length
  const groups = needsBase ? ['BASE'] : GROUPS_FOR[d.kind]
  const group = groups.includes(d.group) ? d.group : groups[0]
  const rows = GROUPS[group].list().filter((thing) => !chosen.includes(thing.id) && !(d.id && thing.kind && contains(thing, d.id)))
  const position = needsBase ? 0 : chosen.length
  const creates = { PIGMENT: 'tinta', BASE: 'base' }[group]
  return `<h1>Qual é o ${ordinal(position)} material?</h1>
    ${needsBase ? '<p class="prep-note">Um componente sempre começa por uma base.</p>' : ''}
    ${chosen.length ? `<div class="chosen">${chosen.map((id) => `<span>${swatch(colorOf(id))}${esc(nameOf(id))}<button type="button" data-act="remove-material" data-id="${esc(id)}" aria-label="Tirar ${esc(nameOf(id))}">Tirar</button></span>`).join('')}</div>` : ''}
    ${groups.length > 1 ? switchFrame('materiais', 'Tipo', groups.indexOf(group), groups.length, groups.map((g) => `<button type="button" id="g-${g}" data-act="material-group" data-group="${g}" ${g === group ? 'aria-current="true"' : ''}>${GROUPS[g].label}</button>`).join('')) : ''}
    <div class="picker wide">${rows.map((t) => `<button type="button" data-act="add-material" data-id="${esc(t.id)}">${swatch(colorOf(t.id))}${esc(t.name)}</button>`).join('') || '<p class="hint">Nada para escolher aqui.</p>'}</div>
    ${creates ? `<button type="button" class="btn plain" data-act="new-draft-material" data-type="${group}">Cadastrar outra ${creates}</button>` : ''}`
}

function dependsOn(d, id, target) {
  const anchors = d.items.filter((i) => i.id === id && i.refId).map((i) => i.refId)
  return anchors.some((anchor) => anchor === target || dependsOn(d, anchor, target))
}

function anchorsFor(d, item) {
  const materials = ingredientsOf(d).filter((id) => id !== item.id && !dependsOn(d, id, item.id))
  return d.baseIds?.length > 1 ? [ALL_BASES, ...materials] : materials
}

function ratioPage(d, index) {
  const item = d.items[index]
  const at = `data-index="${index}"`
  const name = esc(nameOf(item.id))
  const quantity = (field, unitField, label) => `<input id="i${index}-${field}" data-item="${field}" data-number ${at} inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${label}" value="${esc(item[field])}">
    ${unitButtons(`i${index}-${unitField}`, ['KG', 'G', 'MG'], item[unitField], `data-act="item-unit" data-field="${unitField}" ${at}`)}`
  const anchors = anchorsFor(d, item).map((id) => `<button type="button" id="i${index}-ref-${esc(id)}" data-act="anchor" ${at} data-id="${esc(id)}" aria-pressed="${id === item.refId}">${id === ALL_BASES ? '' : swatch(colorOf(id))}<span>${esc(nameOf(id))}</span></button>`).join('')
  return `<h1>Quanto de ${name} você coloca?</h1>
    <div class="item"><div class="item-parts">
      <div class="part"><p>Para cada</p><div>${quantity('refAmount', 'refUnit', 'Para cada quanto')}</div><div class="anchor"><span>de</span><div class="chips">${anchors}</div></div></div>
      <div class="part"><p>Coloque</p><div>${quantity('amount', 'unit', `Quantidade de ${name}`)}</div><div class="anchor"><span>de</span><div class="chips"><b>${swatch(colorOf(item.id))}${name}</b></div></div></div>
    </div></div>`
}

const STEP_QUESTIONS = {
  PUT: 'O que entra agora?', DO: 'O que a pessoa faz?', WAIT: 'Esperar quanto tempo?', CHECK: 'O que a pessoa confere?', CUSTOM: 'Que passo é esse?',
}

const typeTiles = (types, act, at = '', chosen = '') => `<div class="types">${types.map((type) => `<button type="button" data-act="${act}" ${at} data-type="${type}" ${chosen ? `aria-pressed="${type === chosen}"` : ''}>${stepIcon(type)}<strong>${STEP_TYPES[type].label}</strong><small>${STEP_TYPES[type].about}</small></button>`).join('')}</div>`

function stepForm(d, index, isFix) {
  const step = isFix ? d.steps[index].fix : d.steps[index]
  const at = `data-index="${index}"${isFix ? ' data-fix' : ''}`
  const id = (field) => `p${index}${isFix ? '-fix' : ''}-${field}`
  const text = (field, label) => `<div><label class="label" for="${id(field)}">${label}</label>${voiceField(id(field), `data-step="${field}" ${at}`, step[field], 1)}</div>`
  const time = (label) => `<div class="time"><label for="${id('time')}">${label}</label><input id="${id('time')}" data-step="time" data-number ${at} inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(step.time)}">
    ${unitButtons(id('unit'), Object.keys(TIME_LABEL), step.timeUnit, `data-act="step-unit" ${at}`, TIME_LABEL)}</div>`
  const more = (fields, filledIn) => (d.more || filledIn ? fields : '<button type="button" class="btn plain more" data-act="more">Mais opções</button>')
  const detail = () => text('note', 'Detalhe')
  const chips = (rows) => `<div class="chips">${rows.join('')}</div>`
  const ingredient = (item) => {
    const other = isFix ? -1 : d.steps.findIndex((s, i) => i !== index && s.ids?.includes(item))
    return `<button type="button" id="${id(`put-${esc(item)}`)}" data-act="place" ${at} data-id="${esc(item)}" aria-pressed="${step.ids.includes(item)}">${swatch(colorOf(item))}<span>${esc(nameOf(item))}${other < 0 ? '' : `<small>está no passo ${other + 1}</small>`}</span></button>`
  }
  const action = (name) => `<button type="button" id="${id(`do-${name}`)}" data-act="step-action" ${at} data-name="${name}" aria-pressed="${step.action === name}"><span>${name}</span></button>`
  const icon = ([key, [label]]) => `<button type="button" id="${id(`icon-${key}`)}" data-act="step-icon" ${at} data-icon="${key}" aria-label="${label}" aria-pressed="${step.icon === key}">${stepIcon(key)}</button>`
  const optionalTime = 'Por quanto tempo? Pode deixar vazio'
  const body = {
    PUT: () => chips(ingredientsOf(d).map(ingredient)) + more(detail(), step.note),
    DO: () => chips(ACTION_NAMES.map(action)) + time(optionalTime) + more(detail(), step.note),
    WAIT: () => time('Tempo') + more(detail(), step.note),
    CHECK: () => text('question', 'Pergunta de sim ou não'),
    CUSTOM: () => `${text('name', 'Nome do passo')}<div><p class="label">Escolha um ícone</p><div class="icons">${Object.entries(CUSTOM_ICONS).map(icon).join('')}</div></div>${more(time(optionalTime) + detail(), step.note || step.time)}`,
  }
  return `<div class="step-body">${body[step.type]()}</div>`
}

const stepPage = (d, index) => `<h1>${STEP_QUESTIONS[d.steps[index].type]}</h1>${stepForm(d, index, false)}`

const fixAsked = ({ question }) => `<p class="prep-note">${esc(asQuestion(question))} <b>Não.</b></p>`

function fixPage(d, index) {
  const step = d.steps[index]
  return `<h1>Se a resposta for não, o que fazer?</h1>${fixAsked(step)}${typeTiles(FIX_TYPES, 'choose-fix', `data-index="${index}"`, step.fix?.type)}`
}

function fixStepPage(d, index) {
  const step = d.steps[index]
  const heading = step.fix.type === 'PUT' ? 'O que colocar mais?' : STEP_QUESTIONS[step.fix.type]
  return `<h1>${heading}</h1>${fixAsked(step)}${stepForm(d, index, true)}`
}

const LATER = 'Agora não'
const CHECK_AGAIN = 'Só conferir de novo'
const QUIET_LABELS = [LATER, CHECK_AGAIN]
const askingForSteps = (d) => !d.steps.length && !d.building

function howPage(d) {
  if (askingForSteps(d)) return '<h1>Quer montar o passo a passo do preparo?</h1><p class="prep-note">Ele guia quem for preparar, uma tela por vez. Dá para montar depois.</p>'
  const rows = d.steps.map((step, index) => {
    const { title, detail } = stepText(step, nameOf)
    return `<li>${stepIcon(iconKey(step))}<span>${index + 1}. ${esc(title)}${detail ? `<small>${esc(detail)}</small>` : ''}</span><div>${orderButtons('steps', index)}<button type="button" class="btn plain" data-act="jump" data-page="step-${index}">Mudar</button></div></li>`
  })
  return `<h1>${d.steps.length ? 'E depois?' : 'O que a pessoa faz primeiro?'}</h1>
    ${typeTiles(Object.keys(STEP_TYPES), 'add-step')}
    ${rows.length ? `<h2 class="so-far">Até agora</h2><ol class="made">${rows.join('')}</ol>` : ''}`
}

function reviewPage(d) {
  const row = (label, content, page, action = 'Mudar') => `<li><div><small>${label}</small>${content}</div><button type="button" class="btn plain" data-act="jump" data-page="${page}">${action}</button></li>`
  const ratio = (item, index) => row(`Quanto de ${esc(nameOf(item.id))}`, ratioProblem(item) ? '<b class="wrong">Falta preencher</b>' : `${ruleIntro(item)} <b>${plainMass(parseAmount(item.amount), item.unit)}</b>`, `ratio-${index}`)
  const steps = d.steps.map((step, index) => `<span>${index + 1}. ${esc(stepText(step, nameOf).title)}</span>`).join('')
  const notes = filled(d.notes)
  return `<h1>Está certo?</h1><ul class="review">
    ${row('Nome', `<b>${esc(d.name)}</b>`, 'name')}
    ${d.kind === 'COLOR' ? row('Cor final', swatch(d.color), 'tone') : ''}
    ${row('Materiais', `<b>${ingredientsOf(d).map((id) => esc(nameOf(id))).join(', ')}</b>`, 'materials')}
    ${d.items.map((item, index) => (isStart(d, item) ? '' : ratio(item, index))).join('')}
    ${row('Passo a passo', steps || 'Sem passo a passo', 'how', steps ? 'Mudar' : 'Montar')}
    ${row('Observações', notes.map((note) => `<span>${esc(note)}</span>`).join('') || 'Nenhuma', 'notes', notes.length ? 'Mudar' : 'Escrever')}</ul>`
}

function ratioProblem(item) {
  if (!item.refId) return 'Escolha o material do "Para cada".'
  if (!(parseAmount(item.refAmount) > 0)) return 'Falta a quantidade do "Para cada".'
  return parseAmount(item.amount) > 0 ? '' : `Falta a quantidade de ${nameOf(item.id)}.`
}

const sentence = (text) => text && text[0].toUpperCase() + text.slice(1)

const DRAFT_PAGES = {
  name: {
    where: () => 'Nome',
    body: (d) => `<h1><label for="d-name">Qual é o nome ${d.kind === 'COLOR' ? 'da cor' : 'do componente'}?</label></h1><input id="d-name" class="tall" data-draft="name" autocomplete="off" maxlength="80" value="${esc(d.name)}">`,
    problem: (d) => {
      if (!d.name.trim()) return 'Escreva o nome.'
      return state.formulas.some((f) => f.id !== d.id && f.kind === d.kind && sameName(f.name, d.name)) ? 'Já existe uma fórmula com esse nome.' : ''
    },
  },
  tone: { where: () => 'Cor final', body: (d) => `<h1>Qual cor fica no final?</h1><div class="tone">${colorPicker(d.color)}</div>`, problem: () => '' },
  materials: {
    where: () => 'Materiais',
    top: true,
    body: materialsPage,
    submit: (d) => (ingredientsOf(d).length > 1 ? 'Não tem mais' : ''),
    problem: (d) => {
      if (d.kind === 'COMPONENT' && !d.baseIds.length) return 'Escolha a base.'
      return ingredientsOf(d).length < 2 ? 'Escolha pelo menos mais um material.' : ''
    },
  },
  ratio: {
    where: (d, index) => {
      const pages = pagesOf(d).filter((page) => pageParts(page).type === 'ratio')
      return `Proporção ${pages.indexOf(`ratio-${index}`) + 1} de ${pages.length}`
    },
    body: ratioPage,
    problem: (d, index) => ratioProblem(d.items[index]),
  },
  how: {
    where: () => 'Passo a passo',
    top: (d) => !askingForSteps(d),
    body: howPage,
    submit: (d) => (d.steps.length ? 'Terminei' : LATER),
    extra: (d) => (askingForSteps(d) ? '<button type="button" class="btn main" data-act="build-steps">Sim</button>' : ''),
    problem: (d) => {
      const index = d.steps.findIndex(stepProblem)
      return index < 0 ? '' : `Passo ${index + 1}: ${stepProblem(d.steps[index])}`
    },
  },
  step: {
    where: (d, index) => `Passo ${index + 1}: ${STEP_TYPES[d.steps[index].type].label}`,
    body: stepPage,
    problem: (d, index) => sentence(stepProblem({ ...d.steps[index], fix: null })),
  },
  fix: {
    where: (d, index) => `Passo ${index + 1}: se não`,
    body: fixPage,
    submit: () => CHECK_AGAIN,
    problem: () => '',
  },
  fixstep: {
    where: (d, index) => `Passo ${index + 1}: se não`,
    body: fixStepPage,
    problem: (d, index) => sentence(stepProblem(d.steps[index])),
  },
  notes: {
    where: () => 'Observações',
    body: (d) => `<h1>Quer deixar alguma observação?</h1>${textList('notes', 'Observação', d.notes)}<button type="button" class="btn add" id="add-notes" data-act="add-text" data-field="notes">Adicionar observação</button>`,
    problem: () => '',
  },
  review: { where: () => 'Conferir', top: true, body: reviewPage, submit: () => 'Salvar', problem: () => '' },
}

function pagesOf(d) {
  const ratios = d.items.flatMap((item, index) => (isStart(d, item) ? [] : [`ratio-${index}`]))
  return ['name', ...(d.kind === 'COLOR' ? ['tone'] : []), 'materials', ...ratios, 'how', 'review']
}

function pageProblem(d, page) {
  const { type, index } = pageParts(page)
  return DRAFT_PAGES[type].problem(d, index)
}

const firstProblem = (d) => pagesOf(d).find((page) => pageProblem(d, page))

function editorView(id, kind) {
  if (id && !formulaOf(id)) return formulaView(id)
  openDraft(id, id ? formulaOf(id).kind : kind)
  const d = state.draft
  const { type, index } = pageParts(d.page)
  const { where, body, top, submit = () => 'Continuar', extra = () => '' } = DRAFT_PAGES[type]
  const label = submit(d, index)
  const more = extra(d)
  const isTop = typeof top === 'function' ? top(d) : top
  return `<form id="formula-form" novalidate>${focusPage({
    back: d.id && d.page === 'review' ? '' : '<button type="button" class="btn plain" data-act="page-back">Voltar</button>',
    title: d.name.trim() || (d.kind === 'COLOR' ? 'Nova cor' : 'Novo componente'),
    where: `<span>${where(d, index)}</span>`,
    leave: '<button type="button" class="btn plain" data-act="discard">Sair</button>',
    top: isTop,
    body: `${body(d, index)}<p class="wrong" id="draft-error" role="alert"></p>`,
    buttons: `${label ? `<button class="btn ${QUIET_LABELS.includes(label) ? '' : 'main'}" id="next">${label}</button>` : ''}${more}`,
  })}</form>`
}

const SECOND_TAP_MS = 400
let pageOpenedAt = -SECOND_TAP_MS

function openPage(page, change = 1) {
  pageOpenedAt = performance.now()
  const d = state.draft
  Object.assign(d, { page, more: false })
  const { type, index } = pageParts(page)
  if (type === 'ratio' && !d.items[index].refId) {
    const anchors = anchorsFor(d, d.items[index])
    if (anchors.length === 1) [d.items[index].refId] = anchors
  }
  render()
  scrollTo(0, 0)
  slidePage(change)
}

const showProblem = (problem) => { document.getElementById('draft-error').textContent = problem }

function nextPage() {
  if (voice) { stopVoice().then(nextPage); return }
  const d = state.draft
  if (d.page === 'review') { finishDraft(d); return }
  const problem = pageProblem(d, d.page)
  showProblem(problem)
  if (problem) return
  const { type, index } = pageParts(d.page)
  if (type === 'step' && d.steps[index].type === 'CHECK') { openPage(`fix-${index}`); return }
  if (type === 'fix') d.steps[index].fix = null
  d.addedStep = false
  if (['step', 'fix', 'fixstep'].includes(type)) { openPage('how'); return }
  d.building = false
  const pages = pagesOf(d)
  const next = d.reviewing || type === 'notes' ? firstProblem(d) ?? 'review' : pages[pages.indexOf(d.page) + 1]
  if (next === 'review') d.reviewing = true
  openPage(next)
}

function previousPage() {
  const d = state.draft
  const { type, index } = pageParts(d.page)
  if (type === 'fixstep') { openPage(`fix-${index}`, -1); return }
  if (type === 'fix') { openPage(`step-${index}`, -1); return }
  if (type === 'step') {
    if (d.addedStep) d.steps.splice(index, 1)
    d.addedStep = false
    openPage('how', -1)
    return
  }
  if (type === 'how' && d.building && !d.steps.length && !d.reviewing) { d.building = false; openPage('how', -1); return }
  if (d.page === 'name' && !d.reviewing) { go(createdFrom); return }
  d.building = false
  if (d.reviewing && d.page !== 'review') { openPage('review', -1); return }
  const pages = pagesOf(d)
  d.reviewing = false
  openPage(pages[pages.indexOf(d.page) - 1], -1)
}

function finishDraft(d, patient = true) {
  if (patient && polishing.size) {
    toast('Arrumando a frase…')
    const patience = new Promise((resolve) => { setTimeout(resolve, SAVE_PATIENCE_MS) })
    Promise.race([Promise.allSettled([...polishing]), patience]).then(() => { if (state.draft === d && d.page === 'review') finishDraft(d, false) })
    return
  }
  const wrong = firstProblem(d)
  if (wrong) {
    openPage(wrong, -1)
    showProblem(pageProblem(d, wrong))
    return
  }
  const missing = d.steps.length ? notPlaced(d).map(nameOf) : []
  if (!missing.length) { saveDraft(d); return }
  confirmDialog('Faltou colocar', `Nenhum passo diz quando colocar: ${missing.join(', ')}. Se salvar assim, isso aparece logo no começo do preparo.`, 'Salvar assim', () => saveDraft(d))
}

function leaveDraft() {
  const { id, name, touched } = state.draft
  const leave = () => {
    state.draft = null
    go(id ? `formula-${id}` : 'inicio')
  }
  if (touched || (!id && name.trim())) confirmDialog('Sair sem salvar?', 'O que você preencheu se perde.', 'Sair', leave)
  else leave()
}

function addMaterial(id) {
  const d = state.draft
  if (d.kind === 'COMPONENT' && !d.baseIds.length) d.baseIds.push(id)
  else d.items.push({ id, refId: null, refAmount: '', refUnit: 'G', amount: '', unit: 'G' })
  render()
  scrollTo(0, 0)
  slidePage(1)
}

function removeMaterial(id) {
  const d = state.draft
  d.baseIds = d.baseIds?.filter((base) => base !== id)
  d.items = d.items.filter((item) => item.id !== id)
  if (d.kind === 'COLOR' && d.items.length) d.items[0].refId = null
  const known = ingredientsOf(d)
  for (const item of d.items) {
    if (item.refId === ALL_BASES && d.baseIds.length === 1) [item.refId] = d.baseIds
    else if (item.refId !== ALL_BASES && item.refId && !known.includes(item.refId)) Object.assign(item, { refId: null, refAmount: '' })
  }
  dropMissing(d)
  render()
}

function chooseAnchor(index, id) {
  const { items } = state.draft
  const item = items[index]
  item.refId = id
  const similar = items.find((other) => other !== item && other.refId === id && other.refAmount)
  if (similar && !item.refAmount) Object.assign(item, { refAmount: similar.refAmount, refUnit: similar.refUnit })
  render()
}

const cleanStep = (step) => ({ ...step, note: step.note.trim(), ...(step.type === 'CUSTOM' && { name: step.name.trim() }), ...(step.type === 'CHECK' && { question: asQuestion(step.question), fix: step.fix && cleanStep(step.fix) }) })
const filled = (texts) => texts.map((t) => t.trim()).filter(Boolean)

function cleanItem(formula, item) {
  if (isStart(formula, item)) return { id: item.id, refId: null }
  const { id, refId, refUnit, unit } = item
  return { id, refId, refUnit, unit, refAmount: parseAmount(item.refAmount), amount: parseAmount(item.amount) }
}

function saveDraft(d) {
  const formula = {
    id: d.id ?? newId(), kind: d.kind, name: d.name.trim(), steps: d.steps.map(cleanStep), notes: filled(d.notes),
    items: d.items.map((item) => cleanItem(d, item)), ...(d.kind === 'COLOR' ? { color: d.color } : { baseIds: d.baseIds }),
  }
  state.formulas = [...state.formulas.filter((f) => f.id !== formula.id), formula]
  if (state.calc.formulaId === formula.id) startCalc(formula.id)
  state.draft = null
  toast(d.kind === 'COLOR' ? 'Cor salva' : 'Componente salvo')
  go(`formula-${formula.id}`)
}

function storageNotice() {
  if (inTablet) return storageWorks ? 'O que você cadastra fica guardado só neste tablet, ainda sem cópia de segurança. Não cadastre fórmulas de verdade por enquanto.' : 'O tablet não está conseguindo guardar os dados. Avise o responsável antes de continuar.'
  return storageWorks ? 'Protótipo. O que você cadastra fica só neste navegador e pode se perder. Não guarde fórmulas de verdade aqui.' : 'Este navegador não está guardando os dados. Ao fechar a página, o que você cadastrou se perde.'
}

function materialsView(type) {
  const isBase = type === 'BASE'
  return `<div class="page"><div class="head"><h1>Materiais</h1><button type="button" class="btn main" data-act="new-material" data-type="${type}">${isBase ? 'Nova base' : 'Nova tinta'}</button></div>
    ${switcher('Tipo de material', [['materiais', 'Tintas', !isBase], ['materiais-bases', 'Bases', isBase]])}
    <p class="hint">${isBase ? 'As bases que a fábrica usa.' : 'As tintas puras. Para misturar tintas, crie uma cor em Fórmulas.'} A calcita já vem no sistema.</p>
    <ul class="shelf ${isBase ? 'no-tint' : ''}">${ofType(type).map((m) => `<li><button type="button" data-act="edit-material" data-id="${esc(m.id)}">${isBase ? '' : `<span class="tints">${swatch(m.color)}</span>`}<span><strong>${esc(m.name)}</strong>${m.notes ? `<span class="soft">${esc(m.notes)}</span>` : ''}</span></button>${rowActs('material', m.id, m.name)}</li>`).join('')}</ul>
    <div class="foot"><p>${storageNotice()}</p>
    <button type="button" class="btn plain" data-act="reset">Voltar aos exemplos</button></div></div>`
}

const savedDetail = ({ what, at }) => [what, new Date(at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })].filter(Boolean).map(esc).join(' · ')

function savedView(kind) {
  const isColor = kind === 'COLOR'
  const rows = state.saved.filter((s) => s.kind === kind)
  return `<div class="page"><h1>Salvos</h1>
    ${switcher('Tipo de salvo', [['salvos', 'Componentes', !isColor], ['salvos-cores', 'Cores', isColor]])}
    ${rows.length ? `<ul class="shelf">${rows.map((s) => `<li><a href="#salvo-${esc(s.id)}"><span class="tints">${s.lines.map((l) => swatch(l.color)).join('')}</span><span><strong>${esc(s.name)}</strong><span class="soft">${savedDetail(s)}</span></span></a>${rowActs('saved', s.id, s.name)}</li>`).join('')}</ul>`
    : `<p class="wait">${isColor ? 'Nenhuma cor salva ainda.' : 'Nenhum componente salvo ainda.'}</p><a class="btn main" href="#${chooseRoute(kind)}">Preparar</a>`}</div>`
}

const savedRoute = (kind) => (kind === 'COLOR' ? 'salvos-cores' : 'salvos')

function savedItemView(id) {
  const s = state.saved.find((item) => item.id === id)
  if (!s) return savedView('COMPONENT')
  return `<div class="page"><a class="back" href="#${savedRoute(s.kind)}">Voltar</a>
    <div class="head"><h1>${esc(s.name)}</h1>${formulaOf(s.formulaId) ? `<button type="button" class="btn main" data-act="repeat" data-id="${esc(id)}">Preparar de novo</button>` : ''}</div>
    <p class="lead">${s.bases.map((b) => `${esc(b.name)}: <b>${esc(b.text)} ${UNIT_LABEL[b.unit]}</b>`).join(', ')}</p>
    <p class="soft">${savedDetail(s)}</p>
    <ul class="lines">${s.lines.map((l) => `<li>${swatch(l.color)}<span>${esc(l.name)}</span><b>${formatMass(l.mg)}</b></li>`).join('')}</ul>
    <div class="acts end">${rowActs('saved', id, s.name)}</div></div>`
}

function currentStep(guide) {
  const step = guide.steps[guide.at]
  return guide.fixing ? step.fix ?? JUST_FIX : step
}

const timerRunning = (guide) => guide.endsAt > Date.now()

function guideStage(guide, step) {
  const { title, detail } = stepText(step, nameOf)
  const next = (label, main = 'main') => `<button type="button" class="btn ${main}" id="guide-next" data-act="guide-next">${label}</button>`
  const note = detail ? `<p class="prep-note">${esc(detail)}</p>` : ''
  if (step.type === 'PUT' && guide.fixing) return { heading: 'Coloque mais um pouco', content: `${note}<ul class="lines">${step.ids.map((id) => `<li>${swatch(colorOf(id))}<span>${esc(nameOf(id))}</span></li>`).join('')}</ul>`, buttons: next('Pronto') }
  if (step.type === 'PUT') return { heading: 'Pese e coloque', content: note + mixList(guide.lines.filter((line) => step.ids.includes(line.id))), buttons: next('Pronto') }
  if (step.type === 'CHECK') {
    return { heading: title, content: '', buttons: `<button type="button" class="btn" data-act="guide-no">Não</button>${next('Sim')}` }
  }
  if (!(stepDuration(step) > 0)) return { heading: title, content: note, buttons: next('Pronto') }
  if (!guide.endsAt) return { heading: title, content: `${note}<p class="clock">${clockText(stepDuration(step))}</p>`, buttons: '<button type="button" class="btn main" data-act="guide-timer">Começar a contar</button>' }
  if (timerRunning(guide)) return { heading: title, content: `${note}<p class="clock" id="clock" role="timer">${clockText(guide.endsAt - Date.now())}</p>`, buttons: next('Pular', '') }
  return { heading: 'O tempo acabou', content: '<p class="clock over">00:00</p>', buttons: next('Pronto') }
}

function guideView() {
  const { guide } = state
  if (!guide) return chooseView('COMPONENT')
  const total = guide.steps.length
  const finished = guide.at >= total
  const step = currentStep(guide)
  const { heading, content, buttons } = finished
    ? { heading: 'Terminou!', content: '<p class="prep-note">Dê um nome para guardar as quantidades em Salvos.</p>', buttons: '<button type="button" class="btn main" data-act="guide-save">Salvar</button>' }
    : guideStage(guide, step)
  return focusPage({
    back: guide.at || guide.fixing ? '<button type="button" class="btn plain" data-act="guide-back">Voltar</button>' : '', title: guide.name,
    where: finished ? '' : `<span>Passo ${guide.at + 1} de ${total}</span>`,
    leave: '<button type="button" class="btn plain" data-act="guide-leave">Sair</button>',
    body: `<div class="prep-body ${step?.type === 'PUT' ? '' : 'center'}">${stepIcon(finished ? 'CHECK' : iconKey(step))}<h1>${esc(heading)}</h1>${content}</div>`,
    buttons,
  })
}

const VIEWS = [
  [/^(?:preparar|calcular|preparo-guiado)$/, 'inicio', () => chooseView('COMPONENT')],
  [/^(?:preparar-cor|calcular-cor|preparo-guiado-cores)$/, 'inicio', () => chooseView('COLOR')],
  [/^criar$/, 'inicio', createView],
  [/^pesar$/, 'inicio', weighView],
  [/^resultado$/, 'inicio', resultView],
  [/^preparo$/, 'inicio', guideView],
  [/^formulas$/, 'formulas', () => formulasView('COMPONENT')],
  [/^formulas-cores$/, 'formulas', () => formulasView('COLOR')],
  [/^formula-(\w+)$/, 'formulas', formulaView],
  [/^nova-componente$/, 'formulas', () => editorView(null, 'COMPONENT')],
  [/^nova-cor$/, 'formulas', () => editorView(null, 'COLOR')],
  [/^editar-(\w+)$/, 'formulas', (id) => editorView(id)],
  [/^materiais$/, 'materiais', () => materialsView('PIGMENT')],
  [/^materiais-bases$/, 'materiais', () => materialsView('BASE')],
  [/^salvos$/, 'salvos', () => savedView('COMPONENT')],
  [/^salvos-cores$/, 'salvos', () => savedView('COLOR')],
  [/^salvo-(\w+)$/, 'salvos', savedItemView],
  [/^/, 'inicio', homeView],
]

function render() {
  const route = location.hash.slice(1)
  const [pattern, tab, view] = VIEWS.find(([p]) => p.test(route))
  const focused = main.contains(document.activeElement) ? document.activeElement.id : ''
  const before = readSwitch(main)
  main.innerHTML = view(route.match(pattern)[1])
  slideSwitch(main, before)
  bindColors(main, (color) => { state.draft.color = color; persist() })
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true })
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${tab}`) link.setAttribute('aria-current', 'page')
    else link.removeAttribute('aria-current')
  }
  if (voice && !fieldOf(voice.spot)) stopVoice()
  markMic()
  persist()
}

let ask = null
let dictation = null
let voice = null
let lastPolish = null
const polishing = new Set()
const settledTexts = new Set()
const SAVE_PATIENCE_MS = 8000
const NO_MORE_ASKING = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed']
const NO_MORE_SPEAKING = ['not_granted', 'unavailable']

function textSpot({ dataset }) {
  return dataset.step ? { holder: editedStep(dataset), key: dataset.step } : { holder: state.draft[dataset.field], key: Number(dataset.index) }
}

function fieldOf(spot) {
  if (!state.draft) return undefined
  return [...main.querySelectorAll('.voice textarea')].find((field) => {
    const { holder, key } = textSpot(field)
    return holder === spot.holder && key === spot.key
  })
}

function showText({ holder, key }, text) {
  holder[key] = text
  const field = fieldOf({ holder, key })
  if (field) field.value = text
  else if (['how', 'review'].includes(state.draft?.page) && document.getElementById('formula-form')) render()
  persist()
}

function showVoiceStatus(spot, message, canUndo = false) {
  const status = fieldOf(spot)?.parentElement.querySelector('.voice-status')
  if (status) status.innerHTML = `${esc(message)}${canUndo ? ' <button type="button" class="btn plain" data-act="undo-polish">Voltar ao que era</button>' : ''}`
}

function markMic() {
  const active = voice && fieldOf(voice.spot)
  for (const mic of main.querySelectorAll('.mic')) {
    const listening = mic.dataset.for === active?.id
    mic.setAttribute('aria-pressed', listening)
    mic.querySelector('span').textContent = listening ? 'Parar' : 'Falar'
  }
}

const TEXT_SHAPES = { question: asQuestion, name: (text) => text.replace(/\.$/, '') }

async function polish(spot) {
  const { holder, key } = spot
  const before = holder[key].trim()
  if (!ask || before.length < 4 || settledTexts.has(before)) return
  showVoiceStatus(spot, 'Arrumando a frase…')
  try {
    const answer = await ask.json(polishPrompt(before, key, [...state.materials.map((m) => m.name), 'Calcita']), { modelTier: 'quick' })
    if (holder[key]?.trim() !== before) return
    const text = String(answer?.texto ?? '').trim()
    const after = TEXT_SHAPES[key]?.(text) ?? text
    if (!keepsFacts(before, after)) {
      settledTexts.add(before)
      showVoiceStatus(spot, 'Não mudei nada. Confira se está certo.')
      return
    }
    settledTexts.add(after)
    if (after === before) { showVoiceStatus(spot, ''); return }
    lastPolish = { spot, before }
    showText(spot, after)
    showVoiceStatus(spot, 'Frase arrumada.', true)
  } catch ({ code }) {
    if (NO_MORE_ASKING.includes(code)) ask = null
    showVoiceStatus(spot, 'Não deu para arrumar a frase agora. Pode seguir assim.')
  }
}

function startPolish(spot) {
  const job = polish(spot).finally(() => polishing.delete(job))
  polishing.add(job)
}

function hear(text, isSettled) {
  if (!voice) return
  const heard = joinSpeech(voice.text, text)
  if (isSettled) voice.text = heard
  showText(voice.spot, heard)
}

function endVoice() {
  if (!voice) return
  const { spot, text, original } = voice
  voice = null
  showText(spot, text)
  showVoiceStatus(spot, '')
  markMic()
  if (text !== original) startPolish(spot)
}

async function stopVoice() {
  await dictation.stop().catch(() => {})
  endVoice()
}

function toggleMic({ for: id }) {
  if (voice) { stopVoice(); return }
  const field = document.getElementById(id)
  const spot = textSpot(field)
  voice = { spot, text: field.value, original: field.value }
  markMic()
  showVoiceStatus(spot, 'Pode falar. Toque em Parar quando terminar.')
  dictation.start({ language: 'pt-BR' }).catch(({ code }) => {
    endVoice()
    if (NO_MORE_SPEAKING.includes(code)) {
      document.body.classList.remove('can-speak')
      showVoiceStatus(spot, 'O microfone não está liberado aqui. Dá para digitar.')
    } else if (!['stopped', 'dismissed'].includes(code)) showVoiceStatus(spot, 'Não consegui ouvir. Toque em Falar de novo.')
  })
}

async function connectAssistant() {
  if (!window.claude?.use) return
  window.claude.use('sample').then((sample) => { ask = sample })
  dictation = await window.claude.use('dictation')
  if (!dictation) return
  dictation.onPartial(({ text }) => hear(text, false))
  dictation.onFinal(({ text }) => hear(text, true))
  dictation.onState(({ state: phase }) => { if (phase === 'idle') endVoice() })
  document.body.classList.add('can-speak')
}

function go(route) {
  if (location.hash === `#${route}`) render()
  else location.hash = route
}

function startCalc(formulaId, inputs = {}) {
  const formula = formulaOf(formulaId)
  state.calc = { formulaId, inputs, active: formula ? inputKeys(formula)[0] : null }
}

function setInput(key, change) {
  const { calc } = state
  calc.inputs[key] = { ...inputOf(formulaOf(calc.formulaId), key), ...change }
  calc.active = key
  render()
}

function pressKey(key) {
  const { active, formulaId } = state.calc
  const { text } = inputOf(formulaOf(formulaId), active)
  let next = text === '0' ? key : text + key
  if (key === 'del') next = text.slice(0, -1)
  if (key === ',') next = text.includes(',') ? text : `${text || '0'},`
  if (/^\d{0,8}(,\d{0,3})?$/.test(next)) setInput(active, { text: next })
}

function beginGuide() {
  const formula = formulaOf(state.calc.formulaId)
  const lines = mixLines(formula)
  state.guide = {
    name: formula.name, lines, at: -1, record: calcRecord(formula),
    steps: guideSteps(formula, new Map(lines.map((line) => [line.id, line.mg]))),
  }
  moveGuide(1)
}

function startGuide() {
  if (!state.guide) { beginGuide(); return }
  confirmDialog('Já tem um preparo aberto', `Você está preparando ${state.guide.name}. Se começar outro, esse se perde.`, 'Começar outro', beginGuide)
}

function startTimer(guide) {
  guide.endsAt = Date.now() + stepDuration(currentStep(guide))
  guide.rang = false
}

function slidePage(change) {
  if (reducedMotion.matches) return
  const page = main.querySelector('.focus-body') ?? main.firstElementChild
  page.animate([{ transform: `translateX(${change * 72}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], SLIDE)
}

function moveGuide(change) {
  const { guide } = state
  if (guide.fixing) guide.fixing = false
  else guide.at += change
  showStep(change)
}

function showStep(change) {
  const { guide } = state
  guide.endsAt = null
  if (change > 0 && currentStep(guide)?.type === 'WAIT') startTimer(guide)
  go('preparo')
  scrollTo(0, 0)
  slidePage(change)
}

function leaveStep(change) {
  if (!timerRunning(state.guide)) { moveGuide(change); return }
  confirmDialog('O tempo ainda não acabou', 'Se sair deste passo, a contagem para.', change > 0 ? 'Pular mesmo assim' : 'Voltar mesmo assim', () => moveGuide(change))
}

function endGuide() {
  state.guide = null
  state.calc = emptyCalc()
  if (dialog.open) dialog.close()
  go('inicio')
}

function leaveGuideDialog() {
  openDialog(`<h2 style="margin-bottom:22px">Vai continuar depois?</h2>
    <div class="form-end"><button type="button" class="btn" data-act="guide-end">Não, desistir</button><button type="button" class="btn main" data-act="guide-later">Sim</button></div>`)
}

let sound
function ring() {
  navigator.vibrate?.([400, 200, 400])
  if (!sound) return
  for (const delay of [0, 0.5, 1]) {
    const tone = sound.createOscillator()
    const volume = sound.createGain()
    tone.frequency.value = 880
    volume.gain.value = 0.3
    tone.connect(volume).connect(sound.destination)
    tone.start(sound.currentTime + delay)
    tone.stop(sound.currentTime + delay + 0.3)
  }
}

function tick() {
  const { guide } = state
  if (!guide?.endsAt || guide.rang) return
  if (timerRunning(guide)) {
    const clock = document.getElementById('clock')
    if (clock) clock.textContent = clockText(guide.endsAt - Date.now())
    return
  }
  guide.rang = true
  ring()
  if (location.hash === '#preparo') {
    if (dialog.open) dialog.close()
    render()
  } else {
    toast(`${guide.name}: o tempo acabou`)
    persist()
  }
}

function openDialog(html) {
  const before = dialog.open ? readSwitch(dialog) : null
  dialog.innerHTML = html
  if (!dialog.open) dialog.showModal()
  slideSwitch(dialog, before)
}

function confirmDialog(title, text, label, onYes) {
  openDialog(`<form method="dialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="form-end"><button class="btn">Cancelar</button><button type="button" class="btn main" id="yes">${esc(label)}</button></div></form>`)
  document.getElementById('yes').onclick = () => { dialog.close(); onYes() }
}

function calcRecord(formula) {
  const inputs = calcInputs(formula)
  return {
    what: `${formula.name}, ${formatMass(baseTotal(inputs))}`, kind: formula.kind, formulaId: formula.id,
    bases: inputKeys(formula).map((key) => ({ id: key, name: key === WANTED ? 'Quantidade' : nameOf(key), ...state.calc.inputs[key] })),
    lines: resultLines(formula, inputs).map((l) => ({ ...l, name: nameOf(l.materialId), color: colorOf(l.materialId) })),
  }
}

function saveDialog(record, onSaved) {
  openDialog(`<form id="save-form"><h2>${record.id ? 'Mudar o nome' : 'Que nome você quer dar?'}</h2><p>${esc(record.what ?? record.name)}</p>
    <label class="f">Nome<input id="save-name" autocomplete="off" maxlength="60" value="${esc(record.id ? record.name : '')}"></label>
    <p class="wrong" id="save-error" role="alert"></p>
    <div class="form-end"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn main">Salvar</button></div></form>`)
  document.getElementById('save-form').onsubmit = (event) => {
    event.preventDefault()
    const name = document.getElementById('save-name').value.trim()
    const error = document.getElementById('save-error')
    if (!name) { error.textContent = 'Escreva um nome para salvar.'; return }
    if (state.saved.some((item) => item.id !== record.id && sameName(item.name, name))) { error.textContent = 'Já existe um salvo com esse nome. Escolha outro.'; return }
    const what = record.what ?? record.name
    if (record.id) state.saved = state.saved.map((item) => (item.id === record.id ? { ...record, what, name } : item))
    else state.saved.unshift({ ...record, what, name, id: newId(), at: Date.now() })
    dialog.close()
    toast('Salvo')
    onSaved()
  }
}

function saveCalc() {
  const record = calcRecord(formulaOf(state.calc.formulaId))
  saveDialog(record, () => {
    state.calc = emptyCalc()
    go(savedRoute(record.kind))
  })
}

function moveCalc(change) {
  const formula = formulaOf(state.calc.formulaId)
  if (change > 0) {
    const problem = calcProblem(formula)
    document.getElementById('calc-error').textContent = problem
    if (problem) return
  }
  const keys = inputKeys(formula)
  const next = keys[keys.indexOf(state.calc.active) + change]
  if (next) {
    state.calc.active = next
    render()
  } else if (change < 0) go(chooseRoute(formula.kind))
  else go('resultado')
}

function materialDialog(type, id, onSaved = render) {
  const current = id && materialOf(id)
  const noun = type === 'BASE' ? 'base' : 'tinta'
  let color = current?.color ?? PALETTE[0]
  openDialog(`<form id="material-form"><h2>${current ? 'Editar' : 'Nova'} ${noun}</h2>
    <label class="f">Nome<input id="m-name" autocomplete="off" maxlength="60" value="${esc(current?.name)}"></label>
    ${type === 'PIGMENT' ? `<div>${colorPicker(color)}</div>` : ''}
    <label class="f">Observação, se tiver<input id="m-notes" autocomplete="off" maxlength="160" value="${esc(current?.notes)}"></label>
    <p class="wrong" id="m-error" role="alert"></p>
    <div class="form-end"><button type="button" class="btn" data-act="close">Cancelar</button><button class="btn main">Salvar</button></div></form>`)
  const error = document.getElementById('m-error')
  bindColors(dialog, (picked) => { color = picked })
  document.getElementById('material-form').onsubmit = (event) => {
    event.preventDefault()
    const name = document.getElementById('m-name').value.trim()
    if (!name) { error.textContent = 'Escreva o nome.'; return }
    if (state.materials.some((m) => m.id !== id && m.type === type && sameName(m.name, name))) { error.textContent = `Já existe uma ${noun} com esse nome.`; return }
    const material = { id: id ?? newId(), type, name, notes: document.getElementById('m-notes').value.trim() }
    if (type === 'PIGMENT') material.color = color
    state.materials = [...state.materials.filter((m) => m.id !== id), material]
    dialog.close()
    toast(type === 'BASE' ? 'Base salva' : 'Tinta salva')
    onSaved(material.id)
  }
}

function confirmDelete(id, title, text, onYes) {
  const uses = usedIn(id)
  if (uses.length) {
    openDialog(`<h2>Não dá para excluir</h2><p>Está sendo usado em: ${esc(uses.map((f) => f.name).join(', '))}. Tire de lá primeiro.</p><div class="form-end"><button type="button" class="btn main" data-act="close">Entendi</button></div>`)
    return
  }
  confirmDialog(title, text, 'Excluir', onYes)
}

function deleteMaterial(id) {
  confirmDelete(id, `Excluir ${nameOf(id)}?`, 'Sai da lista de materiais. Não dá para desfazer.', () => {
    state.materials = state.materials.filter((m) => m.id !== id)
    toast('Excluído')
    render()
  })
}

function deleteFormula(id) {
  confirmDelete(id, `Excluir ${nameOf(id)}?`, 'Os cálculos já salvos continuam em Salvos. Não dá para desfazer.', () => {
    const { kind } = formulaOf(id)
    state.formulas = state.formulas.filter((f) => f.id !== id)
    if (state.calc.formulaId === id) state.calc = emptyCalc()
    if (state.draft?.id === id) state.draft = null
    go(kind === 'COLOR' ? 'formulas-cores' : 'formulas')
  })
}

function editedStep({ index, fix }) {
  const step = state.draft.steps[index]
  return fix === undefined ? step : step.fix
}

const ACTIONS = {
  close: () => dialog.close(),
  use: ({ id }) => { startCalc(id); go('pesar') },
  key: ({ key }) => pressKey(key),
  'base-unit': ({ unit }) => setInput(state.calc.active, { unit }),
  'calc-next': () => moveCalc(1),
  'calc-back': () => moveCalc(-1),
  'save-calc': saveCalc,
  'new-formula': ({ kind, from = 'criar' }) => { createdFrom = from; state.draft = null; go(`nova-${kind}`) },
  'edit-formula': ({ id }) => { state.draft = null; go(`editar-${id}`) },
  'page-back': previousPage,
  jump: ({ page }) => { state.draft.touched = true; if (page === 'how') state.draft.building = true; openPage(page) },
  more: () => { state.draft.more = true; render() },
  'material-group': ({ group }) => { state.draft.group = group; render() },
  'add-material': ({ id }) => addMaterial(id),
  'remove-material': ({ id }) => removeMaterial(id),
  'new-draft-material': ({ type }) => materialDialog(type, null, addMaterial),
  anchor: ({ index, id }) => chooseAnchor(Number(index), id),
  'build-steps': () => { state.draft.building = true; openPage('how') },
  'item-unit': ({ index, field, unit }) => { state.draft.items[index][field] = unit; render() },
  'add-text': ({ field }) => {
    const texts = state.draft[field]
    texts.push('')
    render()
    document.getElementById(`${field}-${texts.length - 1}`).focus()
  },
  'remove-text': ({ field, index }) => { state.draft[field].splice(Number(index), 1); render() },
  'raise-text': ({ field, index }) => {
    const [text] = state.draft[field].splice(Number(index), 1)
    state.draft[field].splice(Number(index) - 1, 0, text)
    render()
  },
  'add-step': ({ type }) => {
    const { steps } = state.draft
    steps.push(newStep(type))
    state.draft.addedStep = true
    openPage(`step-${steps.length - 1}`)
  },
  'choose-fix': ({ index, type }) => {
    const step = state.draft.steps[index]
    if (step.fix?.type !== type) step.fix = newStep(type)
    openPage(`fixstep-${index}`)
  },
  place: ({ index, id, fix }) => {
    const { steps } = state.draft
    if (fix === undefined) placeIngredient(steps, Number(index), id)
    else placeIngredient([steps[index].fix], 0, id)
    render()
  },
  'step-action': (data) => { editedStep(data).action = data.name; render() },
  'step-icon': (data) => { editedStep(data).icon = data.icon; render() },
  'step-unit': (data) => { editedStep(data).timeUnit = data.unit; render() },
  'start-guide': startGuide,
  'guide-next': () => leaveStep(1),
  'guide-back': () => leaveStep(-1),
  'guide-timer': () => { startTimer(state.guide); render() },
  'guide-no': () => { state.guide.fixing = true; showStep(1) },
  'guide-leave': leaveGuideDialog,
  'guide-later': () => go('inicio'),
  'guide-end': endGuide,
  'guide-save': () => saveDialog(state.guide.record, endGuide),
  mic: toggleMic,
  'undo-polish': () => { showText(lastPolish.spot, lastPolish.before); settledTexts.add(lastPolish.before); showVoiceStatus(lastPolish.spot, '') },
  discard: leaveDraft,
  'delete-formula': ({ id }) => deleteFormula(id),
  'delete-material': ({ id }) => deleteMaterial(id),
  'edit-saved': ({ id }) => saveDialog(state.saved.find((s) => s.id === id), render),
  'delete-saved': ({ id }) => {
    const { name, kind } = state.saved.find((s) => s.id === id)
    confirmDialog(`Excluir ${name}?`, 'Sai da lista de salvos. Não dá para desfazer.', 'Excluir', () => {
      state.saved = state.saved.filter((s) => s.id !== id)
      toast('Excluído')
      go(savedRoute(kind))
    })
  },
  repeat: ({ id }) => {
    const s = state.saved.find((item) => item.id === id)
    startCalc(s.formulaId, Object.fromEntries(s.bases.map((b) => [b.id, { text: b.text, unit: b.unit }])))
    state.calc.active = s.bases.at(-1).id
    go('resultado')
  },
  'new-material': ({ type }) => materialDialog(type),
  'edit-material': ({ id }) => materialDialog(materialOf(id).type, id),
  reset: () => confirmDialog('Voltar aos exemplos?', 'Tudo o que foi cadastrado aqui será apagado.', 'Apagar e voltar', () => { state = freshState(); render() }),
}

main.addEventListener('click', (event) => {
  if (performance.now() - pageOpenedAt >= SECOND_TAP_MS) return
  event.preventDefault()
  event.stopPropagation()
}, true)

document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-act]')
  if (target && (state.guide || target.dataset.act === 'start-guide')) sound ??= new AudioContext()
  if (target) ACTIONS[target.dataset.act](target.dataset)
})

main.addEventListener('input', ({ target }) => {
  if ('number' in target.dataset) target.value = target.value.replace(/\./g, ',').replace(/[^\d,]/g, '').replace(/,(?=.*,)/g, '')
  if (target.dataset.draft) state.draft[target.dataset.draft] = target.value
  if (target.dataset.item) state.draft.items[target.dataset.index][target.dataset.item] = target.value
  if (target.dataset.step) editedStep(target.dataset)[target.dataset.step] = target.value
  if ('text' in target.dataset) state.draft[target.dataset.field][target.dataset.index] = target.value
  persist()
})

main.addEventListener('change', ({ target }) => {
  if (target.closest('.voice') && !voice) startPolish(textSpot(target))
})

main.addEventListener('submit', (event) => { event.preventDefault(); nextPage() })

document.addEventListener('keydown', (event) => {
  const typing = /INPUT|SELECT|TEXTAREA/.test(event.target.tagName)
  if (typing || dialog.open || event.ctrlKey || event.metaKey || !document.getElementById('k-0')) return
  if (/^\d$/.test(event.key)) pressKey(event.key)
  else if (event.key === ',' || event.key === '.') pressKey(',')
  else if (event.key === 'Backspace') pressKey('del')
})

addEventListener('hashchange', () => { if (dialog.open) dialog.close(); render(); scrollTo(0, 0) })

const SWIPE_MIN_PX = 70
const SWIPE_MAX_MS = 700
let swipeStart = null

function swipeTarget(change) {
  const back = main.querySelector('.back')
  if (back) return change < 0 ? back : null
  const tabs = [...document.querySelectorAll('nav a')]
  return tabs[tabs.findIndex((tab) => tab.hasAttribute('aria-current')) + change]
}

function swipe(change) {
  const target = swipeTarget(change)
  if (!target) return
  addEventListener('hashchange', () => slidePage(change), { once: true })
  location.hash = target.hash
}

main.addEventListener('touchstart', ({ touches }) => {
  const usable = touches.length === 1 && !main.querySelector('.focus')
  swipeStart = usable ? { x: touches[0].clientX, y: touches[0].clientY, at: performance.now() } : null
}, { passive: true })

main.addEventListener('touchcancel', () => { swipeStart = null })

main.addEventListener('touchend', ({ changedTouches: [touch] }) => {
  if (!swipeStart) return
  const { x, y, at } = swipeStart
  swipeStart = null
  const across = touch.clientX - x
  const isSwipe = Math.abs(across) >= SWIPE_MIN_PX && Math.abs(across) > 2 * Math.abs(touch.clientY - y) && performance.now() - at <= SWIPE_MAX_MS
  if (isSwipe) swipe(across < 0 ? 1 : -1)
})

addEventListener('resize', () => {
  if (document.activeElement.matches('input, textarea')) document.activeElement.scrollIntoView({ block: 'center' })
})

setInterval(tick, 250)
connectAssistant()

function start(saved) {
  if (saved?.materials) state = upgradeState(saved)
  window.claude?.hot?.snapshot(() => state)
  render()
}

async function startTablet() {
  try {
    const saved = await tabletStore.load()
    const upgraded = saved && upgradeState(saved)
    tabletStore.enable()
    start(upgraded)
  } catch {
    document.body.innerHTML = '<div class="page"><h1>Não consegui abrir os dados</h1><p class="lead">Nada foi apagado. Feche o app e abra de novo. Se continuar, avise o responsável e não desinstale o app.</p></div>'
  }
}

if (inTablet) startTablet()
else if (window.claude?.hot?.ready) window.claude.hot.ready(start)
else start()
}
