// Continuous labellar and tarsal contact. No MuJoCo, no motion or action input.
// Static 25 C bath, resting heat balance and metabolic drain. Separate water-only control.
import { World } from './life.mjs'
import { ingest } from './feeding.mjs'
import { hydration, internalState, mealNL, pumpVolume } from './hydration.mjs'
import { thermalBody, weather, ambient, heat } from '../observe/world/weather.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const rows = []
for (const available of [true, false, 'restore']) {
  const w = new World(574, 'solo')
  w.flies = []
  const a = w.addFly(0, 0, 'M', 0, 0.58)
  const h = (a.thermal = thermalBody(a, 25))
  hydration(h, 0.64)
  const air = weather(ambient(), 0),
    d = h.fluid,
    oral = new OralFeedback()
  w.addWater(0, 0, 5)
  const f = w.food[0],
    cut = {}
  a.body.vx = a.body.vy = a.body.stroke = a.body.legWork = 0
  const series = []
  for (let i = 1; i <= 30000; i++) {
    a.physical = {}
    heat(a, air)
    a.physical = null
    a.endocrine.secrete(a, cut)
    const s = w.sense(a)
    const touching = +((available === true || (available === 'restore' && i > 6000)) && f.amount > 0)
    Object.assign(s, {
      oral,
      native: 1,
      groomReflex: 0,
      lipTouch: [touching, touching],
      waterLips: [touching, touching],
      waterFoot: touching,
      thirst: internalState(h, a.h.akh, cut).dry,
      biT: a.endocrine.prwIn[0],
      crop: a.digest.crop,
    })
    oral.input(s, cut)
    a.command = a.brain.update(s, a.h, cut)
    w.finish(a)
    ingest(a, touching ? f : null)
    assert.ok(d.swallowed <= a.digest.sips * mealNL * pumpVolume + 1e-7)
    assert.ok(Math.abs((f.initial - f.amount) * mealNL - a.digest.waterNL - d.swallowed) < 1e-7)
    assert.ok(Math.abs((h.water - 0.64) * 650 + d.evaporated + d.overflow + d.gut - d.swallowed) < 1e-7)
    assert.ok(Math.abs(0.58 - a.e - d.spentEnergy) < 1e-8)
    if (i % 100 === 0)
      series.push([i / 100, h.water, d.pure, d.absorbed, s.biT, a.digest.crop, a.digest.sips])
  }
  console.log(
    available,
    series.filter(([t]) => [1, 30, 60, 120, 240, 300].includes(t)),
  )
  if (available === 'restore') {
    assert.equal(series[59][2], 0)
    assert.ok(series[59][1] < 0.64 && series[299][1] > series[59][1] && series[299][2] > 0)
  }
  rows.push({ available, series })
}
await writeFile(
  new URL('../results/world/water-recovery.json', import.meta.url),
  JSON.stringify({
    columns: ['seconds', 'water', 'pureNL', 'absorbedNL', 'biT', 'crop', 'sips'],
    rows: rows.slice(0, 2),
  }) + '\n',
)
assert.ok(rows[0].series.at(-1)[1] > 0.64 && rows[1].series.at(-1)[1] < 0.64)

await writeFile(
  new URL('../results/world/water-resupply.json', import.meta.url),
  JSON.stringify({
    onset: 60,
    columns: ['seconds', 'water', 'pureNL', 'absorbedNL', 'biT', 'crop', 'sips'],
    ...rows[2],
  }) + '\n',
)
