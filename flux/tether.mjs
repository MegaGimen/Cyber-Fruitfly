// A mechanically supported fly can yaw under the ordinary flight torque.
// No signal from the scoring code reaches the animal.
import { omitDirectJanu } from './isolation.mjs'
import { preparation } from '../survival3/install.mjs'
import { integrate } from '../habitat/facility.mjs'
import { ambient, weather, thermalBody, heat } from '../observe/world/weather.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { verticalImage } from '../motor/retina.mjs'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const { abs, min, max, cos, sin, atan2, PI, exp } = Math
const trial = (j) =>
  createHash('sha256')
    .update('cyber-water-plume-v1/' + j)
    .digest()
    .readUInt32BE(0)
const rad = PI / 180,
  inch = atan2(0.13, 0.96)
const air = ambient({ humidity: 35, temperature: 25, windX: 0, windY: 0, gust: 0, gradient: 0 })
const r = (x) => +x.toFixed(9) + 0
const circular = (x) => atan2(sin(x), cos(x))
function deprivation() {
  const animal = {
    sex: 'F',
    alive: true,
    x: 0,
    y: 0,
    z: 0,
    vz: 0,
    physical: { support: 1 },
    body: { vx: 0, vy: 0, stroke: 0, frequency: 0, legWork: 0 },
  }
  const t = (animal.thermal = thermalBody(animal, air.temperature))
  hydration(t, 0.94)
  let e = 0.89
  const w = weather(air, 0)
  for (let i = 0; i < 10800; i++) {
    heat(animal, w, {}, 1)
    e -= t.metabolic / 4.1
  }
  assert.ok(e < 0.89 && e > 0.7 && t.water < 0.94 && t.water > 0.7)
  return [e, t.water]
}
const [fasted, dry] = deprivation()
export const states = {
  FH: [0.89, 0.94],
  SH: [fasted, 0.94],
  SD: [fasted, dry],
  lower: [0.49, 0.94],
  bothLow: [0.49, 0.59],
}
const treatments = ['wet', 'uniform', 'common', 'Ir68a', 'noRH', 'noContrast', 'leaf', 'ceiling']
const gradient = (theta, k) => {
  const peak = k === 'uniform' ? 35 : k === 'leaf' ? 62 : k === 'ceiling' ? 100 : 41
  const d = circular(theta - PI) / (20 * rad)
  return 35 + (peak - 35) * exp(-4 * Math.LN2 * d * d)
}
function setup(p) {
  const { seed, side, condition, task } = p
  const [energy, water] = states[condition]
  const cfg = integrate({
    seed,
    env: air,
    cut: { moist: task === 'Ir68a', hygro: task === 'noRH', hygroOpponent: task === 'noContrast' },
    food: [],
    boxes: [],
    flies: [{ x: 0, y: 0, yaw: (side * PI) / 2, energy, water, sex: 'F' }],
  })
  const w = preparation(cfg)
  const a = w.flies[0],
    m = a.mech,
    t = a.thorax,
    b = a.body
  assert.ok(a.sex === 'F' && a.thermal.waterCapacity === 0.92)
  w.light = 1
  a.z = m.clearance = 15
  b.vx = b.vy = b.rot = a.turn = a.speed = a.vz = 0
  m.foot = m.hind = m.tip = m.strike = t.obstruction = t.loss = 0
  a.physical.support = 0
  a.brain.wings.vision.ready = false
  const from = t.feedback.bind(t)
  t.feedback = (fly, s, cut) => {
    verticalImage(0, s.panorama, 0)
    s.retina.fill(0)
    for (const k of [
      'near',
      'wallL',
      'wallR',
      'front',
      'flowSide',
      'flow',
      'surface',
      'lower',
      'upper',
      'canopy',
      'expansion',
      'expandL',
      'expandR',
      'motion',
      'bristleL',
      'bristleR',
    ])
      s[k] = 0
    s.stripe = null
    const on = w.ms > 4000
    const l = on ? gradient(a.yaw + inch, task) : 35
    const right = on ? gradient(a.yaw - inch, task) : 35
    s.humidity[0] = task === 'common' ? 0.5 * (l + right) : l
    s.humidity[1] = task === 'common' ? 0.5 * (l + right) : right
    from(fly, s, cut)
  }
  m.integrate = (animal, drive, env, bounds, boxes, dt) => {
    assert.equal(animal, a)
    // With no tarsal load the translational clamp exerts no yaw torque.
    // Same free yaw equation as habitat/mechanics.mjs with tread=0.
    b.rot = (b.rot + dt * 116 * t.moment) / (1 + dt * 19 * (env.rho / 1.28) * b.stroke)
    a.yaw = circular(a.yaw + dt * b.rot)
    a.turn = b.rot
    m.wingForce = t.force * cos(0.057 - b.pitch)
    m.firstImpact = 0
  }
  return w
}
const bins = () => ({
  dt: 0,
  hit: 0,
  strokes: 0,
  hitActive: 0,
  weight: 0,
  angular: 0,
  peakRate: 0,
  maxExcess: 0,
  maxLR: 0,
  maxTurn: 0,
  stops: 0,
  flips: 0,
})
function run(spec, arm = 'intact') {
  const w = setup(spec)
  const [a] = w.flies
  if (arm !== 'intact') {
    const restore = omitDirectJanu(a)
    if (arm === 'restore') restore()
  }
  const tone = { maxJanu: 0, maxRecruit: 0, maxTonic: 0, high: 0, started: null, power: 0 }
  const probe = a.brain.environment.flight
  const stats = Array.from({ length: 3 }, bins)
  const trace = [],
    heading = new Array(20).fill(0)
  let had = false,
    dir = 0
  const hash = createHash('sha256')
  while (w.ms < 29000) {
    const dt = w.stepUntil(w.ms + 10)
    assert.equal(dt, 10)
    assert.ok(a.alive && w.maxError < 1e-5)
    const j = w.ms <= 4000 ? 0 : w.ms <= 9000 ? 1 : 2
    const q = stats[j]
    const phi = circular(a.yaw - PI)
    const ok = abs(phi) <= 20 * rad,
      active = a.body.stroke > 0.25 && a.body.frequency > 0
    const f = a.stimulus,
      env = a.brain.environment
    tone.maxJanu = max(tone.maxJanu, env.janu)
    tone.maxRecruit = max(tone.maxRecruit, probe.evidence ?? 0)
    tone.maxTonic = max(tone.maxTonic, a.brain.wings.tonic)
    tone.power += a.thorax.pulses
    if (active) tone.started ??= w.ms
    if (env.janu > 0) tone.high += dt
    q.dt += dt
    q.hit += dt * +ok
    q.strokes += dt * +active
    q.hitActive += dt * +(ok && active)
    q.weight += dt * +(a.mech.wingForce >= 0.98462147 * 9.81)
    q.angular += dt * 0.001 * abs(a.turn)
    q.peakRate = max(q.peakRate, abs(a.turn))
    q.maxExcess = max(q.maxExcess, ...f.humidity.map((h) => h - 35))
    q.maxLR = max(q.maxLR, abs(f.humidity[0] - f.humidity[1]))
    q.maxTurn = max(q.maxTurn, abs(env.turn))
    if (had && !active) q.stops++
    if (a.turn !== 0 && dir && Math.sign(a.turn) !== dir) q.flips++
    if (a.turn !== 0) dir = Math.sign(a.turn)
    had = active
    if (j === 2) heading[Math.min(19, Math.floor(10 * (1 + phi / PI)))] += dt
    const frame = [
      w.ms,
      a.yaw,
      a.turn,
      a.body.stroke,
      a.body.frequency,
      a.mech.wingForce,
      ...f.humidity,
      env.moisture.contrast,
      env.turn,
      a.e,
      a.thermal.water,
    ]
    assert.ok(frame.every(Number.isFinite))
    hash.update(JSON.stringify(frame))
    if (w.ms % 1000 === 0) trace.push(frame.map(r))
  }
  assert.deepEqual(
    stats.map((q) => q.dt),
    [4000, 5000, 20000],
  )
  assert.equal(
    heading.reduce((x, y) => x + y),
    20000,
  )
  assert.equal(a.x, 0)
  assert.equal(a.y, 0)
  assert.equal(a.z, 15)
  assert.ok(!a.stats.foodNL && !a.stats.waterNL)
  if (['uniform', 'common'].includes(spec.task)) assert.ok(stats.every((q) => !q.maxLR))
  const main = stats[2]
  return {
    spec,
    ...(arm === 'isolate' ? { tone } : {}),
    stats,
    heading,
    trace,
    prob: main.hit / main.dt,
    coverage: main.strokes / main.dt,
    activeProb: main.strokes ? main.hitActive / main.strokes : null,
    stops: stats[1].stops + main.stops,
    digest: hash.digest('hex'),
  }
}
const seeds = Array.from({ length: 10 }, (_, j) => trial(j))
const schedule = []
for (const seed of seeds)
  for (const task of treatments)
    for (const condition of Object.keys(states)) {
      if (!['wet', 'uniform'].includes(task) && !['SD', 'bothLow'].includes(condition)) continue
      for (const side of [1, -1]) schedule.push({ seed, side, task, condition })
    }
