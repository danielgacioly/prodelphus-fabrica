import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'

const APP = 'com.prodelphus.fabrica'
const PORT = 9222
const TRIES = 60
const [apk] = process.argv.slice(2)
const adb = (...args) => execFileSync('adb', args, { maxBuffer: 64 * 1024 * 1024 })

async function until(label, check) {
  for (let i = 0; i < TRIES; i++) {
    const value = await Promise.resolve().then(check).catch(() => null)
    if (value) return value
    await wait(1000)
  }
  throw new Error(`Tempo esgotado: ${label}`)
}

async function openApp() {
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`)
  const target = await until('página do app', async () => {
    const pid = adb('shell', 'pidof', APP).toString().trim()
    adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${pid}`)
    const pages = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()
    return pages.find((page) => page.type === 'page')
  })
  const socket = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject })
  let lastId = 0
  const send = (method, params) => new Promise((resolve, reject) => {
    const id = ++lastId
    const listen = ({ data }) => {
      const reply = JSON.parse(data)
      if (reply.id !== id) return
      socket.removeEventListener('message', listen)
      if (reply.error) reject(new Error(reply.error.message))
      else resolve(reply.result)
    }
    socket.addEventListener('message', listen)
    socket.send(JSON.stringify({ id, method, params }))
  })
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (exceptionDetails) throw new Error(JSON.stringify(exceptionDetails))
    return result.value
  }
  const tap = async (selector) => {
    const point = await run(`(() => { const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 } })()`)
    await send('Input.synthesizeTapGesture', { ...point, gestureSourceType: 'touch' })
    await wait(1000)
  }
  await until('tela inicial', () => run("document.querySelector('.hero') !== null"))
  const swipe = async (distance) => {
    const middle = await run('({ x: innerWidth / 2, y: innerHeight * 0.6 })')
    await send('Input.synthesizeScrollGesture', { ...middle, xDistance: distance, yDistance: 0, speed: 1600, preventFling: true, gestureSourceType: 'touch' })
    await wait(1000)
    return run('location.hash')
  }
  return { run, tap, swipe, close: () => socket.close() }
}

async function goTo(app, route) {
  await app.run(`location.hash = '${route}'`)
  await wait(1000)
}

function photo(name) {
  writeFileSync(`resultado/${name}.png`, adb('exec-out', 'screencap', '-p'))
}

async function materials(app) {
  await goTo(app, 'materiais')
  return app.run('document.querySelector("main").innerText')
}

async function checkSwipe(app) {
  await goTo(app, 'inicio')
  const visited = []
  for (const distance of [-400, -400, -400, -400, 400, 400, 400, 400]) visited.push(await app.swipe(distance))
  assert.deepEqual(visited, ['#formulas', '#materiais', '#salvos', '#salvos', '#materiais', '#formulas', '#inicio', '#inicio'])
}

async function checkSavedNames(app) {
  const save = (name) => app.run(`(() => {
    document.getElementById('save-calc').click()
    document.getElementById('save-name').value = ${JSON.stringify(name)}
    document.getElementById('save-form').requestSubmit()
    return document.getElementById('save-error')?.textContent ?? ''
  })()`)
  await goTo(app, 'resultado')
  assert.match(await save(''), /Escreva um nome/, 'salvou sem nome')
  await save('Lote A')
  await wait(1000)
  assert.equal(await app.run("document.querySelectorAll('.shelf li').length"), 1)
  await app.run("document.querySelector('.shelf a').click()")
  await wait(1000)
  await app.run("document.querySelector('[data-act=repeat]').click()")
  await wait(1000)
  assert.match(await save(' lote a '), /Já existe/, 'aceitou nome repetido')
  await app.run("document.querySelector('dialog [data-act=close]').click()")
}

async function checkKeyboard(app) {
  await goTo(app, 'formulas')
  await app.run("document.querySelector('[data-act=new-formula]').click()")
  await wait(1000)
  const before = await app.run('innerHeight')
  await app.tap('main input')
  const after = await until('teclado na tela', async () => {
    const height = await app.run('innerHeight')
    return height < before && height
  })
  await wait(1000)
  photo('5-deitado-com-teclado')
  const hidden = await app.run(`['main h1', 'main input', '#next'].filter((selector) => {
    const box = document.querySelector(selector).getBoundingClientRect()
    return box.top < 0 || box.bottom > innerHeight
  })`)
  assert.deepEqual(hidden, [], `com o teclado a tela tem ${after} de altura e esconde: ${hidden}`)
}

mkdirSync('resultado', { recursive: true })
adb('shell', 'wm', 'size', '1340x800')
adb('shell', 'wm', 'density', '213')
adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0')
adb('shell', 'settings', 'put', 'system', 'user_rotation', '0')
adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
adb('install', apk)

try {
  let app = await openApp()
  await wait(3000)
  photo('1-inicio')
  await goTo(app, 'materiais')
  await app.run("document.querySelector('[data-act=new-material]').click()")
  await app.run("document.getElementById('m-name').value = 'Tinta de teste'; document.getElementById('material-form').requestSubmit()")
  await wait(2000)
  photo('2-materiais')
  app.close()

  adb('shell', 'am', 'force-stop', APP)
  app = await openApp()
  assert.match(await materials(app), /Tinta de teste/, 'a tinta sumiu ao fechar o app')
  app.close()

  adb('install', '-r', apk)
  app = await openApp()
  assert.match(await materials(app), /Tinta de teste/, 'a tinta sumiu ao atualizar o app')

  await goTo(app, 'preparar')
  await app.run("document.querySelector('[data-id=figado]').click()")
  await wait(1000)
  await app.run("document.getElementById('k-2').click(); document.getElementById('calc-next').click()")
  await wait(1000)
  const weights = await app.run('document.querySelector("main").innerText')
  assert.match(weights, /160\s*g/, `peso da calcita errado: ${weights}`)
  photo('3-pesos')
  await app.run("document.getElementById('start-guide').click()")
  await wait(1000)
  photo('4-preparo')
  await checkSavedNames(app)
  await checkSwipe(app)
  await checkKeyboard(app)
  app.close()
  console.log('App aberto, dados mantidos ao fechar e ao atualizar, pesos certos, tela legível com o teclado aberto, abas trocam ao deslizar.')
} finally {
  writeFileSync('resultado/registro.txt', adb('logcat', '-d', '-t', '2000'))
}
