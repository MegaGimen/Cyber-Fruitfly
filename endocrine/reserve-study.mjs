// Basal tissue preparation and independent oral challenge. Neural, digestive
// and accounting code are shared with the arena. No survival claim from a bath.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { World } from './life.mjs'
import { hydration, mealNL } from './hydration.mjs'
import { reserves } from './reserves.mjs'
import { thermalBody, ambient, weather, heat } from '../observe/world/weather.mjs'
import { OralFeedback } from '../motor/oral.mjs'
import { ingest } from './feeding.mjs'
const results = []
const air = weather(ambient(), 0)
function assay(initial, kind, cut = {}, seed = 35143) {
  const w = new World(seed, 'solo')
  w.flies = []
  const a = w.addFly(0, 0, 'M', 0, initial),
    h = (a.thermal = thermalBody(a, 25))
  hydration(h, 0.94)
  const r = reserves(a),
    d = h.fluid,
    oral = new OralFeedback()
  const x = { initial, kind, cut, seed, dt: 0.01, maxError: 0, series: [] }
  const fast = kind === 'fast'
  // Starvation in an isothermal, water-replete preparation. Isolate the
  // energy budget without introducing desiccation as a second cause of death.
  a.body.vx = a.body.vy = a.body.stroke = a.body.legWork = 0
  a.physical = { support: 1 }
  heat(a, air)
  a.physical = null
  if (!fast) w.addFood(0, 0, 3, kind === 'protein' ? 0.7 : 0, kind === 'sweet' ? 0 : 1, 1)
  const f = w.food[0]
  function record(k) {
    x.series.push({
      seconds: k / 100,
      e: a.e,
      ...r,
      stored: a.digest.stored,
      insulin: a.h.insulin,
      akh: a.h.akh,
      dh31: a.h.dh31,
      swallowed: d.swallowed,
    })
  }
  record(0)
  for (let k = 1; k <= (fast ? 13000000 : 60000) && a.alive; k++) {
    a.endocrine.secrete(a, cut)
    if (!fast && k <= 2000) {
      const s = w.sense(a)
      Object.assign(s, {
        oral,
        native: 1,
        groomReflex: 0,
        lipTouch: [1, 1],
        waterLips: [0, 0],
        waterFoot: 0,
        thirst: 0,
        biT: a.endocrine.prwIn[0],
        crop: a.digest.crop,
      })
      oral.input(s, cut)
      a.command = a.brain.update(s, a.h, cut)
      if (k === 100) x.receptors = { akhr: a.brain.akhr, snpfr: a.brain.snpfr, hunger: a.brain.hunger }
    }
    w.expend(a)
    if (!fast && k <= 2000) ingest(a, f)
    const err = Math.max(
      Math.abs(r.sugar + r.glycogen + r.lipid - a.e),
      Math.abs(
        initial + d.ingestedEnergy - a.e - a.digest.stored - d.unstoredEnergy - d.spentEnergy - r.eggs,
      ),
      Math.abs(d.spentEnergy - r.basal - r.walking - r.stroke),
      Math.abs(r.proteinIn - r.proteinGut - r.amino),
      Math.abs(r.glucoseUsed + r.glycogenUsed + r.lipidUsed - d.spentEnergy - r.eggs),
      f ? Math.abs((f.initial - f.amount) * mealNL - a.digest.waterNL - d.swallowed) : 0,
      f ? Math.abs((f.initial - f.amount) * f.protein - a.digest.protein - r.proteinIn) : 0,
    )
    x.maxError = Math.max(err, x.maxError)
    if (!(err < 1e-7 && Math.min(r.sugar, r.glycogen, r.lipid, a.e, r.amino, r.proteinGut) >= -1e-10))
      throw Error(JSON.stringify({ k, r, err }))
    if (k % (fast ? 360000 : 2000) === 0 || !a.alive) record(k)
  }
  x.alive = a.alive
  console.log(kind, initial, cut, x.maxError, x.receptors, x.series.at(-1).seconds, a.e, r.amino)
  results.push(x)
  return x
}
const sugar = assay(0.32, 'sugar'),
  sweet = assay(0.32, 'sweet'),
  protein = assay(0.32, 'protein')
const noAKH = assay(0.32, 'sugar', { AKH: true }),
  noIPC = assay(0.65, 'sugar', { IPC: true }),
  fed = assay(0.65, 'sugar')
assert.ok(sugar.series.at(-1).e > 0.32 && sweet.series.at(-1).e < 0.32)
assert.ok(protein.series.at(-1).amino > 0 && protein.series.at(-1).dh31 > 0)
assert.ok(sugar.receptors.akhr > noAKH.receptors.akhr && noIPC.receptors.snpfr > fed.receptors.snpfr)
const fast = assay(1, 'fast')
assert.ok(!fast.alive && fast.series.at(-1).e === 0)
assert.ok(fast.series[10].glycogen < fast.series[5].glycogen)
assert.ok(fast.series[10].sugar > fast.series[15].sugar && fast.series[22].sugar > 0)
assert.ok(fast.series[24].glycogen < 0.025 && fast.series[24].lipid > 0)
await writeFile(
  new URL('../results/world/reserves.json', import.meta.url),
  JSON.stringify(results, null, 2) + '\n',
)
