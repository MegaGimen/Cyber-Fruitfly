// Independent replay of the four-second oral preparation in endocrine/water-test.
// Only the liquid at the mouth and its controlled time of presentation are set.
import { World } from '../endocrine/life.mjs'
import { ingest } from '../endocrine/feeding.mjs'
import { mealNL, hydration, internalState, waterStep } from '../endocrine/hydration.mjs'
import { thermalBody } from '../observe/world/weather.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { innervate } from './path.mjs'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
const dest = new URL('../results/unified/visceral/drinking.json', import.meta.url)
const protocols = {
  previous: null,
  off: { phGwater: true },
  active: {},
  negative: { glu: -1 },
  positive: { glu: 1 },
  PhG3: { PhG3: true },
  PhG4: { PhG4: true },
  relay: { phRelay: true },
  phIN1: { phIN1: true },
  phCEM: { phCEM: true },
  ppk28: { ppk28: true },
  foregut: { Gr43a: true },
  IN1: { IN1: true },
  CEM: { CEM: true },
  MN11: { MN11: true },
  MN12: { MN12: true },
  restore: {},
}
const f = (x) => +x.toFixed(10) + 0
const peak = (array) => Math.max(...array)
const mean = (array) => array.reduce((a, b) => a + b, 0) / array.length
const trial = (diet, initial, e, arm) => {
  const cut = protocols[arm] ?? {}
  const w = new World(574, 'solo')
  w.flies = []
  const a = w.addFly(0, 0, 'M', 0, e)
  const h = (a.thermal = thermalBody(a, 25))
  hydration(h, initial)
  if (protocols[arm]) innervate(a, cut.glu ?? 0)
  w.addWater(0, 0, 5)
  w.addFood(0, 0, 5, 0, 1, 1)
  const [water, sweet] = w.food
  const oral = new OralFeedback(),
    d = h.fluid,
    b = a.brain.feeding
  const hash = createHash('sha256')
  let err = 0
  const compare = (x, y) => {
    err = Math.max(err, Math.abs(x - y))
  }
  const stats = {
    water: 0,
    sugar: 0,
    mn: 0,
    in1: 0,
    entry: 0,
    cem: 0,
    opening: 0,
    first: null,
    arrival: null,
    cycle: 0,
  }
  for (let i = 0; i < 400; i++) {
    const pure = diet[i < 200 ? 0 : 1] === 'W'
    const source = pure ? water : sweet
    w.food[0] = source
    w.food.length = 1
    waterStep(h, 0, 0.01)
    a.endocrine.secrete(a, cut)
    const s = w.sense(a)
    Object.assign(s, {
      oral,
      lipTouch: [1, 1],
      waterLips: [+pure, +pure],
      waterFoot: +pure,
      thirst: internalState(h, a.h.akh, cut).dry,
      biT: a.endocrine.prwIn[0],
      crop: a.digest.crop,
    })
    oral.input(s, cut)
    a.command = a.brain.update(s, a.h, cut)
    ingest(a, source)
    const wet = b.aqueous?.instant ?? 0
    if (wet > 0) stats.first ??= (i + 1) * 10
    stats.water = Math.max(stats.water, wet)
    stats.sugar = Math.max(stats.sugar, b.lumen)
    stats.mn = Math.max(stats.mn, a.command.pump)
    stats.in1 = Math.max(stats.in1, mean(b.in1))
    stats.entry = Math.max(stats.entry, b.entry)
    stats.opening += b.entry * 0.01
    stats.cem = Math.max(stats.cem, peak(b.cem))
    if (d.swallowed > 0) stats.arrival ??= (i + 1) * 10
    stats.cycle = a.digest.sips
    const liquid = (water.initial - water.amount) * mealNL,
      food = (sweet.initial - sweet.amount) * mealNL
    compare(liquid + food, d.swallowed + a.digest.waterNL)
    compare(liquid, d.pure + a.digest.pureNL)
    compare(e + d.ingestedEnergy, a.digest.stored + a.e + d.unstoredEnergy)
    compare((h.water - initial) * 650 + d.gut + d.overflow, d.swallowed)
    hash.update(
      JSON.stringify([
        h.water,
        d.swallowed,
        d.pure,
        a.digest.volume,
        a.e,
        b.entry,
        ...b.cem,
        ...b.in1,
        ...b.mn11,
        ...b.mn12,
      ]),
    )
  }
  assert.ok(err < 1e-7)
  for (const k in stats) if (stats[k] != null) stats[k] = f(stats[k])
  if (diet === 'SS') assert.equal(stats.water, 0)
  if (diet === 'WW') {
    assert.equal(stats.sugar, 0)
    assert.equal(a.e, e)
    if (['ppk28', 'MN11', 'MN12'].includes(arm)) assert.equal(d.swallowed, 0)
  }
  return {
    diet,
    initial,
    e,
    arm,
    pure: f(d.pure),
    swallowed: f(d.swallowed),
    deltaE: f(a.e - e),
    stats,
    error: err,
    digest: hash.digest('hex'),
  }
}
const rows = []
for (const diet of ['WW', 'SS', 'WS', 'SW'])
  for (const initial of [0.64, 0.94])
    for (const e of [0.32, 0.58, 1]) {
      const by = {}
      for (const arm of Object.keys(protocols)) {
        const row = trial(diet, initial, e, arm)
        by[arm] = row
        rows.push(row)
      }
      assert.deepEqual(by.previous, { ...by.off, arm: 'previous' })
      assert.deepEqual(by.active, { ...by.restore, arm: 'active' })
      if (diet === 'SS') assert.equal(by.active.digest, by.previous.digest)
      if (diet === 'WW') assert.equal(by.active.stats.in1, 0)
      console.log(
        diet,
        initial,
        e,
        by.previous.swallowed,
        by.active.swallowed,
        by.negative.swallowed,
        by.positive.swallowed,
        by.active.stats.in1,
        by.positive.stats.in1,
      )
    }
assert.equal(rows.length, 408)
if (process.argv.includes('--check')) assert.deepEqual(rows, JSON.parse(readFileSync(dest)))
else writeFileSync(dest, JSON.stringify(rows) + '\n')
