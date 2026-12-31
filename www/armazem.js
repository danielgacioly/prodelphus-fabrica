const LISTS = { material: 'materials', formula: 'formulas', saved: 'saved' }
const SESSION_KEYS = ['version', 'calc', 'draft', 'guide']

function changesSince(written, state) {
  const next = new Map()
  const put = []
  const add = (kind, id, mark, serialize, at = 0) => {
    const key = `${kind} ${id}`
    next.set(key, { kind, id, mark })
    if (written.get(key)?.mark !== mark) put.push({ kind, id, data: serialize(), at })
  }
  for (const key of SESSION_KEYS) {
    const data = JSON.stringify(state[key] ?? null)
    add('session', key, data, () => data)
  }
  for (const [kind, list] of Object.entries(LISTS)) {
    for (const record of state[list]) add(kind, record.id, record, () => JSON.stringify(record), record.at)
  }
  const remove = [...written].filter(([key]) => !next.has(key)).map(([, { kind, id }]) => ({ kind, id }))
  return { next, put, remove }
}

function stateFromRows(rows) {
  if (!rows.length) return null
  const state = { materials: [], formulas: [], saved: [] }
  for (const { kind, id, data } of rows) {
    const value = JSON.parse(data)
    if (kind === 'session') state[id] = value
    else state[LISTS[kind]].push(value)
  }
  return state
}

function createTabletStore(call, getState, onResult) {
  let written = new Map()
  let writing = false
  let pending = false
  let enabled = false

  async function save() {
    pending = true
    if (writing || !enabled) return
    writing = true
    try {
      while (pending) {
        pending = false
        const { next, put, remove } = changesSince(written, getState())
        if (put.length || remove.length) await call('write', { put, remove })
        written = next
      }
      onResult(true)
    } catch {
      onResult(false)
    } finally {
      writing = false
    }
  }

  return {
    async load() {
      const state = stateFromRows((await call('read', {})).rows)
      if (state) written = changesSince(written, state).next
      return state
    },
    enable: () => { enabled = true },
    save,
  }
}
