import assert from 'node:assert/strict'
import { World } from './life.mjs'
import { ingest } from './feeding.mjs'
import { hydration, osmo, internalState, waterStep, mealNL } from './hydration.mjs'
import { thermalBody, weather, ambient, heat } from '../observe/world/weather.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import db from '../motor/water.json' with { type: 'json' }
import { id } from '../motor/connect.mjs'
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, [x, y].join(' != '))
assert.deepEqual(db.groups.motor, id.proboscis)
function prep(e, water) {
  const w = new World(574, 'solo')
  w.flies = []
  const a = w.addFly(0, 0, 'M', 0, e)
  a.thermal = thermalBody(a, 25)
  hydration(a.thermal, water)
  return { w, a, h: a.thermal }
}
// Endpoint test of the physical subsystem, not a survival trial.
function dry(rh) {
  const { a, h } = prep(0.58, 0.94)
  a.physical = {}
  a.body.vx = a.body.vy = a.body.legWork = a.body.stroke = 0
  const air = weather(ambient({ humidity: rh }), 0)
  for (let i = 0; i < 7 * 360000; i++) heat(a, air)
  return h
}
const arid = dry(10),
  humid = dry(90)
console.log('7 h dry vs humid', arid.water, humid.water, osmo(arid) - osmo(humid))
assert.ok(osmo(arid) > osmo(humid))
const dryVsHumid = osmo(arid) - osmo(humid)
const deficit = (0.94 - arid.water) * 650
arid.fluid.gut = deficit
waterStep(arid, 0, 300)
close(arid.fluid.absorbed, 0.95 * deficit)
assert.ok(internalState(arid, 0.4, {}).isn > internalState({ ...arid, water: 0.64 }, 0.4, {}).isn)
// Isolated contact preparation. Identical external stimulation, no motion or feeding command.
function contact(pure, water, energy, cut = {}, ticks = 400) {
  const { w, a, h } = prep(energy, water)
  if (pure) w.addWater(0, 0, 5)
  else w.addFood(0, 0, 5, 0, 1, 1)
  const f = w.food[0],
    oral = new OralFeedback(),
    d = h.fluid
  let peak = 0
  for (let i = 0; i < ticks; i++) {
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
    ingest(a, f)
    peak = Math.max(peak, a.command.pump)
    close((f.initial - f.amount) * mealNL, d.swallowed + a.digest.waterNL)
    close(energy + d.ingestedEnergy, a.digest.stored + a.e + d.unstoredEnergy)
    close((h.water - water) * 650 + d.gut + d.overflow, d.swallowed)
    if (pure) close(a.e, energy)
  }
  return {
    pure,
    water,
    energy,
    nL: d.swallowed,
    peak,
    sips: a.digest.sips,
    deltaE: a.e - energy,
    biT: a.endocrine.prwIn[0],
  }
}
const matrix = [true, false].flatMap((p) =>
  [0.64, 0.94].flatMap((h) => [0.32, 0.58, 1].map((e) => contact(p, h, e))),
)
console.table(matrix)
assert.ok(matrix[2].nL > 0 && matrix[3].nL === 0 && matrix[6].deltaE > 0)
for (const k of ['MN9', 'MN11', 'BiT', 'ppk28', 'waterRelay'])
  close(contact(true, 0.64, 0.58, { [k]: true }).nL, 0)
// Matched sugar and water exposures are separate preparations, not free choice.
assert.ok(matrix[0].nL < matrix[1].nL && matrix[1].nL < matrix[2].nL)
assert.ok(matrix[6].nL < matrix[9].nL && matrix[7].nL < matrix[10].nL)
assert.ok(matrix[6].nL > matrix[7].nL && matrix[9].nL > matrix[10].nL)
import { EnvironmentCircuit } from '../motor/periphery.mjs'
function lateral(humidity, thirst, cut) {
  const m = new EnvironmentCircuit()
  for (let i = 0; i < 20; i++) m.sense({ humidity, thirst, temperature: [25, 25], waterLips: [0, 0] }, cut)
  return m.turn
}
for (const [l, r] of [
  [80, 55],
  [70, 68],
  [30, 70],
  [65, 76],
  [47, 91],
]) {
  const delta = l - r
  assert.ok(delta * lateral([l, r], 1, {}) > 0)
  assert.ok(delta * lateral([l, r], 0, {}) < 0)
  assert.ok(delta * lateral([l, r], 1, { Lkr: true }) < 0)
  close(lateral([l, r], 1, { hygro: true }), 0)
}
const result = { dryVsHumid, seconds: 4, matrix }
import { readFile, writeFile } from 'node:fs/promises'
const path = new URL('../results/world/water-bench.json', import.meta.url)
if (process.argv.includes('--save')) await writeFile(path, JSON.stringify(result, null, 2) + '\n')
else {
  const expected = JSON.parse(await readFile(path))
  for (const [j, row] of matrix.entries())
    for (const [k, value] of Object.entries(row)) close(Number(value), Number(expected.matrix[j][k]))
  close(result.dryVsHumid, expected.dryVsHumid)
}

// Regression for the pilot leak. Subthreshold compression cannot drain a bolus,
// and keeping MN11 high cannot draw another one from the reservoir.
{
  const { w, a, h } = prep(1, 0.64)
  w.addWater(0, 0)
  const f = w.food[0]
  a.command = { hinge: 1, labL: 1, labR: 1, pharynx: 1, suction: 1, duct: 1, swallow: 0.1 }
  for (let i = 0; i < 50; i++) ingest(a, f)
  const bolus = a.digest.volume
  assert.ok(bolus > 0)
  close(h.fluid.pure, 0)
  a.command.swallow = 1
  for (let i = 0; i < 50; i++) ingest(a, f)
  close(h.fluid.pure, bolus * mealNL)
  close(f.initial - f.amount, bolus)
  assert.equal(a.digest.sips, 1)
  a.command.swallow = 0
  ingest(a, null)
  close(a.digest.volume, 0)
  close(a.e, 1)
}

// Two animals take from the same finite patch. Drain residual liquid after
// contact ends and verify that water and sugar fractions do not swap identities.
{
  const { w, a } = prep(0.4, 0.64)
  const b = w.addFly(0, 0, 'F', 0, 0.55)
  hydration((b.thermal = thermalBody(b, 25)), 0.7)
  w.addWater(0, 0, 0.002)
  w.addFood(0, 0, 0.002, 0, 1, 1)
  for (const fly of [a, b])
    fly.command = { hinge: 1, labL: 1, labR: 1, pharynx: 1, suction: 1, duct: 1, swallow: 0 }
  for (const f of w.food) for (const fly of [a, b]) ingest(fly, f)
  for (const fly of [a, b]) {
    fly.command.swallow = 1
    for (let i = 0; i < 10; i++) ingest(fly, null)
    close(fly.digest.volume, 0)
  }
  const { fluid: x } = a.thermal,
    { fluid: y } = b.thermal
  close(x.pure + y.pure, 0.002 * mealNL)
  close(x.swallowed + y.swallowed, 0.004 * mealNL)
  close(x.ingestedEnergy + y.ingestedEnergy, 0.002 * 0.042)
  close(a.e, 0.4)
  close(b.e, 0.55)
  for (const f of w.food) close(f.amount, 0)
}
