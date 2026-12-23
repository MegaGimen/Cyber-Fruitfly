import { EmergenceRoom } from '../emergence/room.mjs'
import { release } from '../perception/scenes.mjs'
import { omitDirectJanu } from './isolation.mjs'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, renameSync } from 'node:fs'
const cases = ['thirstSolo', 'clear', 'orchardLow', 'screenLow', 'poolLow']
const fresh = Array.from({ length: 4 }, (_, j) =>
  createHash('sha256')
    .update('cyber-hygro-free-v1/' + (j + 1))
    .digest()
    .readUInt32BE(),
)
const seeds = [4119, 105821, 271723, 891211, ...fresh]
assert.equal(new Set(seeds).size, 8)
const schedule = []
for (const seed of seeds)
  for (const key of fresh.includes(seed) ? [...cases, 'otherSide'] : cases)
    for (const arm of seed === 4119 ? ['intact', 'omit', 'restore'] : ['intact', 'omit'])
      schedule.push({ seed, key, arm })
const folder = new URL('../results/unified/flux/', import.meta.url).pathname
const path = folder + 'free.json',
  cache = process.env.CYBER_HYGRO_FREE ?? path + '.partial'
const check = process.argv.includes('--check'),
  pilot = process.argv.includes('--brief')
const r = (x) => +x.toFixed(8) + 0
function make(key, seed) {
  const base =
    { clear: 'open', orchardLow: 'thirstSolo', screenLow: 'screen', poolLow: 'pool', otherSide: 'pool' }[
      key
    ] ?? key
  const cfg = release(base)
  cfg.seed = seed
  assert.equal(cfg.flies.length, 1)
  if (key !== 'thirstSolo') Object.assign(cfg.flies[0], { energy: 0.49, water: 0.59 })
  if (base === 'pool') cfg.food = cfg.food.filter((q) => q.water)
  if (key === 'otherSide') {
    cfg.flies[0].x *= -1
    cfg.flies[0].yaw = Math.PI - cfg.flies[0].yaw
    cfg.food[0].x *= -1
  }
  return cfg
}
function simulate(spec) {
  const { seed, key, arm } = spec
  const cfg = make(key, seed)
  const w = new EmergenceRoom(cfg)
  const [a] = w.flies
  const tank = w.food.find((q) => q.pure)
  if (arm !== 'intact') {
    const restore = omitDirectJanu(a)
    if (arm === 'restore') restore()
  }
  const trace = [],
    hash = createHash('sha256')
  const start = {}
  const sums = { foot: 0, lip: 0, air: 0, across: 0, shore: 0, up: 0 }
  const peak = { janu: 0, drive: 0, force: 0, pump: 0 }
  let closest = Infinity
  const tick = () => {
    const t = a.thorax
    trace.push({
      ms: w.ms,
      energy: r(a.e),
      water: r(a.thermal.water),
      x: r(a.x),
      y: r(a.y),
      z: r(a.z),
      alive: a.alive,
      fruit: r(a.stats.foodNL),
      drink: r(a.stats.waterNL),
      flights: t.air.total,
      landings: t.landed,
      relaunched: t.repeat,
    })
  }
  tick()
  while (w.ms < (pilot ? 6000 : 60000)) {
    const x = a.x,
      y = a.y,
      z = a.z
    const flight = a.thorax.air.airborne
    w.step()
    const m = a.brain.environment,
      t = a.thorax,
      s = a.stimulus
    const mark = (k, v) => {
      if (v) start[k] ??= w.ms
    }
    const on = s.waterFoot > 0,
      oral = s.waterLips.some((v) => v > 0)
    sums.foot += 10 * +on
    sums.lip += 10 * +oral
    sums.air += 10 * +flight
    sums.up += 10 * +(a.body.stroke > 0.25)
    mark('foot', on)
    mark('lips', oral)
    mark('swallow', a.stats.waterNL > 0)
    mark('fruit', a.stats.foodNL > 0)
    mark('motor', t.pulses)
    mark('takeoff', t.air.total)
    mark('land', t.landed)
    mark('repeat', t.repeat)
    if (tank) {
      const d = Math.hypot(x - tank.x, y - tank.y) - tank.r
      const gap = Math.hypot(Math.max(0, d), z)
      if (gap < closest) {
        closest = gap
        start.nearest = w.ms - 10
      }
      if (d < 0) {
        if (flight) {
          sums.across += 10
          mark('flyOver', true)
        }
        if (z <= 0.25) sums.shore += 10
      }
    }
    peak.janu = Math.max(peak.janu, m.janu)
    peak.drive = Math.max(peak.drive, m.flight.evidence)
    peak.force = Math.max(peak.force, a.mech.wingForce)
    peak.pump = Math.max(peak.pump, a.brain.mouth.pump)
    hash.update(
      JSON.stringify([
        w.ms,
        a.x,
        a.y,
        a.z,
        a.yaw,
        m.janu,
        m.turn,
        m.flight.evidence,
        t.pulses,
        t.force,
        a.stats.foodNL,
        a.stats.waterNL,
        a.e,
        a.thermal.water,
      ]),
    )
    if (w.ms % 5000 === 0 || w.ms === 4500 || !a.alive || w.ms === 6000) tick()
    assert.ok(w.maxError < 1e-5 && Number.isFinite(m.janu))
    if (!a.alive) break
  }
  assert.ok(!a.stats.waterNL || start.foot || start.lips)
  if (start.swallow) assert.ok(start.lips <= start.swallow)
  if (!tank) assert.equal(a.stats.waterNL, 0)
  return {
    spec,
    initial: cfg.flies[0],
    trace,
    start,
    sums,
    peak,
    gap: tank ? r(closest) : null,
    error: w.maxError,
    digest: hash.digest('hex'),
    flightCost: a.reserves.stroke,
  }
}
const rows = check
  ? JSON.parse(readFileSync(path))
  : process.argv.includes('--resume')
    ? JSON.parse(readFileSync(cache))
    : []
function write(name) {
  writeFileSync(name + '.tmp', JSON.stringify(rows) + '\n')
  renameSync(name + '.tmp', name)
}
for (const [i, spec] of schedule.entries()) {
  if (pilot && i >= 15) break
  if (!rows[i]) {
    assert.ok(!check)
    rows.push(simulate(spec))
    if (!pilot) write(cache)
  }
  const q = rows[i]
  assert.deepEqual(q.spec, spec)
  if (check && (i < 3 || process.argv.includes('--all'))) assert.deepEqual(simulate(spec), q)
  if (spec.arm === 'restore') assert.deepEqual({ ...q, spec: rows[i - 2].spec }, rows[i - 2])
  const last = q.trace.at(-1)
  console.log(
    i,
    spec.seed,
    spec.key,
    spec.arm,
    last.drink,
    last.fruit,
    last.flights,
    last.landings,
    q.sums.across,
    q.sums.foot,
    last.alive,
  )
}
if (!pilot) {
  assert.equal(rows.length, schedule.length)
  if (!check) write(path)
}
