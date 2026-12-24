// Matched starts, only change initial reserves or the external preparation.
// The counters below never modify a neural state or a meal.
import { IntegratedRoom } from './room.mjs'
import { prepare } from './scenes.mjs'
import { IntakeLedger } from '../labella/ledger.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const mode = process.argv[2]
const conditions = {
  replicate: [105821, 271723, 891211].map((seed) => ['thirstSolo', 'seed' + seed]),
  humidity: ['noHygro', 'waterVapourOnly', 'equalLeftRight'].map((arm) => ['thirstSolo', arm]),
  default: ['thirstSolo', 'orchardSolo', 'hungrySolo'].map((key) => [key, 'normal']),
  comparison: ['noOdor', 'swapA', 'swapB'].map((arm) => ['thirstSolo', arm]),
}
assert.ok(conditions[mode])
const file = new URL('../results/integrated/solo-' + mode + '.json', import.meta.url)
const rows = []
for (const [key, arm] of conditions[mode]) {
  const cfg = prepare(key)
  if (arm.startsWith('seed')) cfg.seed = Number(arm.slice(4))
  const w = new IntegratedRoom(cfg),
    a = w.flies[0],
    h = a.thermal,
    f = h.fluid
  // Diagnostic interventions only. Keep all disks wet and edible. The
  // water-only field is an artificial selectivity test, never used by the UI.
  if (arm === 'noHygro') w.cut.hygro = true
  if (arm === 'equalLeftRight' || arm === 'waterVapourOnly') {
    const sample = a.jaw.sample.bind(a.jaw)
    a.jaw.sample = (world, fly, s) => {
      const got = sample(world, fly, s)
      if (arm === 'equalLeftRight') s.humidity.fill((s.humidity[0] + s.humidity[1]) / 2)
      else
        for (let i = 0; i < 2; i++) {
          const side = i ? -1 : 1,
            c = Math.cos(a.yaw),
            v = Math.sin(a.yaw)
          const x = a.x + c * 0.96 - v * side * 0.13,
            y = a.y + v * 0.96 + c * side * 0.13
          let wet = w.env.humidity
          for (const f of w.food)
            if (f.pure && f.amount > 0) {
              const dist = Math.hypot(f.x - x, f.y - y, a.z + 1.15)
              wet += 0.66 * (100 - wet) * Math.exp(-Math.max(0, dist - f.r) / 6)
            }
          s.humidity[i] = wet
        }
      return got
    }
  }
  if (arm === 'noOdor') for (const dish of w.food) if (!dish.pure) dish.emit = false
  if (arm.startsWith('swap')) {
    const q = w.food[arm === 'swapA' ? 0 : 1],
      water = w.food[2]
    ;[q.x, water.x] = [water.x, q.x]
    ;[q.y, water.y] = [water.y, q.y]
  }
  const ledger = new IntakeLedger(w),
    start = h.water
  const sites = w.food.map((v) => ({
    x: v.x,
    y: v.y,
    pure: v.pure,
    r: v.r,
    nearMs: 0,
    turns: 0,
    lips: 0,
    closest: Infinity,
  }))
  const raw = { key, arm, start, energy: a.e, sites, first: {}, seconds: [] }
  const note = (k, test) => {
    if (test) raw.first[k] ??= w.ms
  }
  for (let i = 1; i <= 6000; i++) {
    const x = a.x,
      y = a.y
    w.step()
    ledger.tick(w)
    assert.ok(a.alive && Number.isFinite(h.water))
    for (const [j, p] of sites.entries()) {
      const d = Math.hypot(a.x - p.x, a.y - p.y)
      p.closest = Math.min(p.closest, d)
      if (d <= p.r + 3 && a.z < 1) {
        p.nearMs += 10
        const delta = Math.atan2(a.y - p.y, a.x - p.x) - Math.atan2(y - p.y, x - p.x)
        p.turns += Math.atan2(Math.sin(delta), Math.cos(delta)) / (2 * Math.PI)
      }
      if (a.jaw.last?.hit.includes(j)) {
        p.lips++
        note('lip' + j, true)
      }
    }
    note('footWater', a.stimulus.waterFoot > 0)
    note('food', a.stats.foodNL > 0)
    note('water', a.stats.waterNL > 0)
    if (i % 100 === 0) {
      const point = {
        s: i / 100,
        x: a.x,
        y: a.y,
        z: a.z,
        food: a.stats.foodNL,
        water: a.stats.waterNL,
        foodWater: f.swallowed - f.pure,
        absorbed: f.absorbed,
        loss: f.evaporated,
        bodyWater: h.water,
        thirst: a.stimulus.thirst,
        flights: a.stats.flights,
      }
      raw.seconds.push(point)
      if (i % 1000 === 0)
        console.log(key, arm, point.s, point.food, point.water, point.bodyWater, JSON.stringify(raw.first))
    }
  }
  raw.ledger = ledger.finish()
  raw.drawnByDish = a.stats.intakeBySource.slice()
  raw.maxError = w.maxError
  assert.ok(w.maxError < 1e-5)
  assert.ok(
    Math.abs((h.water - start) * h.waterCapacity * 1000 - (f.absorbed - f.evaporated - f.overflow)) < 1e-5,
  )
  console.log(key, arm, JSON.stringify(sites))
  rows.push(raw)
  globalThis.gc?.()
}
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(JSON.stringify(rows)), JSON.parse(readFileSync(file)))
else writeFileSync(file, JSON.stringify(rows, null, 2) + '\n')
