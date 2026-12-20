// Run the packaged worker itself. Only the test harness reads the numerical
// trajectories; no history or planned action is posted to the solver.
import { readFile, writeFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { runInThisContext } from 'node:vm'
import assert from 'node:assert/strict'
const read = async (f) => readFile(new URL('../' + f, import.meta.url), 'utf8')
const src = await read('docs/adult.html')
const blob = JSON.parse(src.split('<script>window.assets=')[1].split('</script>', 1)[0])
let last,
  epoch = 0
globalThis.self = globalThis
globalThis.postMessage = (q) => {
  last = q
}
globalThis.setInterval = () => {
  throw Error('cannot run on a timer in a stepwise audit')
}
globalThis.clearInterval = () => {}
runInThisContext(gunzipSync(Buffer.from(blob.worker, 'base64')).toString(), {
  filename: 'packed-flight-worker.js',
})
assert.equal(last.configurations.length, 42)
const experiments = last.flights
const names = experiments.map((q) => q.id)
assert.deepEqual(names, ['light-room', 'light-dark', 'light-dusk', 'light-signal', 'light-legacy'])
function send(q) {
  last = null
  self.onmessage({ data: { ...q, epoch } })
  assert.ok(last && !last.error, last?.error)
  return last.frame
}
const refs = {
  'light-dark': ['opponent', 'convex'],
  'light-signal': ['opponent', 'constant'],
  'light-legacy': ['development', 'legacyDark'],
  'light-room': ['impacts', 'bright'],
}
const write = process.argv.includes('--save')
const full = write || process.argv.includes('--full')
const file = 'results/night/demonstration.json'
const existing = write ? null : JSON.parse(await read(file))
const summary = []
const r = (x) => +x.toFixed(6)
for (const row of experiments) {
  const { id } = row
  const src = refs[id]
  let reference = null
  if (src) {
    const [file, mode] = src
    const data = JSON.parse(await read('results/night/' + file + '.json'))
    reference = data.rows[data.cases.findIndex((x) => x.seed === row.seed && x.mode === mode)]
    assert.ok(reference)
  }
  ++epoch
  let f = send({ reset: id, visible: true, rate: 1 })
  assert.equal(f.ms, 0)
  assert.equal(f.flies.length, 1)
  const edge = row.condition.edge,
    duration = full ? 75000 : 5500
  assert.equal(f.food.length, 0)
  const stats = {
    id,
    ticks: 0,
    starts: 0,
    repeat: 0,
    landings: 0,
    extended: 0,
    slowing: 0,
    joint: 0,
    edge: null,
    changes: [],
  }
  let next = 0,
    index = 0
  while (f.ms < duration) {
    const old = f
    f = send({ step: 1 })
    assert.equal(f.tick, old.tick + 1)
    const a = f.flies[0],
      v = a.flight,
      b = old.flies[0]
    assert.equal(f.light, edge ? +(old.ms < edge * 1000) : row.condition.light)
    assert.equal(a.sipFood + a.sipWater, 0)
    assert.equal(a.nerves.length, 20)
    for (let i = 18; i < 24; i++) assert.equal(a.pose.leg[i], Math.fround(v.extension))
    assert.ok([v.vz, v.force, v.extension, a.wingHz, f.error, ...a.nerves, ...a.body].every(Number.isFinite))
    assert.ok(f.error < 1e-5)
    if (edge && f.ms === edge * 1000) {
      stats.edge = { ms: f.ms, active: a.active, reach: r(v.extension), dark: null, firstReach: null }
    }
    if (stats.edge && f.ms > edge * 1000) {
      if (v.tm9 > 0) stats.edge.dark ??= f.ms
      if (v.extension > 0.025) stats.edge.firstReach ??= f.ms
    }
    if (a.flights > b.flights || v.contacts > b.flight.contacts) {
      stats.changes.push([f.ms, a.flights, v.contacts, v.legs, v.slowed, v.both, r(v.extension)])
    }
    const time = f.ms * 0.001
    if (time >= next - 1e-8) {
      next += 0.1
      if (reference) {
        const original = reference.history[index++]
        assert.deepEqual(
          [time, a.pose.x, a.pose.y, a.pose.z, v.vz, a.speed, +v.stance, v.force, v.extension].map(r),
          [0, 1, 2, 3, 4, 5, 6, 8, 9].map((i) => original[i]),
          id + ' time ' + time,
        )
      }
    }
    if (f.ms === 4000 || (f.tick % 801 === 0 && full)) {
      const rewind = send({ step: -1 })
      assert.deepEqual(old, rewind)
      assert.deepEqual(send({ step: 1 }), f)
    }
  }
  const a = f.flies[0],
    v = a.flight
  if (full) {
    assert.equal(f.done, true)
    assert.equal(f.ms, 75000)
    assert.ok(!f.grades)
    if (reference) {
      assert.equal(reference.history.length, index)
      assert.equal(reference.started, a.flights)
      assert.equal(reference.resolved, v.both)
    }
    Object.assign(stats, {
      ticks: f.tick,
      starts: a.flights,
      repeat: a.repeat,
      landings: v.contacts,
      extended: v.legs,
      slowing: v.slowed,
      joint: v.both,
    })
  }
  if (edge) {
    assert.equal(stats.edge.dark, 4010)
    assert.ok(stats.edge.active)
  }
  if (existing) {
    const match = existing.find((x) => x.id === id)
    if (full) assert.deepEqual(stats, match)
    else {
      assert.deepEqual(
        stats.changes,
        match.changes.filter((x) => x[0] <= f.ms),
      )
      assert.deepEqual(stats.edge, match.edge)
    }
  }
  summary.push(stats)
  console.log(id, f.ms, a.flights, v.contacts, v.both, stats.edge)
}
++epoch
const original = send({ reset: '1-01-normal' })
assert.equal(original.food.length, 3)
assert.equal(original.flies[0].flight.tm9, null)
if (write) await writeFile(new URL('../' + file, import.meta.url), JSON.stringify(summary, null, 2) + '\n')
