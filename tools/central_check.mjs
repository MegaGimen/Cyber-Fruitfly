// Execute the shipped worker directly. The only messages carry a verified
// anatomical table, initial conditions, clock transport and readback.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { runInThisContext } from 'node:vm'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { bodyIndex, nodeMask, spec } from '../central/landmarks.mjs'
import profiles from '../results/unified/central/releases.json' with { type: 'json' }
const check = process.argv.includes('--check'),
  mini = process.argv.includes('--pilot')
const index = process.argv.includes('--index')
const path = new URL('../results/unified/central/worker.json', import.meta.url).pathname
const tmp = process.env.CYBER_SHARED_WORKER ?? path + '.partial'
const stored = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(tmp))
    : []
const sha = (x) =>
  createHash('sha256')
    .update(typeof x === 'string' ? x : JSON.stringify(x))
    .digest('hex')
const write = (dest) => {
  writeFileSync(dest + '.tmp', JSON.stringify(stored) + '\n')
  renameSync(dest + '.tmp', dest)
}
let last
function install() {
  const content = readFileSync(
    new URL('../docs/' + (index ? 'index' : 'central') + '.html', import.meta.url),
    'utf8',
  )
  const db = JSON.parse(content.split('<script>window.assets=')[1].split('</script>')[0])
  assert.ok(db.central && db.drops)
  assert.deepEqual(Object.keys(db).sort(), ['body', 'central', 'drops', 'lod', 'mesh', 'worker'])
  const js = gunzipSync(Buffer.from(db.worker, 'base64')).toString()
  const forbidden = [
    '__CF_NUMBERS_',
    'results/unified/central',
    'releases.json',
    'hypotheses.json',
    'Math.random()',
    'fetch(',
    'XMLHttpRequest',
    'location.search',
    'import(',
  ]
  for (const d of forbidden) assert.ok(!js.includes(d), d)
  for (const t of profiles) assert.ok(!js.includes(t.frames))
  globalThis.self = globalThis
  globalThis.setInterval = () => {}
  globalThis.postMessage = (q) => {
    last = q
  }
  runInThisContext(js)
  return sha(js)
}
const version = install()
globalThis.gc?.()
async function loadPages() {
  const files = new URL('../docs/cns/', import.meta.url)
  const index = JSON.parse(readFileSync(new URL('index.json', files)))
  const labels = [index.nodes, ...index.parts].map((q) => q.file)
  const cold = []
  const counter = []
  let store
  if (!process.argv.includes('--memory')) {
    const {
      mkdtempSync,
      openSync,
      readSync,
      writeSync,
      fstatSync,
      fsyncSync,
      ftruncateSync,
      closeSync,
      unlinkSync,
      rmdirSync,
    } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const tmp = mkdtempSync(join(tmpdir(), 'cf-worker-'))
    const name = join(tmp, 'pages'),
      fd = openSync(name, 'w+')
    store = {
      getSize: () => fstatSync(fd).size,
      truncate: (n) => ftruncateSync(fd, n),
      flush: () => fsyncSync(fd),
      read: (data, { at }) => readSync(fd, data, 0, data.length, at),
      write: (data, { at }) => writeSync(fd, data, 0, data.length, at),
      close: () => {},
    }
    process.once('exit', () => {
      closeSync(fd)
      unlinkSync(name)
      rmdirSync(tmp)
    })
    const api = {
      getDirectory: async () => ({
        getFileHandle: async (name, options) => {
          assert.equal(name, 'cyber-fruitfly-' + index.digest + '.bin')
          assert.equal(options.create, true)
          return { createSyncAccessHandle: async () => store }
        },
      }),
    }
    Object.defineProperty(globalThis.navigator, 'storage', { value: api, configurable: true })
  }
  const pulse = globalThis.postMessage
  await new Promise((resolve, reject) => {
    globalThis.postMessage = (message) => {
      try {
        if (message.cns === 'part') {
          assert.equal(message.path, labels[cold.length])
          assert.equal(message.length, [index.nodes, ...index.parts][cold.length].raw)
          cold.push(message.path)
          globalThis.gc?.()
          const bytes = gunzipSync(readFileSync(new URL(message.path, files)))
          const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
          self.onmessage({ data: { cns: 'bytes', id: message.id, data } })
        } else if (message.cns === 'progress') {
          counter.push(message.value)
        } else if (message.cns === 'failed') {
          reject(Error(message.error))
        } else if (message.cns === 'ready') {
          assert.equal(message.resident, !store)
          assert.deepEqual(cold, labels)
          assert.equal(message.downloaded, 16)
          assert.equal(counter.at(-1), 1)
          assert.equal(counter.length, 15)
          console.log('all parts loaded', message)
          resolve()
        } else reject(Error('unexpected worker response'))
      } catch (err) {
        reject(err)
      }
    }
    self.onmessage({ data: { cns: 'begin' } })
  })
  globalThis.postMessage = pulse
}
if (process.argv.includes('--direct')) {
  const { graph } = await import('../unified/native_node.mjs')
  self.onmessage({ data: { graph } })
} else await loadPages()
let epoch = 0
const send = (q) => {
  last = null
  self.onmessage({ data: { ...q, epoch } })
  assert.ok(last && !last.error, last?.error)
  assert.equal(last.epoch, epoch)
  return last
}
const read = (x) => x.frame.flies.map((v) => v.central.clock)
function checkPoints(view, measure = null) {
  const { spatial, frame } = view
  assert.equal(spatial.length, frame.flies.length)
  const hash = createHash('sha256')
  for (const [j, v] of frame.flies.entries()) {
    const points = spatial[j]
    const t = v.central
    if (!v.alive) {
      assert.equal(points, null)
      hash.update('none/')
      continue
    }
    assert.ok(points instanceof Uint32Array)
    assert.equal(points.length, Math.min(1024, t.active))
    const ids = new Set()
    let sum = 0,
      inputs = 0,
      outputs = 0
    for (const code of points) {
      const id = code & nodeMask,
        count = (code >>> 18) & 63
      assert.ok(id < spec.n + spec.parents.length * 2 && bodyIndex(code) < spec.n)
      assert.ok(count > 0 && count <= 5)
      assert.ok(!ids.has(id))
      ids.add(id)
      sum += count
      if (code & (1 << 24)) inputs += count
      if (code & (1 << 25)) outputs += count
    }
    if (points.length === t.active) {
      assert.deepEqual([sum, inputs, outputs], [t.fired, t.afferent, t.efferent])
    } else {
      assert.ok(sum < t.fired && inputs <= t.afferent && outputs <= t.efferent)
      if (measure) measure.sampled++
    }
    if (measure) {
      measure.peak = Math.max(measure.peak, t.active)
      measure.points += points.length
      measure.active += t.active
      measure.spikes += t.fired
    }
    hash.update(String(points.length) + '/')
    hash.update(points)
  }
  return hash.digest('hex')
}
let i = 0
for (const ref of profiles) {
  if (
    mini &&
    !['dropHalf', 'dropSip', 'orchard', 'youngF', 'court', 'brood', 'nursery', 'unfold'].includes(ref.key)
  )
    continue
  if (!check && stored[i]) {
    assert.equal(stored[i].key, ref.key)
    assert.equal(stored[i].version, version)
    ++i
    continue
  }
  ++epoch
  let view = send({ reset: ref.key })
  assert.equal(view.cursor, 0)
  assert.equal(sha(view.frame), ref.original, 'initial ' + ref.key)
  const stream = createHash('sha256')
  const history = []
  const raster = []
  const firstSpatial = checkPoints(view)
  const summary = { sampled: 0, peak: 0, points: 0, active: 0, spikes: 0 }
  for (let tick = 0; tick < ref.ticks; tick++) {
    view = send({ step: 1 })
    assert.equal(view.cursor, tick + 1)
    const s = JSON.stringify(view.frame)
    stream.update(s)
    history.push(sha(s))
    raster.push(checkPoints(view, summary))
    for (const a of view.frame.flies) {
      if (!a.central) throw Error('missing combined readout')
      assert.equal(a.pose.sex === 'M', a.central.shared)
      if (a.feedback) assert.equal(a.central.water, a.feedback.taste.water)
    }
  }
  assert.equal(sha(view.frame), ref.ending, 'end ' + ref.key)
  assert.equal(stream.digest('hex'), ref.frames, 'timeline ' + ref.key)
  assert.equal(sha(view.log), ref.events, 'log ' + ref.key)
  const clocks = read(view)
  const past = send({ seek: Math.floor(view.end / 2) })
  assert.equal(sha(past.frame), history[past.cursor - 1])
  assert.equal(checkPoints(past), raster[past.cursor - 1])
  const first = send({ seek: 0 })
  assert.equal(checkPoints(first), firstSpatial)
  assert.equal(sha(first.frame), ref.original)
  let back = first
  for (let j = 0; j < ref.ticks; j++) {
    back = send({ step: 1 })
    assert.equal(sha(back.frame), history[j])
    assert.equal(checkPoints(back), raster[j])
  }
  assert.equal(sha(back.log), ref.events)
  assert.deepEqual(read(back), clocks)
  const sample = {
    key: ref.key,
    version,
    steps: ref.ticks,
    frames: ref.frames,
    last: ref.ending,
    events: ref.events,
    clocks,
    spatial: { ...summary, hash: sha(raster) },
  }
  if (check) assert.deepEqual(sample, stored[i])
  else {
    stored.push(sample)
    if (!mini) write(tmp)
  }
  console.log(i++, ref.key, clocks, ref.frames.slice(0, 12))
  view = last = null
  globalThis.gc?.()
}
assert.equal(i, stored.length)
if (!mini) {
  assert.equal(i, 49)
  if (!check) write(path)
}
console.log('verified', version, i)
