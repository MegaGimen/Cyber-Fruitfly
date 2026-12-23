// The sealed experiment is read-only. Take a new copy of the state immediately
// before the scheduled external displacement of the sole water source.
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { environment, sample } from '../habitat/daily.mjs'
import { restoreTree } from '../observe/world/checkpoint.mjs'
import { manifest } from './trial.mjs'
import { preparation } from './install.mjs'
import { mealNL } from '../endocrine/hydration.mjs'
const H = 3600000,
  start = 9 * H,
  probe = start + 300000
const modes = ['record', 'fixed', 'identical', 'direction']
const mode = process.argv.find((k) => modes.includes(k)) ?? 'record'
const dir = new URL('../results/survival3/', import.meta.url).pathname
const id = '1-01-noFood'
const read = (k) => JSON.parse(readFileSync(dir + k + '.json'))
const base = read(id)
const seal = await manifest()
const def = seal.cases.find((k) => k.id === id)
assert.deepEqual(base.cfg, def.cfg)
const signature = createHash('sha256')
  .update(JSON.stringify([seal.revision, def]))
  .digest('hex')
assert.equal(signature, base.signature)
const short = process.argv.includes('--short')
const end = short ? probe : base.ms
assert.equal(base.final.flies[0].death, 'water')
const build = () => ({ w: preparation(def.cfg), trace: [], book: [{ events: [], exposure: [0, 0] }] })
const p = process.env.CYBER_V3_BEFORE_MOVE
const { w } = p ? restoreTree(readFileSync(p), build, signature) : build()
const a = w.flies[0]
const map = new Map(base.trace.map((v) => [Math.round(v.second * 1e3), v]))
const copy = () => JSON.parse(JSON.stringify(sample(w)))
const equal = () => assert.deepEqual(copy(), map.get(w.ms))
if (!p) {
  equal()
  while (w.ms < start) {
    w.stepUntil(environment(w, Math.min(start, H * (Math.floor(w.ms / H) + 1))))
    if (w.ms % 300000 === 0) equal()
  }
}
assert.equal(w.ms, start)
equal()
const f = w.food.find((q) => q.pure)
const event = w.cfg.events[w.nextEvent]
assert.equal(event.at * 1000, start)
assert.equal(event.index, w.food.indexOf(f))
assert.equal(event.type, 'move')
assert.deepEqual([f.x, f.y, event.x, event.y], [16, -19, -31, 18])
const pre = {
  state: copy(),
  before: [f.x, f.y],
  projected: [event.x, event.y],
  humidity: Array.from(a.stimulus.humidity),
  thermal: { ...a.thermal.fluid },
}
const motor = a.brain.environment
if (mode === 'fixed') {
  // Source is still present and keeps the original volume.
  event.x = f.x
  event.y = f.y
} else if (mode === 'identical') {
  const raw = motor.sense.bind(motor)
  motor.sense = (s, cut) => {
    const x = s.humidity
    const v = (x[0] + x[1]) / 2
    s.humidity = [v, v]
    try {
      return raw(s, cut)
    } finally {
      s.humidity = x
    }
  }
} else if (mode === 'direction') {
  w.cut.hygroOpponent = w.dark.hygroOpponent = true
}
const parts = []
let bins = 1,
  steps = 0
