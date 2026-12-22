// CPU worker replay, independent of any WebGL renderer. No recorded trace
// or test stimulus is included in the worker's executable bundle.
import { strict as assert } from 'node:assert'
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { runInThisContext } from 'node:vm'
import { createHash } from 'node:crypto'
import { graph } from '../unified/native_node.mjs'
import { presets, release } from '../radial/scenes.mjs'
import { Observation } from '../radial/record.mjs'
import { LensRoom } from '../radial/active.mjs'
import { presets as historical } from '../unified/scenes.mjs'
import { signals } from '../unified/nerve_readout.mjs'
import { railPosition } from '../radial/camera.mjs'
import { diskAt } from '../radial/disk.mjs'
const root = new URL('../', import.meta.url).pathname
const collect = process.argv.includes('--collect')
const preview = process.argv.includes('--preview')
const filename = root + 'results/unified/radial/room.json'
const work = process.env.CYBER_UI_PROGRESS ?? filename + '.partial'
const hash = (x) => createHash('sha256').update(x).digest('hex')
const get = (name) => JSON.parse(readFileSync(root + 'results/unified/' + name + '.json'))
const readWorker = () => {
  const html = readFileSync(root + 'docs/' + (preview ? 'optic-preview' : 'index') + '.html', 'utf8')
  const assets = JSON.parse(html.split('<script>window.assets=')[1].split('</script>', 1)[0])
  return gunzipSync(Buffer.from(assets.worker, 'base64')).toString()
}
let js = readWorker()
const bundle = hash(js)
for (const bad of [
  'competition.json',
  'ArchivedAntennae',
  'archiveSkin',
  'archiveOdor',
  'terminal_assay',
  'contact_replica',
  'results/unified',
  'coupled_probe',
  'stance_probe',
  'fig3.bin',
  'retinogram.mjs',
  'loom_display',
  'Math.random()',
  'setTimeout(',
  'fetch(',
  'XMLHttpRequest',
  'tdtStance=true',
])
  assert.ok(!js.includes(bad), bad)
const historic = get('contact/life')
const summary = existsSync(root + 'results/unified/radial/active.json') ? get('radial/active') : []
const prior = collect
  ? process.argv.includes('--resume')
    ? JSON.parse(readFileSync(work))
    : []
  : JSON.parse(readFileSync(filename))
let result = []
function save(p) {
  writeFileSync(p + '.tmp', JSON.stringify(result) + '\n')
  renameSync(p + '.tmp', p)
}
const r = (x) => Number(x.toFixed(8)) + 0
assert.equal(presets.length, 39)
assert.equal(new Set(presets.map(([k]) => k)).size, 39)
assert.deepEqual(presets.slice(0, historical.length), historical)
for (const [key, label, cfg] of presets) {
  assert.ok(label.length > 0)
  assert.ok(
    Object.keys(cfg).every((k) =>
      ['flies', 'boxes', 'food', 'brood', 'substrates', 'initialMs', 'seed', 'rails', 'disks'].includes(k),
    ),
  )
  if (key.endsWith('Solo')) {
    const x = release(key.replace('Solo', ''))
    x.flies.pop()
    assert.deepEqual(cfg, x)
  }
  if (key === 'ballStill') {
    const x = release('ball')
    x.rails[0].vx = -0
    assert.deepEqual(cfg, x)
  }
  if (key === 'ballShield') {
    const x = release('ball')
    x.boxes = cfg.boxes
    assert.deepEqual(cfg, x)
  }
  if (key === 'loomStill') {
    const x = release('loom')
    x.disks[0].v = 0
    assert.deepEqual(cfg, x)
  }
  const separate = release(key)
  separate.flies.push({ sex: 'F' })
  assert.deepEqual(release(key), cfg)
}
const bogus = { ...release('loom'), id: 'fruit', scene: 'pool', preset: 'screen', action: 'jump' }
const alternative = new LensRoom(bogus)
const pair = new Observation('loom')
for (let i = 0; i < 150; i++) {
  alternative.step()
  pair.next()
  const [a] = alternative.flies,
    [q] = pair.frame.flies
  assert.deepEqual(
    [a.x, a.y, a.z, a.yaw, a.thorax.air.total, ...a.mech.tdt.spikes],
    [q.pose.x, q.pose.y, q.pose.z, q.pose.yaw, q.air, ...q.optic.tdt],
  )
}
const rows = presets.map(([k]) => k)
let last = null,
  epoch = 0,
  pump
