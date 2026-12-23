// Read-only transfer check. No runtime parameter or chamber behavior is set here.
import measurements from '../results/unified/flux/measurements.json' with { type: 'json' }
import { weather, thermalBody, heat, standard } from '../observe/world/weather.mjs'
import { hydration } from '../endocrine/hydration.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const check = process.argv.includes('--check')
const r = (x) => +x.toFixed(8) + 0
const [rest, ...flight] = measurements.gas
const close = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, [x, y])
function packet(temp, power, sex = 'F') {
  // The experimental dry-gas chamber has no ambient-air moisture.
  // Keep the simulation's ordinary environmental input validation intact.
  const env = weather(
    { ...standard, temperature: temp, humidity: 0, windX: 0, windY: 0, windZ: 0, gradient: 0 },
    0,
  )
  const basal = 38 * 2 ** ((temp - 25) / 10)
  const stroke = Math.cbrt(power / (5 * basal))
  assert.ok(stroke >= 0 && stroke < 1.35)
  const a = {
    alive: true,
    sex,
    x: 0,
    y: 0,
    z: 0,
    vz: 0,
    thermal: thermalBody({ sex }, temp),
    physical: { support: 0 },
    body: { vx: 0, vy: 0, stroke, frequency: 218, legWork: 0 },
  }
  const h = a.thermal
  hydration(h, 0.94)
  heat(a, env, {}, 0.01)
  close((h.metabolic - h.basal - h.walking) * 1e6, power)
  return { evaporation: h.fluid.evaporated * 360000, stroke, power: h.metabolic * 1e6 }
}
function predict(power, rows) {
  const q = [[0, 0], ...rows.map((v) => [v.powerUW, v.waterNLh[0]])]
  const j = q.findIndex((v) => v[0] >= power)
  if (j === 0) return 0
  if (j === -1) return q.at(-1)[1]
  const [a, b] = q[j - 1],
    [c, d] = q[j]
  return b + ((d - b) * (power - a)) / (c - a)
}
const fusion = (J) => (J / 21.4) * 1.19 * 0.56 * 1000
const tests = []
for (const t of [23, 24, 25]) {
  const base = packet(t, 0)
  const data = []
  for (const v of flight) {
    const f = packet(t, v.powerUW)
    const mean = f.evaporation - base.evaporation
    const m = fusion(v.powerUW * 3600e-6)
    close(m, v.glycogenEquivalentNLh)
    const gross = predict(
      v.powerUW,
      flight.filter((k) => k !== v),
    )
    data.push({
      trial: v.trial,
      referenceUW: v.powerUW,
      stroke: r(f.stroke),
      grossNLh: v.waterNLh,
      metabolicNLh: r(m),
      netTarget: r(v.netIncrementNLh),
      modelExtra: r(mean),
      heldOutExtra: r(gross - m),
      modelError: r(mean - v.netIncrementNLh),
      heldOutError: r(gross - m - v.netIncrementNLh),
    })
  }
  const mae = (k) => data.reduce((z, v) => z + Math.abs(v[k]), 0) / data.length
  tests.push({
    t,
    restHypothesis: r(base.evaporation),
    restDifference: r(base.evaporation - rest.waterNLh[0]),
    data,
    oldMAE: r(mae('modelError')),
    candidateMAE: r(mae('heldOutError')),
  })
}
close(packet(30, 0, 'F').evaporation, 0.98 * 60)
close(packet(30, 0, 'M').evaporation, 0.8 * 60)
const sample = JSON.parse(readFileSync(new URL('../results/survival3/1-01-noFood.json', import.meta.url)))
const a = sample.final.flies[0],
  b = a.budget
assert.equal(a.death, 'water')
const water = sample.cfg.flies[0].water * 650
close(water + a.fluid.absorbed - a.fluid.evaporated - a.fluid.overflow, a.water * 650)
const diagnostic = {
  id: sample.id,
  signature: sample.signature,
  sex: 'M',
  initialNL: r(water),
  finalNL: r(a.water * 650),
  absorbedNL: r(a.fluid.absorbed),
  overflowNL: a.fluid.overflow,
  lossNL: r(a.fluid.evaporated),
  strokeJ: r(4.1 * b.stroke),
  remainingJ: r(sample.trace.at(-1).flies[0].e * 4.1),
  carbohydrateJ: r(4.1 * (b.glycogenUsed + b.glucoseUsed)),
  lipidJ: r(4.1 * b.lipidUsed),
  assumedGlycogenWaterNL: r(fusion(4.1 * b.stroke)),
}
const result = {
  test: 'steady 218 Hz, paired at constant power, no translation or heat drift before sampling',
  rest: rest.waterNLh,
  tests,
  diagnostic,
}
const file = new URL('../results/unified/flux/cost.json', import.meta.url)
const data = JSON.stringify(result, null, 2) + '\n'
if (check) assert.equal(readFileSync(file, 'utf8'), data)
else writeFileSync(file, data)
console.log(
  tests.map((v) => [v.t, v.restHypothesis, v.oldMAE, v.candidateMAE]),
  diagnostic,
)
