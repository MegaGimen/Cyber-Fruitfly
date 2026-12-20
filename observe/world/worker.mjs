import { connectome } from './cns.mjs'
import { createPhysical } from './arena.mjs'
import { ambient } from './weather.mjs'
import { BodyLog } from './log.mjs'
let engine,
  history,
  epoch = 0,
  running = false,
  visible = true,
  brain = false,
  subject = 0,
  rate = 1,
  timer,
  lastNeural = -1
let busy = 0,
  ema = 0,
  revision = 0,
  frameStamp = 0
// A heavy physics tick usually takes longer than the requested interval.
// Queue one *task* in that case. A recursive timer chain would add the
// browser's nested timeout delay even when the requested pause is zero.
const tickQueue = new MessageChannel()
let scheduleId = 0
function cancelTick() {
  ++scheduleId
  clearTimeout(timer)
}
function scheduleTick(ms) {
  cancelTick()
  const id = scheduleId
  if (ms <= 0) tickQueue.port2.postMessage(id)
  else
    timer = setTimeout(() => {
      if (scheduleId === id) loop()
    }, ms)
}
tickQueue.port1.onmessage = ({ data }) => {
  if (data === scheduleId) loop()
}
async function resource(name) {
  const url = new URL('./' + name + '?v=0.4.0', self.location.href)
  for (let tries = 0; tries < 2; tries++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) })
      if (!response.ok) throw Error('无法读取 ' + name + ' · ' + response.status)
      return await response.arrayBuffer()
    } catch (e) {
      if (tries) throw e
    }
  }
}
async function decode(name) {
  const bytes = await resource(name),
    a = new Uint8Array(bytes, 0, 2)
  if (a[0] !== 31 || a[1] !== 139) return bytes
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
let network
async function loadGraph() {
  const data = await resource('../cns/index.json')
  const index = JSON.parse(new TextDecoder().decode(data))
  const files = [index.nodes, ...index.parts]
  const ready = new Map()
  let k = 0
  function fetchNext() {
    if (k === files.length) return
    const { file } = files[k++]
    if (!/^(?:nodes|part[0-9]{2})-[a-f0-9]{12}\.gz$/.test(file)) throw Error('图分段名称异常')
    const pending = decode('../cns/' + file)
    pending.catch(() => {})
    ready.set(file, pending)
  }
  for (let j = 0; j < 3; j++) fetchNext()
  return await connectome(
    index,
    async (name) => {
      const input = await ready.get(name)
      ready.delete(name)
      fetchNext()
      return input
    },
    (progress) => postMessage({ epoch, progress }),
  )
}
async function start() {
  const [binary, body] = await Promise.all([decode('engine.gz'), decode('body.gz')])
  const mj = await globalThis.initPhysics({ wasmBinary: new Uint8Array(binary) })
  return { mj, G: JSON.parse(new TextDecoder().decode(body)) }
}
function report(force = false, stepped = false) {
  if (!history || busy) return
  const show = brain && (force || history.tick - lastNeural >= (ema > 19 ? 1 : 4))
  if (show) lastNeural = history.tick
  const now = performance.now()
  if (running && !force && frameStamp) {
    const delta = Math.min(500, now - frameStamp)
    ema = ema ? 0.85 * ema + 0.15 * delta : delta
  }
  frameStamp = now
  const info = history.sample(subject, show, running && !force)
  postMessage({ epoch, stepped, ...info, wallMs: ema, actual: ema ? 10 / ema : 0 })
}
function failed(e) {
  running = false
  cancelTick()
  postMessage({ epoch, error: e.message || String(e) })
}
function loop() {
  if (!running || !visible || busy || !history) return
  const before = performance.now()
  try {
    history.advance()
    report()
  } catch (err) {
    failed(err)
    return
  }
  scheduleTick(10 / rate - (performance.now() - before))
}
async function reset(m) {
  const mine = ++revision
  running = false
  cancelTick()
  busy = mine
  epoch = m.epoch
  subject = 0
  lastNeural = -1
  ema = 0
  frameStamp = 0
  const prior = m.keep && history?.latest ? history.w.flies[0].brain.memory : null
  history?.w.rig.dispose()
  history = null
  try {
    engine ??= start()
    if (m.whole)
      network ??= loadGraph().catch((e) => {
        network = null
        throw e
      })
    const [plant, graph] = await Promise.all([engine, m.whole ? network : null])
    const runtime = { ...plant, graph }
    if (mine !== revision) return
    const w = createPhysical(
      runtime,
      m.reset,
      m.seed,
      {
        env: m.env,
        trace: true,
        cut: m.cut,
        initialEnergy: m.energy,
        initialWater: m.initialWater,
        tdt: m.tdt,
        portion: m.portion,
        startRoll: m.startRoll,
        grip: m.grip,
        frontAdapt: m.frontAdapt,
        habitat: m.habitat,
        prelimit: m.prelimit,
      },
      prior,
      m.swap,
    )
    history = new BodyLog(w)
    busy = 0
    report(true)
    if (running) loop()
  } catch (e) {
    if (mine === revision) {
      busy = 0
      engine = null
      failed(e)
    }
  }
}
self.onmessage = ({ data: m }) => {
  if (m.reset !== undefined) {
    reset(m)
    return
  }
  if (m.epoch !== undefined && m.epoch !== epoch) return
  if (m.run !== undefined) running = m.run
  if (m.visible !== undefined) visible = m.visible
  if (m.subject !== undefined) subject = m.subject
  if (m.brain !== undefined) brain = m.brain
  if (m.rate !== undefined) rate = m.rate
  if (busy || !history) return
  try {
    if (m.detail) {
      postMessage({ epoch, detail: history.detail(subject) })
      return
    }
    if (m.point && history.latest) history.point(m.point)
    if (typeof m.foodAway === 'boolean') history.setFoodAside(m.foodAway)
    if (m.env && history.latest) {
      history.w.rig.change(ambient(m.env))
      history.record()
    }
    if(m.shake && history.latest){
      history.w.shakeUntil=history.w.t+5
      history.record()
    }
    if (m.shadow && history.latest) {
      const a = history.w.flies[subject] || history.w.flies[0]
      history.w.loom(a.x + 2 * Math.cos(a.yaw), a.y + 2 * Math.sin(a.yaw))
      history.record()
    }
    if (m.seek !== undefined || m.step !== undefined) {
      running = false
      if (m.seek !== undefined) history.seek(m.seek)
      if (m.fine && m.step) history.fine(m.step)
      else if (m.step > 0) history.advance()
      else if (m.step < 0) history.seek(history.tick - 1)
    }
    report(true, m.step !== undefined)
    if (m.run !== undefined || m.visible !== undefined || !running || m.rate !== undefined) {
      if (running && visible) scheduleTick(0)
      else cancelTick()
    }
  } catch (e) {
    failed(e)
  }
}
