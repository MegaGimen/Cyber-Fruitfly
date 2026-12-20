import { readFile, writeFile, rename } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { saveTree, restoreTree } from '../observe/world/checkpoint.mjs'
import { ambient, weather } from '../observe/world/weather.mjs'
import { integrate } from '../habitat/facility.mjs'
import { Habitat } from '../habitat/world.mjs'
import { radius } from '../habitat/mechanics.mjs'
import { sensors, sense } from '../habitat/sense.mjs'
import { install } from '../wake/field.mjs'
import { seal } from '../wake/validate.mjs'
import lock from '../wake/registration.json' with { type: 'json' }
import { bearing } from './bearing.mjs'
import { monitor } from './loads.mjs'
const held = process.argv.includes('--independent')
const angular = held || process.argv.includes('--bearing')
const { abs, sign, hypot } = Math
const seeds = held
  ? [410011, 420013, 430019, 440023, 450029, 460031, 470037, 480041, 490043, 500047, 510053, 520059]
  : [314159, 271828, 141421, 173205, 223607, 244949, 264575, 282843, 316228, 331662, 346410, 360555]
const env = ambient({ temperature: 25, windX: 0, windY: 0, gust: 0 })
const make = (seed) =>
  install(
    new Habitat(integrate({ seed, food: [], env, flies: [{ x: -12, y: 0, energy: 0.49, water: 0.94 }] })),
    lock.parameters,
  )
const h = createHash('sha256')
const inputs = ['PLAN.md', 'trial.mjs', '../wake/registration.json']
if (angular)
  inputs.push(
    'BEARING.md',
    'bearing.mjs',
    '../steering/transfer.mjs',
    '../steering/field.mjs',
    '../steering/inputs.json',
  )
if (held) inputs.push('HELD.md', 'loads.mjs')
for (const f of inputs) h.update(await readFile(new URL(f, import.meta.url)))
const tag = h.digest('hex')
const path = new URL(
  held
    ? '../results/life/air-load.json'
    : angular
      ? '../results/life/bearing.json'
      : '../results/life/airborne.json',
  import.meta.url,
)
const columns =
  'ms forward side z vx vy speed yaw stroke near front hit rim roof supported flight wingWall wingRoof'.split(
    ' ',
  )
const arms = angular
  ? ['intact', 'occluded', 'noDN', 'central', 'static', 'deafferent']
  : ['intact', 'occluded', 'deafferent', 'absent', 'maskedAbsent']
