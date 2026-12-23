// Execute the exact compressed program shipped to Pages. The input from
// a user is the name of a release. Expected trajectories stay outside.
import { readFile } from 'node:fs/promises'
import { gunzipSync } from 'node:zlib'
import { runInThisContext } from 'node:vm'
import assert from 'node:assert/strict'
const get = (k) => readFile(new URL('../' + k, import.meta.url), 'utf8')
const json = async (f) => JSON.parse(await get(f))
const src = await get('docs/adult.html')
const container = JSON.parse(src.split('<script>window.assets=')[1].split('</script>', 1)[0])
let last,
  epoch = 0
globalThis.self = globalThis
globalThis.postMessage = (q) => {
  last = q
}
globalThis.setInterval = () => {
  throw Error('audit requires numerical step, not wall time')
}
globalThis.clearInterval = () => {}
runInThisContext(gunzipSync(Buffer.from(container.worker, 'base64')).toString())
const { spanning, configurations, flights, rooms, paired } = last
const ids = new Set([...spanning, ...configurations, ...flights, ...rooms].map((v) => v.id))
assert.equal(configurations.length, 42)
assert.equal(spanning.length, 3)
assert.equal(rooms.length, 132)
assert.equal(flights.length, 5)
assert.equal(ids.size, 182)
assert.equal(paired.length, 87)
assert.equal(paired.filter((p) => p.batch === 'second').length, 42)
assert.equal(paired.filter((p) => p.batch === 'third').length, 42)
assert.equal(paired.filter((p) => p.batch === 'probe').length, 3)
for (const item of paired) {
  assert.ok(!ids.has(item.id))
  ids.add(item.id)
}
assert.equal(ids.size, 269)
const full = process.argv.includes('--full')
const every = process.argv.includes('--all')
const send = (params) => {
  last = null
  self.onmessage({ data: { ...params, epoch } })
  assert.ok(last && !last.error, last?.error)
  return last.frame
}
function reset(item) {
  epoch++
  const initial = send({ reset: item.id })
  assert.equal(initial.ms, 0)
  assert.equal(last.id, item.id)
  assert.ok(initial.flies[0].flight.ground)
  return initial
}
const round = (x) => +x.toFixed(4)
const near = (x, y) => assert.ok(Math.abs(x - y) < 0.000051, JSON.stringify([x, y]))
const fields = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 14, 15]
function comparable(a) {
  const u = a.flight
  return [
    a.pose.x,
    a.pose.y,
    a.pose.z,
    u.vz,
    u.force,
    a.nerves[14],
    u.extension,
    a.flights,
    +u.stance,
    a.speed,
    +u.airborne,
    a.temperature,
    a.stopped,
  ]
}
let count = 0,
  steps = 0,
  forces = 0
