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
  const run = (expression) => new Promise((resolve, reject) => {
    const id = ++lastId
    const listen = ({ data }) => {
      const reply = JSON.parse(data)
      if (reply.id !== id) return
      socket.removeEventListener('message', listen)
      if (reply.result?.exceptionDetails) reject(new Error(JSON.stringify(reply.result.exceptionDetails)))
      else resolve(reply.result.result.value)
    }
    socket.addEventListener('message', listen)
    socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
  })
  await until('tela inicial', () => run("document.querySelector('.hero') !== null"))
  return { run, close: () => socket.close() }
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

mkdirSync('resultado', { recursive: true })
adb('shell', 'wm', 'size', '800x1340')
adb('shell', 'wm', 'density', '213')
adb('shell', 'settings', 'put', 'system', 'accelerometer_rotation', '0')
adb('shell', 'settings', 'put', 'system', 'user_rotation', '1')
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
  app.close()
  console.log('App aberto, dados mantidos ao fechar e ao atualizar, pesos certos.')
} finally {
  writeFileSync('resultado/registro.txt', adb('logcat', '-d', '-t', '2000'))
}