if (held) arms.push('prior', 'absent', 'maskedAbsent')
const header = { tag, seeds, columns, arms }
assert.deepEqual(await seal(), lock)
function frame(w) {
  const a = w.flies[0],
    p = a.body
  if (!a.thorax.activeFlight || a.physical.support || a.z < 4 || w.limits.z - a.z < 4) return
  const x = abs(p.vx) >= abs(p.vy),
    i = x ? 'x' : 'y',
    j = x ? 'y' : 'x',
    v = p['v' + i]
  if (abs(v) < 15) return
  const mid = a[j] + (10 * p['v' + j]) / abs(v)
  if (a[i] * sign(v) + 16 > w.limits[i] || abs(mid) + 10 > w.limits[j]) return
  return { i, j, sign: sign(v), mid, a0: a[i], b0: a[j], at: w.ms, serial: a.thorax.air.total }
}
function wall(f, side) {
  const a = f.a0 + 11 * f.sign,
    b = f.mid + 2 * side
  const [x, y, dx, dy] = f.i === 'x' ? [a, b, 1, 4.5] : [b, a, 4.5, 1]
  return { left: x - dx, right: x + dx, bottom: y - dy, top: y + dy, height: 40 }
}
function mask(w) {
  const a = w.flies[0],
    t = a.thorax,
    original = t.feedback.bind(t)
  const other = Object.assign(Object.create(a), {
    stimulus: sensors(),
    thorax: { lower: t.lower, upper: t.upper },
    expanded: a.expanded,
  })
  const scene = Object.assign(Object.create(w), { boxes: [], flies: [other], rand: () => 0.5 })
  let last = w.ms
  t.feedback = (fly, s, cut) => {
    sense(scene, other, w.env, (w.ms - last) * 0.001)
    last = w.ms
    for (const k of ['front', 'wallL', 'wallR', 'near', 'flowSide', 'expansion', 'expandL', 'expandR'])
      s[k] = other.stimulus[k]
    for (let j = 0; j < s.retina.length; j++) s.retina[j] = other.stimulus.retina[j]
    original(fly, s, cut)
  }
}
function branch(w, f, side, arm) {
  const a = w.flies[0],
    t = a.thorax,
    m = a.mech,
    p = a.body
  const event = t.activeFlight
  assert.equal(t.air.total, f.serial)
  if (!['absent', 'maskedAbsent'].includes(arm)) w.boxes = [wall(f, side)]
  if (['occluded', 'maskedAbsent'].includes(arm)) mask(w)
  if (arm === 'deafferent') w.cut.bristle = w.dark.bristle = true
  const loads = held ? monitor(w) : undefined
  const record = angular && arm !== 'prior' ? bearing(w, arm) : null
  let signals
  const impact = m.impact.bind(m)
  let inner = 0,
    outer = 0
  m.impact = (a, nx, ny) => {
    const gap = nx ? w.limits.x - abs(a.x) : w.limits.y - abs(a.y)
    if (abs(gap - radius) < 1e-7) outer = 1
    else inner = 1
    return impact(a, nx, ny)
  }
  const rows = [],
    before = t.wallSeconds,
    top = t.roofSeconds
  function log() {
    const s = a.stimulus
    const row = [
      w.ms - f.at,
      (a[f.i] - f.a0) * f.sign,
      a[f.j] - f.b0,
      a.z,
      p.vx,
      p.vy,
      a.speed,
      a.yaw,
      p.stroke,
      s.near,
      s.front,
      inner,
      outer,
      +(a.z >= w.limits.z - 1e-6),
      +a.physical.support,
      +(t.activeFlight === event),
      t.wallSeconds - before,
      t.roofSeconds - top,
    ]
    assert.ok(row.length === columns.length && row.every(Number.isFinite))
    rows.push(row.map((x) => +x.toFixed(7) || 0))
  }
  log()
  const until = f.at + 2000
  while (w.ms < until) {
    inner = outer = 0
    w.env = weather(env, w.t)
    w.stepUntil(until)
    assert.ok(a.alive && w.maxError < 1e-5)
    if (record) signals = record()
    log()
  }
  return { arm, rows, signals, loads, touch: event.touch, flightStart: event.start }
}
function one(seed) {
  const at = performance.now(),
    cpu = process.cpuUsage(),
    w = make(seed)
  let f
  while (w.ms < 75000) {
    w.env = weather(env, w.t)
    w.stepUntil(75000)
    f = frame(w)
    if (f) break
  }
  const conditions = []
  if (f) {
    const data = saveTree(w, tag)
    for (const side of [1, -1]) {
      const trials = arms.map((arm) =>
        branch(
          restoreTree(data, () => make(seed), tag),
          f,
          side,
          arm,
        ),
      )
      if (held) for (const k of ['rows', 'signals', 'loads']) assert.deepEqual(trials[7][k], trials[8][k])
      if (!angular) assert.deepEqual(trials[3].rows, trials[4].rows)
      conditions.push({ side, trials })
    }
  }
  const used = process.cpuUsage(cpu)
  return {
    seed,
    frame: f ?? null,
    time: w.ms,
    starts: w.flies[0].thorax.air.total,
    conditions,
    cpu: (used.user + used.system) * 1e-6,
    elapsed: (performance.now() - at) * 0.001,
    peakKiB: process.resourceUsage().maxRSS,
  }
}
let records = []
if (process.argv.includes('--resume')) {
  try {
    const { records: prior, ...meta } = JSON.parse(await readFile(path))
    assert.deepEqual(meta, header)
    records = prior
  } catch (e) {
    if (e.code !== 'ENOENT') throw e
  }
}
for (const seed of seeds.slice(records.length)) {
  const r = one(seed)
  records.push(r)
  await writeFile(path.pathname + '.part', JSON.stringify({ ...header, records }) + '\n')
  await rename(path.pathname + '.part', path)
  console.log(seed, r.time, r.starts, r.conditions.length, r.cpu, r.peakKiB)
}