const isolate = process.argv.includes('--isolate')
const output = new URL(
  isolate ? '../results/unified/flux/isolate.json' : '../results/unified/flux/tether.json',
  import.meta.url,
).pathname
const check = process.argv.includes('--check'),
  brief = process.argv.includes('--brief')
const file = process.env.CYBER_TETHER ?? output + '.partial'
const table = check
  ? JSON.parse(readFileSync(output))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(file))
    : { states, samples: [] }
assert.deepEqual(table.states, states)
const save = (p) => {
  writeFileSync(p + '.tmp', JSON.stringify(table) + '\n')
  renameSync(p + '.tmp', p)
}
console.log(states, schedule.length)
for (const [i, spec] of schedule.entries()) {
  if (brief && i >= 10) break
  const data = table.samples
  if (!data[i]) {
    assert.ok(!check)
    const y = run(spec, isolate ? 'isolate' : 'intact')
    if (isolate && i < 10) {
      const raw = run(spec)
      assert.deepEqual(run(spec, 'restore'), raw)
      assert.equal(raw.spec.seed, spec.seed)
      if (spec.condition === 'lower' || spec.condition === 'bothLow')
        console.log('paired', i, raw.coverage, y.coverage, raw.prob, y.prob, y.tone)
    }
    data.push(y)
    if (!brief && (i < 10 || (i + 1) % 10 === 0 || i === schedule.length - 1)) save(file)
  }
  const q = data[i]
  assert.deepEqual(q.spec, spec)
  if (check && (i < 10 || process.argv.includes('--all')))
    assert.deepEqual(run(spec, isolate ? 'isolate' : 'intact'), q)
  console.log(
    i,
    spec.condition,
    spec.task,
    spec.side,
    q.prob,
    q.coverage,
    r(q.stats[2].maxLR),
    r(q.stats[2].angular),
  )
}
if (!brief) {
  assert.equal(table.samples.length, schedule.length)
  if (!check) save(output)
}