for (const k of new Set(rooms.map((r) => r.group))) {
  const data = await json('results/night/floor1/' + k + '.json')
  const options = rooms.filter((x) => x.group === k)
  assert.equal(options.length, 12)
  for (const [i, item] of options.entries()) {
    const q = data.cases[i],
      x = data.rows[i]
    assert.equal(item.order, i)
    assert.deepEqual({ seed: item.seed, ...item.condition }, q)
    assert.equal(item.id, 'floor-' + k + (i ? '-' + (i + 1) : ''))
    count++
    if (!every && i !== (k === 'day' || k === 'noGround' ? 11 : 0)) continue
    let f = reset(item)
    const end = (full || every ? q.seconds : 5) * 1000
    let j = 0,
      maximum = 0
    while (f.ms < end) {
      const prev = f
      f = send({ step: 1 })
      const a = f.flies[0],
        v = a.flight,
        p = v.ground
      assert.equal(f.tick, prev.tick + 1)
      assert.ok(p.induced >= 0 && p.induced <= 1 && p.support >= 0 && p.maximum >= maximum)
      maximum = p.maximum
      if (k === 'noGround') {
        assert.equal(p.maximum, 0)
        assert.equal(p.support, 0)
      }
      if (p.support > 0) forces++
      if (f.ms === 4000 || f.tick % 1489 === 0) {
        assert.deepEqual(send({ step: -1 }), prev)
        assert.deepEqual(send({ step: 1 }), f)
      }
      if (x.trace[j] && Math.round(x.trace[j][0] * 1000) <= f.ms) {
        const row = x.trace[j++]
        assert.equal(f.ms, Math.round(row[0] * 1000), item.id)
        for (const [i, n] of comparable(a).entries()) near(n, row[fields[i]])
        steps++
      }
    }
    if (full || every) {
      assert.ok(f.done)
      assert.equal(j, x.trace.length)
      assert.equal(f.flies[0].flights, x.started)
      assert.equal(f.flies[0].flight.contacts, x.landed)
      assert.equal(f.flies[0].flight.both, x.resolved)
      assert.equal(f.flies[0].repeat, x.repeat)
      if (x.force?.maxExtra !== undefined) near(maximum, x.force.maxExtra)
      assert.deepEqual(send({ step: 1 }), f)
    } else assert.ok(!f.done)
    console.log(item.id, j, round(maximum))
  }
}
assert.equal(count, 132)
assert.ok(forces > 0)
const { crossing } = await json('night/freeze.json')
for (const [i, item] of spanning.entries()) {
  assert.equal(item.record, crossing[i].id)
  const cfg = crossing[i].cfg
  assert.equal(item.seed, cfg.seed)
  assert.equal(item.layout, cfg.layout)
  let f = reset(item)
  assert.equal(f.food.length, 3)
  assert.deepEqual(item.boxes, cfg.boxes)
  assert.deepEqual(item.events, cfg.events)
  const w = await import('../habitat/world.mjs')
  const { environment } = await import('../habitat/daily.mjs')
  const { install } = await import('../wake/field.mjs')
  const options = await json('wake/registration.json')
  const model = install(new w.Habitat(structuredClone(cfg)), options.parameters)
  for (let j = 0; j < (full ? 2000 : 45); j++) {
    model.stepUntil(environment(model, 3600000))
    f = send({ step: 1 })
    const m = model.flies[0],
      a = f.flies[0]
    assert.equal(f.ms, model.ms)
    assert.equal(a.pose.x, m.x)
    assert.equal(a.pose.y, m.y)
    assert.equal(a.pose.z, m.z)
    assert.equal(a.food, m.stats.foodNL)
    assert.equal(a.water, m.stats.waterNL)
    assert.equal(a.flight.ground.support, m.mech.floorField.bodyForce)
  }
}
const frozen2 = await json('results/survival2/frozen.json')
const frozen3 = await json('results/survival3/frozen.json')
const { preparation } = await import('../survival3/install.mjs')
const { halfDirect } = await import('../dimming/half.mjs')
const { install } = await import('../wake/field.mjs')
const { environment } = await import('../habitat/daily.mjs')
const { Habitat } = await import('../habitat/world.mjs')
const options = await json('wake/registration.json')
for (const item of paired) {
  const fresh = item.batch === 'second',
    third = item.batch === 'third'
  const { cfg } = (third ? frozen3.cases : fresh ? frozen2.cases : crossing).find((q) => q.id === item.record)
  assert.equal(item.id, third ? 'v3-' + item.record : fresh ? 'v2-' + item.record : 'life-half-' + cfg.layout)
  assert.equal(item.seed, cfg.seed)
  assert.deepEqual(item.boxes, cfg.boxes)
  assert.deepEqual(item.events, cfg.events)
  const z = reset(item)
  assert.equal(z.flies.length, cfg.flies.length)
  const w = third
    ? preparation(cfg)
    : halfDirect(install(new Habitat(structuredClone(cfg)), options.parameters))
  const n = full || third ? 450 : item.id === 'v2-3-01-normal' || item.id === 'v2-2-11-shared' ? 95 : 3
  for (let i = 1; i <= n; i++) {
    w.stepUntil(environment(w, 3600000))
    const frame = send({ step: 1 })
    assert.equal(frame.ms, w.ms)
    for (const [j, v] of frame.flies.entries()) {
      const a = w.flies[j]
      assert.equal(v.pose.x, a.x)
      assert.equal(v.pose.y, a.y)
      assert.equal(v.pose.z, a.z)
      assert.equal(v.flight.ground.support, a.mech.floorField.bodyForce)
      assert.equal(v.food, a.stats.foodNL)
      assert.equal(v.water, a.stats.waterNL)
    }
  }
}
console.log('Checked all', paired.length, 'half-gain releases including shared and negative controls')
console.log(
  'Checked',
  count,
  'configurations,',
  steps,
  'reference observations,',
  forces,
  'pressure steps and',
  spanning.length,
  'long starts',
)