function pose(x, y, z) {
  return { ms: w.ms, x, y, z, norm: a.thermal.water, energy: a.e }
}
function begin() {
  return {
    from: w.ms,
    until: 0,
    dt: 0,
    asleep: 0,
    wakeBelowHalf: 0,
    reduced: 0,
    air: 0,
    bodyIn: 0,
    foot: 0,
    lip: 0,
    draw: 0,
    swallow: 0,
    distance: 1e10,
    gap: 1e10,
    upper: -1e10,
    lower: 1e10,
    RH: 0,
    excess: 0,
    maxExcess: 0,
    asym: 0,
    maxAsym: 0,
    contrast: 0,
    maxContrast: 0,
    moisture: 0,
    near: 0,
    evaporated: 0,
    extra: 0,
    spent: 0,
    flights: 0,
  }
}
let q = begin()
const traces = new Set()
while (w.ms < end && a.alive) {
  const until = environment(w, Math.min(end, H * (Math.floor(w.ms / H) + 1)))
  const str = Math.min(1.35, a.body.stroke),
    x = a.x,
    y = a.y,
    z = a.z,
    old = w.ms,
    amount = f.amount
  const v = a.thermal.fluid
  const loss = v.evaporated,
    drink = v.pure,
    cost = v.spentEnergy,
    fly = a.thorax.air.total
  const d = Math.hypot(x - f.x, y - f.y)
  const nearest = Math.hypot(Math.max(0, d - f.r), z)
  if (d < q.distance) {
    q.distance = d
    q.at = pose(x, y, z)
  }
  if (nearest < q.gap) {
    q.gap = nearest
    q.edge = pose(x, y, z)
  }
  q.upper = Math.max(q.upper, y)
  q.lower = Math.min(q.lower, y)
  const inAir = a.thorax.air.airborne
  const awake = a.sleep.wake
  const capacity = a.vital.capacity
  const dt = w.stepUntil(until)
  assert.ok(w.maxError < 1e-5)
  const s = a.stimulus
  steps++
  if (old === start)
    pre.after = {
      xy: [f.x, f.y],
      humidity: Array.from(s.humidity),
      sensed: motor.moisture.contrast,
      at: old,
      dt,
    }
  q.evaporated += v.evaporated - loss
  q.extra += (v.evaporated - loss) * (1 - 1 / (1 + 1.8 * str))
  q.spent += v.spentEnergy - cost
  q.swallow += v.pure - drink
  q.draw += (amount - f.amount) * mealNL
  q.air += dt * +inAir
  q.flights += a.thorax.air.total - fly
  q.asleep += dt * +(awake === 0)
  q.wakeBelowHalf += dt * +(awake < 0.5)
  q.reduced += dt * +(capacity < 1)
  q.dt += dt
  q.until = w.ms
  if (a.alive) {
    const h = (s.humidity[0] + s.humidity[1]) * 0.5
    const dh = Math.abs(s.humidity[0] - s.humidity[1])
    const wet = h - w.env.humidity
    q.bodyIn += dt * +(d < f.r)
    q.foot += dt * +(s.waterFoot > 0)
    q.lip += dt * +(s.waterLips[0] > 0 || s.waterLips[1] > 0)
    q.RH += dt * h
    q.asym += dt * dh
    q.excess += dt * wet
    q.contrast += dt * Math.abs(motor.moisture.contrast)
    q.maxExcess = Math.max(q.maxExcess, wet)
    q.maxAsym = Math.max(q.maxAsym, dh)
    q.maxContrast = Math.max(q.maxContrast, Math.abs(motor.moisture.contrast))
    q.near += dt * +(wet >= 1)
    q.moisture += dt
    if (mode === 'identical') assert.equal(motor.moisture.contrast, 0)
  }
  if (w.ms % 300000 === 0 || w.ms === end || !a.alive) {
    assert.equal(q.until - q.from, q.dt)
    if (mode === 'record') {
      equal()
      bins++
    }
    const r = copy().flies[0]
    Object.assign(q, { endWater: r.w, endEnergy: r.e, endThirst: r.thirst, covered: r.dist })
    parts.push(q)
    traces.add(w.ms)
    if (w.ms % H === 0 || w.ms === probe || w.ms === end || !a.alive)
      console.log(mode, w.ms / 1000, r.e, r.w, r.drank, q.distance, q.foot, q.lip)
    q = begin()
  }
}
const total = (k) => parts.reduce((acc, z) => acc + z[k], 0)
const state = copy()
const v = a.thermal.fluid
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, [x, y])
for (const [name, u] of [
  ['evaporated', 'evaporated'],
  ['spentEnergy', 'spent'],
  ['pure', 'swallow'],
])
  close(v[name] - pre.thermal[name], total(u))
assert.equal(total('dt'), w.ms - start)
assert.equal(total('flights'), a.thorax.air.total - pre.state.flies[0].motor.sustained)
assert.ok(total('extra') >= 0 && total('extra') < total('evaporated'))
if (mode === 'record') {
  const markers = base.trace.filter((v) => v.second * 1000 > start && v.second * 1000 <= end + 0.001)
  assert.equal(bins, markers.length + 1)
  assert.ok(markers.every((r) => traces.has(Math.round(1000 * r.second))))
  if (!short) {
    assert.equal(w.ms, end)
    assert.equal(a.vital.cause, 'water')
    assert.deepEqual(v, base.final.flies[0].fluid)
  }
}
const summary = { mode, id, signature, steps, start, stop: w.ms, pre, state, death: a.vital.cause, parts }
console.log(
  steps,
  parts.length,
  Math.min(...parts.map((t) => t.gap)),
  Math.max(...parts.map((t) => t.upper)),
  total('foot'),
  total('lip'),
  total('draw'),
  total('swallow'),
  total('evaporated'),
  total('extra'),
)
const name = 'deprivation-' + mode
if (short) {
  const path = dir + name + '.json'
  if (process.argv.includes('--check') || process.argv.includes('--match')) {
    const ref = read(name)
    assert.deepEqual(ref.pre, pre)
    assert.deepEqual(ref.parts[0], parts[0])
  }
} else if (process.argv.includes('--check')) assert.deepEqual(summary, read(name))
else {
  const path = dir + name + '.json'
  writeFileSync(path + '.tmp', JSON.stringify(summary) + '\n')
  renameSync(path + '.tmp', path)
}
