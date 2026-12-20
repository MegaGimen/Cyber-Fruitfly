// The moving-barrier worker stores just one experiment, up to 6.4 s.
// Frame acknowledgments limit the queue on a slow phone.
import { ScreenRecord, horizon, substeps } from './engine.mjs'
let runtime,
  record,
  epoch = 0,
  playing = false,
  active = true,
  speed = 1,
  timer = 0,
  ticket = 0,
  waiting = 0,
  credit = 0,
  stamp = 0
async function unzip(name) {
  const response = await fetch(new URL('./' + name + '?v=0.4.0', self.location.href), {
    signal: AbortSignal.timeout(60000),
  })
  if (!response.ok) throw Error('无法读取 ' + name)
  const data = await response.arrayBuffer(),
    h = new Uint8Array(data, 0, 2)
  if (h[0] !== 31 || h[1] !== 139) return data
  return await new Response(
    new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
}
async function load() {
  const [bytes, g] = await Promise.all([unzip('engine.gz'), unzip('body.gz')])
  const mj = await globalThis.initPhysics({ wasmBinary: new Uint8Array(bytes) })
  return { mj, G: JSON.parse(new TextDecoder().decode(g)), graph: null }
}
function emit() {
  if (!record) return
  waiting = playing && active ? ++ticket : 0
  postMessage({ epoch, playing, waiting, ...record.read() })
}
function stop() {
  playing = false
  clearTimeout(timer)
  waiting = 0
}
function fail(e) {
  stop()
  postMessage({ epoch, error: e.message ?? String(e) })
}
function loop() {
  if (!active || !playing || waiting || !record) return
  try {
    const t = performance.now()
    const elapsed = Math.max(0, t - stamp)
    stamp = t
    credit = Math.min(50, credit + elapsed * speed)
    let k = 0
    while (credit >= 0.5 && k < 4 && record.cursor < horizon) {
      const available = record.latest - record.cursor
      const n = available > 0 ? Math.min(available, substeps, Math.floor(2 * credit)) : substeps
      if (!available && credit < 10) break
      record.step(n)
      credit -= n * 0.5
      k++
      if (performance.now() - t > 15) break
    }
    if (record.cursor === horizon) stop()
    if (k || !playing) emit()
    else
      timer = setTimeout(
        loop,
        Math.max(1, (record.latest === record.cursor ? 10 - credit : 0.5 - credit) / speed),
      )
  } catch (e) {
    fail(e)
  }
}
self.onmessage = async ({ data: m }) => {
  try {
    if (m.reset) {
      stop()
      epoch = m.epoch
      const key = epoch
      record?.dispose()
      record = null
      if (!runtime) runtime = load()
      let rt
      try {
        rt = await runtime
      } catch (e) {
        runtime = null
        if (key === epoch) fail(e)
        return
      }
      if (key !== epoch) return
      record = new ScreenRecord(rt, m.reset)
      active = m.active
      speed = m.speed
      emit()
      return
    }
    if (m.epoch !== epoch || !record) return
    if (m.ack) {
      if (m.ack !== waiting) return
      waiting = 0
      timer = setTimeout(loop, 0)
      return
    }
    if (m.active !== undefined) {
      active = m.active
      stamp = performance.now()
      credit = waiting = 0
      clearTimeout(timer)
      if (active) emit()
      return
    }
    if (m.speed !== undefined) speed = m.speed
    if (m.seek !== undefined || m.step !== undefined) {
      stop()
      if (m.step !== undefined) record.step(m.step)
      else record.seek(m.seek)
    }
    if (m.play !== undefined) {
      stop()
      if (m.play) {
        if (record.cursor === horizon) record.seek(0)
        playing = true
        stamp = performance.now()
        credit = 0
      }
    }
    emit()
  } catch (e) {
    fail(e)
  }
}