globalThis.self = globalThis
globalThis.postMessage = (q) => {
  last = q
}
globalThis.setInterval = (fn) => {
  pump = fn
}
runInThisContext(js)
js = null
self.onmessage({ data: { graph } })
function send(data) {
  last = null
  self.onmessage({ data: { epoch, ...data } })
  assert.ok(last && !last.error, last?.error)
  return last.frame
}
const full = process.argv.includes('--deep')
const held = ['deposited', 'nursery', 'founders', 'founders2', 'founders3']
const probes = [
  'open',
  'openFed',
  'screen',
  'fruit',
  'pool',
  'orchard',
  'thirst',
  'hungry',
  'orchardSolo',
  'thirstSolo',
  'hungrySolo',
]
for (const [i, key] of rows.entries()) {
  const cfg = release(key)
  const stored = prior[i]
  if (collect && stored) {
    assert.equal(stored.id, key)
    assert.equal(stored.bundle, bundle)
    result.push(stored)
    continue
  }
  const model = new Observation(key)
  const stimulation = !!(cfg.rails || cfg.disks)
  const total =
    key === 'lay'
      ? 800
      : key === 'fruit'
        ? 1250
        : held.includes(key)
          ? 315
          : key === 'brood'
            ? 95
            : stimulation
              ? 170
              : 450
  epoch++
  let f = send({ reset: key })
  assert.deepEqual(f, model.frame)
  assert.equal(last.active, false)
  assert.equal(f.ms, cfg.initialMs ?? 0)
  const initial = f.flies.map((a) => hash(a.optic.pixels))
  const stats = {
    id: key,
    bundle,
    steps: 0,
    initial,
    siteFrames: 0,
    activity: 0,
    signalPeak: 0,
    frameChanges: 0,
    first: null,
    free: 0,
    spikes: 0,
    unloaded: 0,
    ingest: null,
    drop: null,
    poses: [],
  }
  const chamber = summary.find((x) => x.id === key && x.seed === 4119)
  if (!collect && probes.includes(key)) assert.ok(chamber, key)
  for (let j = 1; j <= total && !f.done; j++) {
    f = send({ step: 1 })
    model.next()
    assert.equal(f.ms, model.w.ms)
    assert.ok(f.error < 1e-5)
    assert.deepEqual(f, model.frame, key + ' at ' + j)
    assert.deepEqual(last.log, model.log)
    if (f.dt === 10 && f.live) assert.equal(f.ms - f.sensedMs, 10)
    if (cfg.rails) assert.ok(Math.abs(f.rails[0].x - railPosition(cfg.rails[0], f.sensedMs / 1000)) < 1e-8)
    if (cfg.disks)
      assert.ok(Math.abs(f.disks[0].depth - diskAt(cfg.disks[0], f.sensedMs / 1000).depth) < 1e-8)
    for (const [k, a] of f.flies.entries()) {
      const b = model.w.flies[k],
        q = a.optic
      assert.ok(a.body.every(Number.isFinite) && a.neural.every(Number.isFinite))
      if (!a.alive) continue
      assert.equal(q.pixels.length, 1771)
      assert.ok(q.local && q.lc4.every((v) => v >= 0 && v <= 1) && q.lplc.every((v) => v >= 0 && v <= 1))
      assert.ok(
        [q.force, q.impulse, ...q.gf, ...q.ttm, ...q.input, ...q.dnp02, ...q.dnp11, ...a.pose.t2].every(
          Number.isFinite,
        ),
      )
      assert.ok(a.surface.every((x) => x >= 0))
      if (q.contact && q.impulse) assert.ok(q.contact.some(Boolean))
      assert.equal(q.spikes, b.mech.tdt.spikes[0] + b.mech.tdt.spikes[1])
      if (q.impulse > 0) stats.free++
      if (k === 0) {
        if (hash(q.pixels) !== initial[0]) stats.frameChanges++
        stats.signalPeak = Math.max(stats.signalPeak, ...q.gf)
        stats.activity = Math.max(stats.activity, ...q.lc4)
        if (q.spikes > stats.spikes) {
          stats.unloaded += +(q.impulse === 0)
          stats.first ??= f.ms
          stats.spikes = q.spikes
        }
        if (a.food || a.water) stats.ingest ??= f.ms
        if (a.air) stats.drop ??= f.ms
      }
      if (a.pose.sex === 'M') {
        assert.ok(Number.isFinite(a.relay.input) && Number.isFinite(a.relay.mean))
        assert.equal(a.tc, a.neural[14 + signals.findIndex(([t]) => t === 'v2LN36')])
        if (f.flies.length > 1 && b.optics.ready) assert.ok(a.voltage && a.voltage.every(Number.isFinite))
      }
      if (a.sites.length) stats.siteFrames++
      for (const p of a.sites) {
        assert.ok(p.donor !== a.id && p.segment >= 1 && p.segment <= 5 && (p.seven > 0 || p.hd > 0))
        if (p.segment < 4) assert.ok(p.leg < 2)
      }
    }
    stats.steps = j
    if (j % 50 === 0 || j === total)
      stats.poses.push([
        f.ms,
        ...f.flies.map((a) => [
          ...[a.pose.x, a.pose.y, a.pose.z, a.pose.yaw, a.food, a.water].map(r),
          a.air,
          a.nativeSpikes.VA1v_adPN ?? 0,
          a.nativeSpikes.pC1cluster ?? 0,
          hash(a.optic.pixels),
        ]),
      ])
    if (j === 450 && chamber)
      for (const [k, a] of f.flies.entries()) {
        const v = chamber.history[0].flies[k]
        assert.deepEqual([a.pose.x, a.pose.y, a.pose.z, a.food, a.water, a.air].map(r), [
          v.x,
          v.y,
          v.z,
          v.fruit,
          v.drink,
          v.flights,
        ])
      }
  }
  const saved = last.log.slice(),
    at = last.end
  if (key === 'fruit') {
    assert.equal(last.first, 50)
    assert.equal(send({ seek: 0 }).ms, 500)
  }
  for (const pos of [Math.max(last.first, at - 7), Math.max(last.first, at - 1), at]) {
    assert.deepEqual(send({ seek: pos }), model.frames[pos % 1201])
    assert.equal(last.end, at)
    assert.deepEqual(last.log, saved)
  }
  if (key === 'deposited') {
    const birth = model.frames.find((q) => q?.live)
    assert.ok(birth)
    assert.equal(birth.ms, Math.round(historic.eggs[0].birthTime * 1000))
    assert.deepEqual(model.w.brood[0].history, historic.eggs[0].transitions)
  }
  if (['nursery', 'brood'].includes(key)) assert.ok(f.flies.length > 0)
  stats.signalPeak = r(stats.signalPeak)
  stats.activity = r(stats.activity)
  result.push(stats)
  if (collect) save(work)
  else assert.deepEqual(stats, stored, key)
  if (full)
    for (let j = total; j < 1250 && !f.done; j++) {
      f = send({ step: 1 })
      model.next()
      assert.deepEqual(f, model.frame)
    }
  console.log(
    i,
    key,
    stats.steps,
    f.flies.length,
    stats.activity,
    stats.spikes,
    stats.siteFrames,
    stats.ingest,
  )
}
assert.equal(result.length, 39)
const ref = (k) => result.find((r) => r.id === k)
assert.equal(ref('ball').initial[0], ref('ballStill').initial[0])
assert.equal(ref('loom').initial[0], ref('loomStill').initial[0])
assert.ok(ref('ball').frameChanges > 0 && ref('loom').frameChanges > 0)
assert.notDeepEqual(ref('loom').poses, ref('loomStill').poses)
assert.ok(ref('loomLeft').activity > 0)
for (const k of ['fruit', 'screen', 'pool']) assert.ok(ref(k).ingest != null)
send({ reset: 'fruit', rate: 0 })
send({ active: true })
self.onmessage({ data: { epoch, ack: last.ticket } })
pump()
assert.ok(last.end > 0)
send({ visible: false })
const n = last.end
pump()
assert.equal(last.end, n)
send({ visible: true, active: false })
if (collect) save(filename)
console.log('observation checked', bundle, rows.length)
