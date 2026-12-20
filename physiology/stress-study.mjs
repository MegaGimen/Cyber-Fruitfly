import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { sensitivity, stress, comaSeconds, repairPerSecond, vitalState, fatalWater } from './vital.mjs'
import { World } from '../endocrine/life.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { thermalBody, weather, ambient, heat } from '../observe/world/weather.mjs'
import { guard } from './embodiment.mjs'
import { createPhysical, loadRuntime } from '../observe/world/node.mjs'
const rows = []
// A physiological preparation, not a free-moving survival test. Integrate the
// thermal, water and metabolic budgets at 10 ms throughout.
function dry(restore, sex) {
  const w = new World(991, 'solo')
  w.flies = []
  const a = w.addFly(0, 0, sex, 0, 1),
    h = (a.thermal = thermalBody(a, 30))
  hydration(h, 0.94)
  a.vital = vitalState()
  a.physical = { support: 1 }
  a.body.vx = a.body.vy = a.body.legWork = a.body.stroke = 0
  const air = weather(ambient({ temperature: 30, humidity: 10 }), 0)
  const cool = weather(ambient({ temperature: 25, humidity: 95 }), 0)
  const trace = []
  let dosed = 0,
    minCapacity = 1
  // Mean 30 C dry rates scale by humidity. Pre-specified interruption
  // after 95% of the theoretical time to critical loss, for both sexes.
  const nominal = ((0.94 - fatalWater) * 1000 * h.waterCapacity * 60) / ((sex === 'M' ? 0.8 : 0.98) * 0.9)
  const change = Math.floor(0.95 * nominal * 100)
  for (let i = 1; i <= Math.round(nominal * 1.1 * 100) && a.alive; i++) {
    w.t = i * 0.01
    if (restore && i === change) {
      // A known amount enters the gut. Never reset body water or vital state.
      dosed = 150
      h.fluid.gut += dosed
      h.fluid.swallowed += dosed
    }
    heat(a, restore && i >= change ? cool : air)
    guard(w, a, 0.01)
    if (a.alive) w.expend(a)
    minCapacity = Math.min(minCapacity, a.vital.capacity)
    const err =
      (h.water - 0.94) * 1000 * h.waterCapacity + h.fluid.evaporated + h.fluid.gut + h.fluid.overflow - dosed
    if (Math.abs(err) > 1e-5) throw Error('water budget ' + err)
    if (i % 60000 === 0 || i === change || !a.alive) trace.push([w.t, h.water, a.e, a.vital.capacity])
  }
  const r = {
    sex,
    restore,
    nominal,
    change: change / 100,
    time: w.t,
    death: a.vital.cause,
    water: h.water,
    energy: a.e,
    capacity: a.vital.capacity,
    minCapacity,
    dosed,
    trace,
  }
  console.log(sex, restore, r.time, r.death, r.water, r.minCapacity, r.capacity)
  rows.push(r)
  return r
}
for (const sex of ['M', 'F']) {
  const bare = dry(false, sex),
    fed = dry(true, sex)
  assert.ok(bare.death === 'water' && bare.energy > 0)
  assert.ok(fed.death === null && fed.minCapacity < 0.6 && fed.capacity > 0.95)
}
function thermal(T, sex, q, cool) {
  const v = vitalState(q)
  let first = null,
    lowest = 1
  for (let t = 1; t <= 36000; t++) {
    const temp = t > cool ? 22 : T
    stress(v, sex, temp, 0.94, 1, 1, t)
    if (v.coma) first ??= t
    lowest = Math.min(lowest, v.capacity)
  }
  return { T, sex, q, cool, first, lowest, ...v }
}
const heatRows = [thermal(39, 'M', 0.98, 4200), thermal(39, 'M', 0.98, 36000), thermal(39, 'M', 0.98, 1800)]
const frequencies = []
for (const sex of ['M', 'F']) {
  let n = 0
  for (let i = 0; i < 2000; i++) {
    const v = vitalState(sensitivity(i, 1))
    stress(v, sex, 38, 0.94, 1, 3600, 3600)
    n += +(v.cause === 'heat')
  }
  frequencies.push({ sex, n, total: 2000 })
}
console.log(heatRows, frequencies)
assert.ok(heatRows[0].first && heatRows[0].capacity === 1 && !heatRows[0].cause)
assert.equal(heatRows[1].cause, 'heat')
assert.ok(!heatRows[2].first && heatRows[2].capacity === 1)
assert.ok(frequencies[0].n > frequencies[1].n)
const rt = await loadRuntime(false),
  failures = []
for (const kind of ['water', 'heat', 'energy']) {
  const w = createPhysical(rt, 20, 17, {
    tdt: true,
    heatQuantile: 0.5,
    initialWater: kind === 'water' ? fatalWater + 0.00000002 : 0.64,
    initialEnergy: kind === 'energy' ? 1e-9 : 0.58,
  })
  const a = w.flies[0]
  if (kind === 'heat') {
    a.thermal.thorax = 40
    stress(a.vital, a.sex, 38, 0.94, 1, 3599.999, 0)
  }
  try {
    for (let i = 0; i < 8; i++) w.step()
    assert.equal(a.vital.cause, kind)
    assert.equal(w.count.deaths, 1)
    const before = w.food[0].amount
    w.loom(0, 0)
    w.vibration = 1
    for (let i = 0; i < 40; i++) w.step()
    assert.equal(a.alive, false)
    assert.equal(w.food[0].amount, before)
    assert.ok(w.rig.solver.d.ctrl.every((x) => x === 0))
    assert.equal(w.count.deaths, 1)
    failures.push({
      kind,
      elapsed: w.t,
      death: a.vital.failedAt,
      energy: a.e,
      water: a.thermal.water,
      after: a.intake,
    })
  } finally {
    w.rig.dispose()
  }
}
await writeFile(
  new URL('../results/life/stress.json', import.meta.url),
  JSON.stringify(
    { rows, heatRows, frequencies, failures, coma39: comaSeconds(39), repair22: repairPerSecond(22) },
    null,
    2,
  ) + '\n',
)
